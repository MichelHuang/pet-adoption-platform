import { FastifyInstance } from 'fastify';
import prisma from '../utils/prisma';
import { requireAuth } from '../plugins/auth';
import '../types';

export async function notificationRoutes(app: FastifyInstance) {
  // GET /api/notifications — 通知列表
  app.get<{ Querystring: { page?: string; pageSize?: string } }>(
    '/',
    { preHandler: requireAuth },
    async (req, reply) => {
      const userId = req.user.userId;
      const page = Number(req.query.page ?? 1);
      const pageSize = Number(req.query.pageSize ?? 30);
      const skip = (page - 1) * pageSize;

      const [total, list, unreadCount] = await Promise.all([
        (prisma as any).notification.count({ where: { userId } }),
        (prisma as any).notification.findMany({
          where: { userId },
          orderBy: { createdAt: 'desc' },
          skip,
          take: pageSize,
          include: {
            fromUser: { select: { id: true, nickname: true, avatar: true } },
          },
        }),
        (prisma as any).notification.count({ where: { userId, isRead: false } }),
      ]);

      return reply.send({ total, page, unreadCount, list });
    }
  );

  // GET /api/notifications/unread-count
  app.get('/unread-count', { preHandler: requireAuth }, async (req, reply) => {
    const count = await (prisma as any).notification.count({
      where: { userId: req.user.userId, isRead: false },
    });
    return reply.send({ count });
  });

  // PATCH /api/notifications/read-all — 全部已读
  app.patch('/read-all', { preHandler: requireAuth }, async (req, reply) => {
    await (prisma as any).notification.updateMany({
      where: { userId: req.user.userId, isRead: false },
      data: { isRead: true },
    });
    return reply.send({ ok: true });
  });

  // PATCH /api/notifications/:id/read — 单条已读
  app.patch<{ Params: { id: string } }>(
    '/:id/read',
    { preHandler: requireAuth },
    async (req, reply) => {
      await (prisma as any).notification.updateMany({
        where: { id: Number(req.params.id), userId: req.user.userId },
        data: { isRead: true },
      });
      return reply.send({ ok: true });
    }
  );
}

// ── 工具函数：写入通知并实时推送（忽略自通知）─────────────────────────────────
export async function createNotification(
  userId: number,
  fromUserId: number,
  type: string,
  targetId?: number
) {
  if (userId === fromUserId) return;
  try {
    const { pushToUser } = await import('./messages');
    const notif = await (prisma as any).notification.create({
      data: { userId, fromUserId, type, targetId: targetId ?? null },
      include: { fromUser: { select: { id: true, nickname: true, avatar: true } } },
    });
    pushToUser(userId, { type: 'notification', data: notif });
  } catch {}
}
