import { FastifyInstance } from 'fastify';
import prisma from '../utils/prisma';
import { requireAuth } from '../plugins/auth';
import { sendVerifyCode } from '../utils/mailer';
import { createNotification } from './notifications';
import { setCode, verifyCode } from '../utils/codeStore';
import { wsClients } from './messages';
import '../types';

const meSelect = {
  id: true, phone: true, email: true, username: true,
  nickname: true, avatar: true, gender: true, petExp: true,
  bio: true, locationName: true, isVip: true, createdAt: true,
} as const;

export async function userRoutes(app: FastifyInstance) {

  // GET /api/users/:id — 公开主页
  app.get<{ Params: { id: string } }>('/:id', async (req, reply) => {
    const userId = Number(req.params.id);
    if (!Number.isInteger(userId) || userId <= 0)
      return reply.code(400).send({ error: '无效的用户 ID' });

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true, nickname: true, avatar: true,
        bio: true, locationName: true, createdAt: true,
        pets: { select: { id: true, status: true } },
        posts: {
          select: {
            id: true, title: true, content: true, images: true,
            viewCount: true, createdAt: true,
            _count: { select: { comments: true, likes: true } },
          },
          orderBy: { createdAt: 'desc' },
        },
      },
    });

    if (!user) return reply.code(404).send({ error: '用户不存在' });

    const joinedDays = Math.floor(
      (Date.now() - new Date(user.createdAt).getTime()) / 86400000
    );
    const publishedCount = user.pets.length;
    const adoptedCount   = user.pets.filter(p => p.status === 1).length;

    // 宠物列表（带完整字段）
    const pets = await prisma.pet.findMany({
      where: { userId },
      select: {
        id: true, name: true, category: true, age: true,
        gender: true, images: true, status: true, locationName: true,
      },
      orderBy: { createdAt: 'desc' },
    });

    const [followingCount, followerCount, favPets, favPosts, totalLikesReceived] = await Promise.all([
      prisma.follow.count({ where: { followerId: userId } }),
      prisma.follow.count({ where: { followingId: userId } }),
      prisma.favorite.count({ where: { userId } }),
      (prisma as any).postFavorite.count({ where: { userId } }),
      prisma.like.count({ where: { post: { userId } } }),
    ]);

    return reply.send({
      id: user.id,
      nickname: user.nickname,
      avatar: user.avatar,
      bio: user.bio,
      locationName: user.locationName,
      isOnline: wsClients.has(userId),
      joinedDays,
      publishedCount,
      adoptedCount,
      postsCount: user.posts.length,
      followingCount,
      followerCount,
      favoritesCount: favPets + favPosts,
      totalLikesReceived,
      pets,
      posts: user.posts.map(p => ({
        id: p.id,
        title: p.title,
        content: p.content,
        images: p.images,
        viewCount: p.viewCount,
        createdAt: p.createdAt,
        likeCount: p._count.likes,
        commentCount: p._count.comments,
      })),
    });
  });

  // GET /api/users/:id/follows?mode=following|followers
  app.get<{ Params: { id: string }; Querystring: { mode?: string } }>(
    '/:id/follows',
    { preHandler: requireAuth },
    async (req, reply) => {
      const userId = Number(req.params.id);
      const mode   = req.query.mode === 'followers' ? 'followers' : 'following';

      if (req.user.userId !== userId)
        return reply.code(403).send({ error: '无权查看' });

      if (mode === 'following') {
        const rows = await prisma.follow.findMany({
          where: { followerId: userId },
          include: { following: { select: { id: true, nickname: true, avatar: true, bio: true } } },
          orderBy: { createdAt: 'desc' },
        });
        return reply.send({ list: rows.map((r: any) => r.following) });
      } else {
        const rows = await prisma.follow.findMany({
          where: { followingId: userId },
          include: { follower: { select: { id: true, nickname: true, avatar: true, bio: true } } },
          orderBy: { createdAt: 'desc' },
        });
        return reply.send({ list: rows.map((r: any) => r.follower) });
      }
    }
  );

  // GET /api/users/me
  app.get('/me', { preHandler: requireAuth }, async (req, reply) => {
    const user = await prisma.user.findUnique({
      where: { id: req.user.userId },
      select: meSelect,
    });
    if (!user) return reply.code(404).send({ error: '用户不存在' });
    return reply.send(user);
  });

  // PATCH /api/users/me
  app.patch<{
    Body: { nickname?: string; avatar?: string; gender?: number; petExp?: number; bio?: string; locationName?: string };
  }>('/me', { preHandler: requireAuth }, async (req, reply) => {
    const user = await prisma.user.update({
      where: { id: req.user.userId },
      data: req.body,
      select: meSelect,
    });
    return reply.send(user);
  });

  // POST /api/users/bind-phone — 绑定手机号（邮箱注册用户）
  // SMS 由前端模拟，后端只校验手机号唯一性
  app.post<{ Body: { phone: string } }>(
    '/bind-phone',
    { preHandler: requireAuth },
    async (req, reply) => {
      const { phone } = req.body;
      if (!/^1[3-9]\d{9}$/.test(phone))
        return reply.code(400).send({ error: '手机号格式不正确' });
      const me = await prisma.user.findUnique({ where: { id: req.user.userId }, select: { phone: true } });
      if (me?.phone)
        return reply.code(400).send({ error: '当前账号已绑定手机号，如需更换请使用换绑功能' });
      const exists = await prisma.user.findFirst({ where: { phone } });
      if (exists) return reply.code(400).send({ error: '该手机号已被其他账号使用' });
      const user = await prisma.user.update({
        where: { id: req.user.userId },
        data: { phone },
        select: meSelect,
      });
      return reply.send(user);
    },
  );

  // POST /api/users/send-bind-email-code — 发送绑定邮箱验证码
  app.post<{ Body: { email: string } }>(
    '/send-bind-email-code',
    { preHandler: requireAuth },
    async (req, reply) => {
      const { email } = req.body;
      if (await prisma.user.findFirst({ where: { email } }))
        return reply.code(400).send({ error: '该邮箱已被使用' });
      const code = String(Math.floor(100000 + Math.random() * 900000));
      setCode(email, code);
      try {
        await sendVerifyCode(email, code);
        return reply.send({ ok: true });
      } catch (e) {
        console.error('邮件发送失败', e);
        return reply.code(500).send({ error: '邮件发送失败' });
      }
    },
  );

  // POST /api/users/bind-email — 绑定邮箱（手机注册用户）
  app.post<{ Body: { email: string; emailCode: string } }>(
    '/bind-email',
    { preHandler: requireAuth },
    async (req, reply) => {
      const { email, emailCode } = req.body;
      if (!verifyCode(email, emailCode))
        return reply.code(400).send({ error: '验证码错误或已过期' });
      if (await prisma.user.findFirst({ where: { email } }))
        return reply.code(400).send({ error: '该邮箱已被使用' });
      const user = await prisma.user.update({
        where: { id: req.user.userId },
        data: { email },
        select: meSelect,
      });
      return reply.send(user);
    },
  );

  // POST /api/users/rebind-phone — 换绑手机号（验证身份后替换）
  app.post<{ Body: { phone: string } }>(
    '/rebind-phone',
    { preHandler: requireAuth },
    async (req, reply) => {
      const { phone } = req.body;
      if (!/^1[3-9]\d{9}$/.test(phone))
        return reply.code(400).send({ error: '手机号格式不正确' });
      const exists = await prisma.user.findFirst({ where: { phone, NOT: { id: req.user.userId } } });
      if (exists) return reply.code(400).send({ error: '该手机号已被其他账号使用' });
      const user = await prisma.user.update({
        where: { id: req.user.userId },
        data: { phone },
        select: meSelect,
      });
      return reply.send(user);
    },
  );

  // POST /api/users/verify-email-identity — 用邮箱验证身份（换绑手机前置验证）
  app.post<{ Body: { code: string } }>(
    '/verify-email-identity',
    { preHandler: requireAuth },
    async (req, reply) => {
      const me = await prisma.user.findUnique({ where: { id: req.user.userId } });
      if (!me?.email) return reply.code(400).send({ error: '当前账号未绑定邮箱' });
      if (!verifyCode(me.email, req.body.code))
        return reply.code(400).send({ error: '验证码错误或已过期' });
      return reply.send({ ok: true });
    },
  );

  // POST /api/users/change-email — 换绑邮箱（已有邮箱用户）
  // Step1: 验证当前邮箱 currentCode；Step2: 验证新邮箱 newEmailCode
  app.post<{ Body: { step: 1 | 2; currentCode?: string; newEmail?: string; newEmailCode?: string } }>(
    '/change-email',
    { preHandler: requireAuth },
    async (req, reply) => {
      const me = await prisma.user.findUnique({ where: { id: req.user.userId } });
      if (!me?.email) return reply.code(400).send({ error: '当前账号无邮箱' });

      const { step, currentCode, newEmail, newEmailCode } = req.body;

      if (step === 1) {
        if (!currentCode) return reply.code(400).send({ error: '请提供验证码' });
        if (!verifyCode(me.email, currentCode))
          return reply.code(400).send({ error: '验证码错误或已过期' });
        return reply.send({ ok: true });
      }

      // step === 2
      if (!newEmail || !newEmailCode) return reply.code(400).send({ error: '参数缺失' });
      if (!verifyCode(newEmail, newEmailCode))
        return reply.code(400).send({ error: '新邮箱验证码错误或已过期' });
      if (await prisma.user.findFirst({ where: { email: newEmail } }))
        return reply.code(400).send({ error: '该邮箱已被使用' });

      const user = await prisma.user.update({
        where: { id: req.user.userId },
        data: { email: newEmail },
        select: meSelect,
      });
      return reply.send(user);
    },
  );

  // GET /api/users/me/tags — 获取用户自定义标签
  app.get('/me/tags', { preHandler: requireAuth }, async (req, reply) => {
    const user = await prisma.user.findUnique({
      where: { id: req.user.userId },
      select: { userTags: true },
    });
    return reply.send({ tags: user?.userTags ?? [] });
  });

  // PUT /api/users/me/tags — 保存所有标签（全量覆盖）
  app.put<{ Body: { tags: string[] } }>(
    '/me/tags',
    { preHandler: requireAuth },
    async (req, reply) => {
      const { tags } = req.body;
      await prisma.user.update({
        where: { id: req.user.userId },
        data: { userTags: tags },
      });
      return reply.send({ tags });
    },
  );

  // DELETE /api/users/me/tags/:tagId — 删除单个标签
  app.delete<{ Params: { tagId: string } }>(
    '/me/tags/:tagId',
    { preHandler: requireAuth },
    async (req, reply) => {
      const user = await prisma.user.findUnique({
        where: { id: req.user.userId },
        select: { userTags: true },
      });
      const current = (user?.userTags ?? []) as string[];
      const updated = current.filter(t => t !== req.params.tagId);
      await prisma.user.update({
        where: { id: req.user.userId },
        data: { userTags: updated },
      });
      return reply.send({ tags: updated });
    },
  );

  // POST /api/users/:id/follow — 关注 / 取消关注
  app.post<{ Params: { id: string } }>(
    '/:id/follow',
    { preHandler: requireAuth },
    async (req, reply) => {
      const followingId = Number(req.params.id);
      const followerId  = req.user.userId;
      if (followerId === followingId) return reply.code(400).send({ error: '不能关注自己' });

      const existing = await prisma.follow.findUnique({
        where: { followerId_followingId: { followerId, followingId } },
      });
      if (existing) {
        await prisma.follow.delete({ where: { followerId_followingId: { followerId, followingId } } });
        return reply.send({ followed: false });
      } else {
        await prisma.follow.create({ data: { followerId, followingId } });
        createNotification(followingId, followerId, 'follow');
        return reply.send({ followed: true });
      }
    },
  );

  // GET /api/users/:id/follow-status — 是否已关注
  app.get<{ Params: { id: string } }>(
    '/:id/follow-status',
    { preHandler: requireAuth },
    async (req, reply) => {
      const followingId = Number(req.params.id);
      const followerId  = req.user.userId;
      const existing = await prisma.follow.findUnique({
        where: { followerId_followingId: { followerId, followingId } },
      });
      return reply.send({ followed: !!existing });
    },
  );
}
