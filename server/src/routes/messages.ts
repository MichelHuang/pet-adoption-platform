import { FastifyInstance } from 'fastify';
import prisma from '../utils/prisma';
import { requireAuth } from '../plugins/auth';
import '../types';

// 全局 WS 连接表 userId → WebSocket
export const wsClients = new Map<number, any>();

// 推送消息给某个用户（如果在线）
export function pushToUser(userId: number, payload: object) {
  const ws = wsClients.get(userId);
  if (ws && ws.readyState === 1 /* OPEN */) {
    ws.send(JSON.stringify(payload));
  }
}

async function getSupportPeerIds(userId: number): Promise<number[]> {
  const adminId = Number(process.env['ADMIN_USER_ID']);
  if (!adminId) return [];

  if (userId === adminId) {
    const sessions = await (prisma as any).humanSession.findMany({
      select: { userId: true },
      distinct: ['userId'],
    });
    return sessions.map((session: { userId: number }) => session.userId);
  }

  const hasSupportSession = await (prisma as any).humanSession.findFirst({
    where: { userId },
    select: { id: true },
  });
  return hasSupportSession ? [adminId] : [];
}

export async function messageRoutes(app: FastifyInstance) {

  // ── WebSocket 端点 /api/messages/ws ──────────────────────────────────
  app.get('/ws', { websocket: true } as any, async (socket: any, req: any) => {
    const token = (req.query as any)?.token as string | undefined;
    if (!token) { socket.close(1008, 'Unauthorized'); return; }

    let userId: number;
    try {
      const decoded = app.jwt.verify<{ userId: number }>(token);
      userId = decoded.userId;
    } catch {
      socket.close(1008, 'Invalid token');
      return;
    }

    wsClients.set(userId, socket);

    socket.on('message', async (raw: Buffer) => {
      try {
        const data = JSON.parse(raw.toString());
        // 客户端发 { toUserId, type, content }
        if (data.type === 'ping') { socket.send(JSON.stringify({ type: 'pong' })); return; }
        if (!data.toUserId || !data.content) return;

        const msgType: string = data.msgType === 'image' ? 'image' : 'text';
        const msg = await prisma.message.create({
          data: {
            fromUserId: userId,
            toUserId:   Number(data.toUserId),
            type:       msgType,
            content:    data.content,
          },
        });

        const payload = {
          type: 'message',
          data: { ...msg, createdAt: msg.createdAt.toISOString() },
        };

        // 推给收件人
        pushToUser(Number(data.toUserId), payload);
        // 也推回给发送方（确认入库）
        socket.send(JSON.stringify({ ...payload, ack: true }));
      } catch (e) {
        console.error('[WS] message error', e);
      }
    });

    socket.on('close', () => {
      if (wsClients.get(userId) === socket) wsClients.delete(userId);
    });
  });

  // ── GET /api/messages/unread-count ───────────────────────────────────
  app.get('/unread-count', { preHandler: requireAuth }, async (req, reply) => {
    const supportPeerIds = await getSupportPeerIds(req.user.userId);
    const count = await prisma.message.count({
      where: {
        toUserId: req.user.userId,
        isRead: false,
        ...(supportPeerIds.length ? { fromUserId: { notIn: supportPeerIds } } : {}),
      },
    });
    return reply.send({ count });
  });

  // ── GET /api/messages/conversations ──────────────────────────────────
  app.get('/conversations', { preHandler: requireAuth }, async (req, reply) => {
    const userId = req.user.userId;
    const supportPeerIds = new Set(await getSupportPeerIds(userId));

    // 查出该用户已删除的对话 otherId 集合
    let hiddenMap = new Map<number, Date>();
    try {
      const hidden = await (prisma as any).conversationHidden.findMany({
        where: { userId },
        select: { otherId: true, hiddenAt: true },
      });
      hiddenMap = new Map<number, Date>(hidden.map((h: any) => [h.otherId, new Date(h.hiddenAt)]));
    } catch {
      // prisma client 未生成时降级，不影响正常对话列表
    }

    // 最新一条消息（每个对话方去重），且只取隐藏时间之后的消息
    const messages = await prisma.message.findMany({
      where: { OR: [{ fromUserId: userId }, { toUserId: userId }] },
      orderBy: { createdAt: 'desc' },
      include: {
        from: { select: { id: true, nickname: true, avatar: true } },
        to:   { select: { id: true, nickname: true, avatar: true } },
      },
    });

    const seen = new Set<number>();
    const latest: typeof messages = [];
    for (const m of messages) {
      const otherId = m.fromUserId === userId ? m.toUserId : m.fromUserId;
      if (supportPeerIds.has(otherId)) continue;
      if (seen.has(otherId)) continue;
      seen.add(otherId);
      // 如果有隐藏记录，只有隐藏后产生的新消息才重新出现
      const hiddenAt = hiddenMap.get(otherId);
      if (hiddenAt && new Date(m.createdAt) <= hiddenAt) continue;
      latest.push(m);
    }

    // 每个会话的未读数
    const otherIds = latest.map(m => m.fromUserId === userId ? m.toUserId : m.fromUserId);
    const unreadCounts = await Promise.all(
      otherIds.map(otherId =>
        prisma.message.count({ where: { fromUserId: otherId, toUserId: userId, isRead: false } })
      )
    );

    const result = latest.map((m, i) => {
      const otherId = m.fromUserId === userId ? m.toUserId : m.fromUserId;
      const other   = m.fromUserId === userId ? m.to : m.from;
      return {
        otherId,
        otherNickname: other.nickname,
        otherAvatar:   other.avatar,
        isOnline:      wsClients.has(otherId),
        lastMessage:   { type: m.type, content: m.content, createdAt: m.createdAt, fromMe: m.fromUserId === userId },
        unread: unreadCounts[i],
      };
    });

    return reply.send(result);
  });

  // ── DELETE /api/messages/conversations/:otherId — 单边删除对话 ─────────
  app.delete<{ Params: { otherId: string } }>(
    '/conversations/:otherId',
    { preHandler: requireAuth },
    async (req, reply) => {
      const userId  = req.user.userId;
      const otherId = Number(req.params.otherId);
      await (prisma as any).conversationHidden.upsert({
        where:  { userId_otherId: { userId, otherId } },
        create: { userId, otherId },
        update: { hiddenAt: new Date() },
      });
      return reply.send({ ok: true });
    }
  );

  // ── PATCH /api/messages/:targetUserId/read ───────────────────────────
  app.patch<{ Params: { targetUserId: string } }>(
    '/:targetUserId/read',
    { preHandler: requireAuth },
    async (req, reply) => {
      const userId   = req.user.userId;
      const targetId = Number(req.params.targetUserId);
      await prisma.message.updateMany({
        where: { fromUserId: targetId, toUserId: userId, isRead: false },
        data:  { isRead: true },
      });
      return reply.send({ ok: true });
    }
  );

  // ── GET /api/messages/:targetUserId ──────────────────────────────────
  app.get<{
    Params: { targetUserId: string };
    Querystring: { page?: string; pageSize?: string };
  }>('/:targetUserId', { preHandler: requireAuth }, async (req, reply) => {
    const userId   = req.user.userId;
    const targetId = Number(req.params.targetUserId);
    const page     = Number(req.query.page ?? 1);
    const pageSize = Number(req.query.pageSize ?? 30);
    const skip     = (page - 1) * pageSize;

    const [total, list] = await Promise.all([
      prisma.message.count({
        where: {
          OR: [
            { fromUserId: userId, toUserId: targetId },
            { fromUserId: targetId, toUserId: userId },
          ],
        },
      }),
      prisma.message.findMany({
        where: {
          OR: [
            { fromUserId: userId, toUserId: targetId },
            { fromUserId: targetId, toUserId: userId },
          ],
        },
        skip,
        take: pageSize,
        orderBy: { createdAt: 'asc' },
      }),
    ]);

    await prisma.message.updateMany({
      where: { fromUserId: targetId, toUserId: userId, isRead: false },
      data:  { isRead: true },
    });

    return reply.send({ total, page, list });
  });
}
