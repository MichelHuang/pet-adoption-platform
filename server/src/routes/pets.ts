import { FastifyInstance } from 'fastify';
import prisma from '../utils/prisma';
import { requireAuth, optionalAuth } from '../plugins/auth';
import '../types';

export async function petRoutes(app: FastifyInstance) {
  // GET /api/pets  —— 列表（支持按分类、区域、关键词、距离筛选、分页）
  app.get<{
    Querystring: {
      category?: string;
      adcode?: string;
      search?: string;
      lat?: string;
      lng?: string;
      radius?: string;   // km
      page?: string;
      pageSize?: string;
    };
  }>('/', { preHandler: optionalAuth }, async (req, reply) => {
    const { category, adcode, search, lat, lng, radius, page = '1', pageSize = '20' } = req.query;
    const skip = (Number(page) - 1) * Number(pageSize);
    const userId: number | undefined = (req as any).user?.userId;

    const userLat  = lat    ? Number(lat)    : null;
    const userLng  = lng    ? Number(lng)    : null;
    const radiusKm = radius ? Number(radius) : null;

    // 有坐标 + 半径 → 先用 Prisma 包围盒粗过滤，再 JS 精算 Haversine
    if (userLat !== null && userLng !== null && radiusKm !== null) {
      const delta = radiusKm / 111; // 1° ≈ 111 km
      const where: any = {
        status: 0,
        lat: { gte: userLat - delta, lte: userLat + delta },
        lng: { gte: userLng - delta, lte: userLng + delta },
        ...(category ? { category } : {}),
        ...(search   ? { OR: [{ name: { contains: search } }, { breed: { contains: search } }] } : {}),
      };

      const raw = await prisma.pet.findMany({
        where,
        include: {
          user: { select: { id: true, nickname: true, avatar: true } },
          ...(userId ? { favorites: { where: { userId }, select: { id: true } } } : {}),
        },
      });

      // Haversine 精算距离（km），过滤 + 排序
      const toRad = (d: number) => (d * Math.PI) / 180;
      const haversine = (lat1: number, lng1: number, lat2: number, lng2: number) => {
        const R = 6371;
        const dLat = toRad(lat2 - lat1);
        const dLng = toRad(lng2 - lng1);
        const a =
          Math.sin(dLat / 2) ** 2 +
          Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
        return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
      };

      const list = raw
        .map((p: any) => {
          const dist = haversine(userLat, userLng, Number(p.lat), Number(p.lng));
          return {
            ...p,
            lat: Number(p.lat),
            lng: Number(p.lng),
            dist_km: Math.round(dist * 10) / 10,
            isFavorited: userId ? (p.favorites?.length > 0) : false,
            favorites: undefined,
          };
        })
        .filter((p: any) => p.dist_km <= radiusKm)
        .sort((a: any, b: any) => a.dist_km - b.dist_km)
        .slice(skip, skip + Number(pageSize));

      return reply.send({ total: list.length, page: Number(page), list });
    }

    // 普通筛选（无距离）
    const where: any = {
      status: 0,
      ...(category ? { category } : {}),
      ...(adcode   ? { adcode }   : {}),
      ...(search   ? { OR: [{ name: { contains: search } }, { breed: { contains: search } }] } : {}),
    };

    const [total, raw] = await Promise.all([
      prisma.pet.count({ where }),
      prisma.pet.findMany({
        where,
        skip,
        take: Number(pageSize),
        orderBy: { createdAt: 'desc' },
        include: {
          user: { select: { id: true, nickname: true, avatar: true } },
          ...(userId ? { favorites: { where: { userId }, select: { id: true } } } : {}),
        },
      }),
    ]);

    const list = raw.map((p: any) => ({
      ...p,
      lat: p.lat ? Number(p.lat) : null,
      lng: p.lng ? Number(p.lng) : null,
      isFavorited: userId ? (p.favorites?.length > 0) : false,
      favorites: undefined,
    }));

    return reply.send({ total, page: Number(page), list });
  });

  // GET /api/pets/favorites — 我的收藏列表
  app.get('/favorites', { preHandler: requireAuth }, async (req, reply) => {
    const userId = req.user.userId;
    const favs = await prisma.favorite.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      include: {
        pet: {
          include: { user: { select: { id: true, nickname: true, avatar: true } } },
        },
      },
    });
    return reply.send(favs.map((f: any) => ({ ...f.pet, isFavorited: true })));
  });

  // POST /api/pets/:id/favorite — 切换收藏
  app.post<{ Params: { id: string } }>(
    '/:id/favorite',
    { preHandler: requireAuth },
    async (req, reply) => {
      const userId = req.user.userId;
      const petId  = Number(req.params.id);

      const existing = await prisma.favorite.findUnique({
        where: { userId_petId: { userId, petId } },
      });

      if (existing) {
        await prisma.favorite.delete({ where: { userId_petId: { userId, petId } } });
        return reply.send({ favorited: false });
      } else {
        await prisma.favorite.create({ data: { userId, petId } });
        return reply.send({ favorited: true });
      }
    },
  );

  // GET /api/pets/:id/apply-count — 该宠物收到的有效申请数（公开）
  app.get<{ Params: { id: string } }>('/:id/apply-count', async (req, reply) => {
    const count = await (prisma as any).application.count({
      where: {
        petId: Number(req.params.id),
        status: { notIn: ['cancelled', 'rejected'] },
      },
    });
    return reply.send({ count });
  });

  // GET /api/pets/:id/apply-status — 当前用户对该宠物的申请状态（需登录）
  app.get<{ Params: { id: string } }>(
    '/:id/apply-status',
    { preHandler: requireAuth },
    async (req, reply) => {
      const userId = (req as any).user.userId;
      const petId = Number(req.params.id);

      const appl = await (prisma as any).application.findFirst({
        where: { userId, petId },
        orderBy: { createdAt: 'desc' },
        select: { id: true, status: true, rejectedAt: true },
      });

      if (!appl) return reply.send({ status: 'none' });

      if (['pending', 'approved', 'completed'].includes(appl.status)) {
        return reply.send({ status: appl.status, applicationId: appl.id });
      }

      if (appl.status === 'cancelled') {
        return reply.send({ status: 'cancelled' });
      }

      // rejected — 计算冷却
      if (appl.status === 'rejected') {
        if (!appl.rejectedAt) return reply.send({ status: 'rejected', canReapply: true });
        const cooldownUntil = new Date(appl.rejectedAt.getTime() + 30 * 24 * 60 * 60 * 1000);
        const now = new Date();
        if (now < cooldownUntil) {
          const daysLeft = Math.ceil((cooldownUntil.getTime() - now.getTime()) / (24 * 60 * 60 * 1000));
          return reply.send({ status: 'rejected', canReapply: false, cooldownUntil: cooldownUntil.toISOString(), daysLeft });
        }
        return reply.send({ status: 'rejected', canReapply: true });
      }

      return reply.send({ status: appl.status });
    }
  );

  // GET /api/pets/:id  —— 详情
  app.get<{ Params: { id: string } }>('/:id', { preHandler: optionalAuth }, async (req, reply) => {
    const userId: number | undefined = (req as any).user?.userId;
    const pet = await prisma.pet.findUnique({
      where: { id: Number(req.params.id) },
      include: {
        user: { select: { id: true, nickname: true, avatar: true } },
        ...(userId ? { favorites: { where: { userId }, select: { id: true } } } : {}),
      },
    });
    if (!pet) return reply.code(404).send({ error: '宠物不存在' });
    return reply.send({
      ...pet,
      lat: pet.lat ? Number(pet.lat) : null,
      lng: pet.lng ? Number(pet.lng) : null,
      isFavorited: userId ? ((pet as any).favorites?.length > 0) : false,
      favorites: undefined,
    });
  });

  // POST /api/pets  —— 发布领养
  app.post<{
    Body: {
      name: string;
      category: string;
      age: string;
      gender?: number;
      desc?: string;
      images: string[];
      adcode: string;
      locationName: string;
      citycode?: string;
      lat?: number;
      lng?: number;
    };
  }>('/', { preHandler: requireAuth }, async (req, reply) => {
    const pet = await prisma.pet.create({
      data: { ...req.body, userId: req.user.userId },
    });
    return reply.code(201).send(pet);
  });

  // PATCH /api/pets/:id/status  —— 更新状态（下架、已领养）
  app.patch<{
    Params: { id: string };
    Body: { status: number };
  }>('/:id/status', { preHandler: requireAuth }, async (req, reply) => {
    const pet = await prisma.pet.findUnique({ where: { id: Number(req.params.id) } });
    if (!pet) return reply.code(404).send({ error: '宠物不存在' });
    if (pet.userId !== req.user.userId) return reply.code(403).send({ error: '无权操作' });

    const updated = await prisma.pet.update({
      where: { id: Number(req.params.id) },
      data: { status: req.body.status },
    });
    return reply.send(updated);
  });

  // PUT /api/pets/:id  —— 编辑更新
  app.put<{
    Params: { id: string };
    Body: {
      name?: string; category?: string; age?: string; gender?: number;
      desc?: string; images?: string[]; adcode?: string; locationName?: string;
      citycode?: string; lat?: number; lng?: number; breed?: string; weight?: string;
      vaccinated?: number; traits?: string[]; requirements?: string[];
    };
  }>('/:id', { preHandler: requireAuth }, async (req, reply) => {
    const pet = await prisma.pet.findUnique({ where: { id: Number(req.params.id) } });
    if (!pet) return reply.code(404).send({ error: '宠物不存在' });
    if (pet.userId !== req.user.userId) return reply.code(403).send({ error: '无权操作' });

    const updated = await prisma.pet.update({
      where: { id: Number(req.params.id) },
      data: req.body,
      include: { user: { select: { id: true, nickname: true, avatar: true } } },
    });
    return reply.send({
      ...updated,
      lat: updated.lat ? Number(updated.lat) : null,
      lng: updated.lng ? Number(updated.lng) : null,
    });
  });

  // DELETE /api/pets/:id  —— 删除
  app.delete<{ Params: { id: string } }>('/:id', { preHandler: requireAuth }, async (req, reply) => {
    const pet = await prisma.pet.findUnique({ where: { id: Number(req.params.id) } });
    if (!pet) return reply.code(404).send({ error: '宠物不存在' });
    if (pet.userId !== req.user.userId) return reply.code(403).send({ error: '无权操作' });

    await prisma.pet.delete({ where: { id: Number(req.params.id) } });
    return reply.code(204).send();
  });
}
