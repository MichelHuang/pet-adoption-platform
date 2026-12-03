import { FastifyInstance } from 'fastify';
import prisma from '../utils/prisma';
import { requireAuth } from '../plugins/auth';
import { pushToUser, wsClients } from './messages';
import '../types';

function getAdminId(): number | null {
  const id = Number(process.env['ADMIN_USER_ID']);
  return isNaN(id) || id === 0 ? null : id;
}

export async function humanSessionRoutes(app: FastifyInstance) {

  // GET /api/human-sessions/mine — 用户查自己当前进行中的会话
  app.get('/mine', { preHandler: requireAuth }, async (req, reply) => {
    const userId = req.user.userId;
    const session = await (prisma as any).humanSession.findFirst({
      where: { userId, status: { in: ['waiting', 'active'] } },
      orderBy: { createdAt: 'desc' },
    });
    return reply.send(session ?? null);
  });

  // POST /api/human-sessions — 用户请求转人工
  app.post(
    '/',
    { preHandler: requireAuth },
    async (req, reply) => {
      const userId = req.user.userId;

      // 检查是否已有进行中的会话
      const existing = await (prisma as any).humanSession.findFirst({
        where: { userId, status: { in: ['waiting', 'active'] } },
      });
      if (existing) return reply.send(existing);

      const session = await (prisma as any).humanSession.create({
        data: { userId },
        include: { user: { select: { id: true, nickname: true, avatar: true } } },
      });

      // 推送给 admin
      const adminId = getAdminId();
      if (adminId) {
        pushToUser(adminId, {
          type: 'human_request',
          data: {
            sessionId: session.id,
            userId:    session.user.id,
            nickname:  session.user.nickname,
            avatar:    session.user.avatar,
            createdAt: session.createdAt,
          },
        });
      }

      return reply.code(201).send(session);
    }
  );

  // GET /api/human-sessions — admin 获取所有会话（等待+进行中）
  app.get(
    '/',
    { preHandler: requireAuth },
    async (req, reply) => {
      const userId = req.user.userId;
      if (userId !== getAdminId()) return reply.code(403).send({ error: '无权操作' });

      const sessions = await (prisma as any).humanSession.findMany({
        where: { status: { in: ['waiting', 'active'] } },
        orderBy: { createdAt: 'asc' },
        include: { user: { select: { id: true, nickname: true, avatar: true } } },
      });
      return reply.send(sessions);
    }
  );

  // GET /api/human-sessions/history — customer-service conversation history
  app.get(
    '/history',
    { preHandler: requireAuth },
    async (req, reply) => {
      const userId = req.user.userId;
      const adminId = getAdminId();
      const isAdmin = userId === adminId;

      const sessions = await (prisma as any).humanSession.findMany({
        where: isAdmin ? {} : { userId },
        orderBy: { updatedAt: 'desc' },
        include: { user: { select: { id: true, nickname: true, avatar: true } } },
      });

      const result = await Promise.all(sessions.map(async (session: any) => {
        if (!adminId) return { ...session, adminId: null, lastMessage: null };
        const lastMessage = await prisma.message.findFirst({
          where: {
            OR: [
              { fromUserId: session.userId, toUserId: adminId },
              { fromUserId: adminId, toUserId: session.userId },
            ],
            createdAt: {
              gte: session.createdAt,
              ...(session.status === 'closed' ? { lte: session.updatedAt } : {}),
            },
          },
          orderBy: { createdAt: 'desc' },
          select: { type: true, content: true, createdAt: true },
        });
        return { ...session, adminId, lastMessage };
      }));

      return reply.send(result);
    }
  );

  // GET /api/human-sessions/messages — all support messages for current user
  app.get(
    '/messages',
    { preHandler: requireAuth },
    async (req, reply) => {
      const userId = req.user.userId;
      const adminId = getAdminId();
      if (!adminId || userId === adminId) {
        return reply.send({ adminId, list: [] });
      }

      const firstSession = await (prisma as any).humanSession.findFirst({
        where: { userId },
        orderBy: { createdAt: 'asc' },
        select: { createdAt: true },
      });
      if (!firstSession) return reply.send({ adminId, list: [] });

      const list = await prisma.message.findMany({
        where: {
          OR: [
            { fromUserId: userId, toUserId: adminId },
            { fromUserId: adminId, toUserId: userId },
          ],
          createdAt: { gte: firstSession.createdAt },
        },
        orderBy: { createdAt: 'asc' },
      });
      return reply.send({ adminId, list });
    }
  );

  // GET /api/human-sessions/:id/messages — messages from one support session
  app.get<{ Params: { id: string } }>(
    '/:id/messages',
    { preHandler: requireAuth },
    async (req, reply) => {
      const userId = req.user.userId;
      const adminId = getAdminId();
      const session = await (prisma as any).humanSession.findUnique({
        where: { id: Number(req.params.id) },
        include: { user: { select: { id: true, nickname: true, avatar: true } } },
      });

      if (!session) return reply.code(404).send({ error: '会话不存在' });
      if (userId !== session.userId && userId !== adminId) {
        return reply.code(403).send({ error: '无权查看该会话' });
      }
      if (!adminId) return reply.send({ session, list: [] });

      // Find next session for this user to use as upper bound
      const nextSession = await (prisma as any).humanSession.findFirst({
        where: { userId: session.userId, createdAt: { gt: session.createdAt } },
        orderBy: { createdAt: 'asc' },
        select: { createdAt: true },
      });

      const list = await prisma.message.findMany({
        where: {
          OR: [
            { fromUserId: session.userId, toUserId: adminId },
            { fromUserId: adminId, toUserId: session.userId },
          ],
          createdAt: {
            gte: session.createdAt,
            ...(nextSession ? { lt: nextSession.createdAt } : {}),
          },
        },
        orderBy: { createdAt: 'asc' },
      });

      return reply.send({ session: { ...session, adminId }, list });
    }
  );

  // PATCH /api/human-sessions/:id/accept — admin 接受会话
  app.patch<{ Params: { id: string } }>(
    '/:id/accept',
    { preHandler: requireAuth },
    async (req, reply) => {
      const userId = req.user.userId;
      if (userId !== getAdminId()) return reply.code(403).send({ error: '无权操作' });

      const session = await (prisma as any).humanSession.update({
        where: { id: Number(req.params.id) },
        data: { status: 'active' },
        include: { user: { select: { id: true, nickname: true, avatar: true } } },
      });

      // 通知用户已接受
      pushToUser(session.user.id, {
        type: 'human_accepted',
        data: { sessionId: session.id, adminId: userId },
      });

      return reply.send(session);
    }
  );

  // PATCH /api/human-sessions/:id/close — 关闭会话
  app.patch<{ Params: { id: string } }>(
    '/:id/close',
    { preHandler: requireAuth },
    async (req, reply) => {
      const userId = req.user.userId;

      const session = await (prisma as any).humanSession.update({
        where: { id: Number(req.params.id) },
        data: { status: 'closed' },
        include: { user: { select: { id: true } } },
      });

      const adminId = getAdminId();
      // 通知对方关闭
      const otherId = session.user.id === userId ? adminId : session.user.id;
      if (otherId) {
        pushToUser(otherId, { type: 'human_closed', data: { sessionId: session.id } });
      }

      return reply.send(session);
    }
  );

  // GET /api/human-sessions/admin-online
  app.get('/admin-online', { preHandler: requireAuth }, async (_req, reply) => {
    const adminId = getAdminId();
    if (!adminId) return reply.send({ online: false, adminId: null });
    return reply.send({ online: wsClients.has(adminId), adminId });
  });
}
