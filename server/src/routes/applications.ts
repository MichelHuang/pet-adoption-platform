import { FastifyInstance } from 'fastify';
import prisma from '../utils/prisma';
import { requireAuth } from '../plugins/auth';
import { pushToUser } from './messages';
import '../types';

const petSelect = {
  id: true, name: true, category: true, age: true,
  gender: true, images: true, locationName: true,
  user: { select: { id: true, nickname: true, avatar: true } },
};

async function createNotification(userId: number, fromUserId: number, type: string, targetId?: number) {
  await (prisma as any).notification.create({
    data: { userId, fromUserId, type, targetId: targetId ?? null },
  });
  pushToUser(userId, { type: 'notification', data: { type } });
}

export async function applicationRoutes(app: FastifyInstance) {

  // GET /api/applications — 我提交的申请列表
  app.get<{ Querystring: { status?: string } }>(
    '/',
    { preHandler: requireAuth },
    async (req, reply) => {
      const userId = req.user.userId;
      const { status } = req.query;
      const where: any = { userId, ...(status ? { status } : {}) };
      const list = await (prisma as any).application.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        include: {
          pet: { select: petSelect },
          agreement: { select: { id: true, status: true, templateType: true } },
          handover: { select: { id: true, status: true, method: true } },
          followups: { select: { id: true, day: true, status: true } },
        },
      });
      return reply.send(list);
    }
  );

  // GET /api/applications/pending-count
  app.get('/pending-count', { preHandler: requireAuth }, async (req, reply) => {
    const userId = req.user.userId;
    const count = await (prisma as any).application.count({
      where: { userId, status: 'pending' },
    });
    return reply.send({ count });
  });

  // GET /api/applications/pending-tasks — 全流程待办任务（宠主+申请人双视角）
  app.get('/pending-tasks', { preHandler: requireAuth }, async (req, reply) => {
    const userId = req.user.userId;
    const tasks: Array<{
      id: string; type: string; label: string; subLabel?: string;
      route: string; petName: string; petImage?: string | null;
    }> = [];

    // ── 宠主视角：查我的宠物上的所有活跃申请 ────────────────────────────
    const ownerApps = await (prisma as any).application.findMany({
      where: {
        pet: { userId },
        status: { in: ['pending', 'approved'] },
      },
      include: {
        pet: { select: { id: true, name: true, images: true } },
        agreement: { select: { status: true } },
        handover: { select: { status: true, method: true } },
        followups: { select: { day: true, status: true } },
      },
    });

    // 聚合：同一宠物有多少待审核申请
    const pendingByPet: Record<number, { count: number; petName: string; petImage: string | null; appId: number }> = {};
    for (const a of ownerApps) {
      if (a.status === 'pending') {
        if (!pendingByPet[a.petId]) {
          pendingByPet[a.petId] = { count: 0, petName: a.pet.name, petImage: a.pet.images?.[0] ?? null, appId: a.id };
        }
        pendingByPet[a.petId].count++;
        pendingByPet[a.petId].appId = a.id; // last one, list page handles multiple
      }
    }
    for (const [petId, info] of Object.entries(pendingByPet)) {
      tasks.push({
        id: `incoming_${petId}`,
        type: 'incoming_application',
        label: `${info.count} 条待审核领养申请`,
        subLabel: info.petName,
        route: info.count === 1 ? `/incoming-application/${info.appId}` : '/incoming-applications',
        petName: info.petName,
        petImage: info.petImage,
      });
    }

    // 宠主：已通过申请的后续流程
    for (const a of ownerApps) {
      if (a.status !== 'approved') continue;
      const petImg = a.pet.images?.[0] ?? null;

      // 协议：领养人已签，等宠主签
      if (a.agreement?.status === 'adopter_signed') {
        tasks.push({
          id: `ag_owner_${a.id}`, type: 'sign_agreement',
          label: '领养人已签署协议，请确认签字',
          subLabel: a.pet.name,
          route: `/agreement/${a.id}`,
          petName: a.pet.name, petImage: petImg,
        });
      }

      // 交接：协议完成但还没发起交接
      if (a.agreement?.status === 'completed' && !a.handover) {
        tasks.push({
          id: `hv_init_${a.id}`, type: 'init_handover',
          label: '协议已完成，请安排宠物交接',
          subLabel: a.pet.name,
          route: `/handover/${a.id}?role=owner`,
          petName: a.pet.name, petImage: petImg,
        });
      }

      // 面交：领养人已GPS打卡，宠主需确认完成
      if (a.handover?.status === 'adopter_confirmed') {
        tasks.push({
          id: `hv_complete_${a.id}`, type: 'complete_handover',
          label: '领养人已到场，请确认完成面交',
          subLabel: a.pet.name,
          route: `/handover/${a.id}?role=owner`,
          petName: a.pet.name, petImage: petImg,
        });
      }

      // 收到回访
      const submittedFollowups = (a.followups ?? []).filter((f: any) => f.status === 'submitted');
      if (submittedFollowups.length > 0) {
        tasks.push({
          id: `fu_owner_${a.id}`, type: 'followup_received',
          label: `收到领养回访（第 ${submittedFollowups.map((f: any) => f.day).join('/')} 天）`,
          subLabel: a.pet.name,
          route: `/incoming-application/${a.id}`,
          petName: a.pet.name, petImage: petImg,
        });
      }
    }

    // ── 申请人视角：我提交的申请的后续流程 ──────────────────────────────
    const myApps = await (prisma as any).application.findMany({
      where: { userId, status: { in: ['pending', 'approved'] } },
      include: {
        pet: { select: { id: true, name: true, images: true } },
        agreement: { select: { status: true } },
        handover: { select: { status: true, method: true, adopterCheckedIn: true } },
        followups: { select: { day: true, status: true } },
      },
    });

    for (const a of myApps) {
      const petImg = a.pet.images?.[0] ?? null;

      // 待签协议（宠主已发起，等我签）
      if (a.agreement?.status === 'pending') {
        tasks.push({
          id: `ag_adopter_${a.id}`, type: 'sign_agreement_adopter',
          label: '请签署领养协议',
          subLabel: a.pet.name,
          route: `/agreement/${a.id}`,
          petName: a.pet.name, petImage: petImg,
        });
      }

      // 待确认收货（运输）
      if (a.handover?.status === 'sent') {
        tasks.push({
          id: `hv_confirm_${a.id}`, type: 'confirm_receipt',
          label: '宠物已寄出，请确认收到',
          subLabel: a.pet.name,
          route: `/handover/${a.id}`,
          petName: a.pet.name, petImage: petImg,
        });
      }

      // 待GPS打卡（线下面交）
      if (a.handover?.status === 'pending' && !a.handover.adopterCheckedIn) {
        tasks.push({
          id: `hv_checkin_${a.id}`, type: 'gps_checkin',
          label: '面交预约已确认，请前往打卡',
          subLabel: a.pet.name,
          route: `/handover/${a.id}`,
          petName: a.pet.name, petImage: petImg,
        });
      }

      // 待提交回访
      const pendingFollowups = (a.followups ?? []).filter((f: any) => f.status === 'pending');
      for (const fu of pendingFollowups) {
        tasks.push({
          id: `fu_${a.id}_${fu.day}`, type: 'submit_followup',
          label: `领养回访 · 第 ${fu.day} 天打卡`,
          subLabel: a.pet.name,
          route: `/followup/${a.id}`,
          petName: a.pet.name, petImage: petImg,
        });
      }
    }

    return reply.send({ tasks });
  });

  // GET /api/applications/incoming — 别人对我宠物的申请（宠主视角）
  app.get<{ Querystring: { status?: string } }>(
    '/incoming',
    { preHandler: requireAuth },
    async (req, reply) => {
      const userId = req.user.userId;
      const { status } = req.query;
      const where: any = { pet: { userId }, ...(status ? { status } : {}) };
      const list = await (prisma as any).application.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        include: {
          pet:  { select: petSelect },
          user: { select: { id: true, nickname: true, avatar: true } },
          agreement: { select: { id: true, status: true } },
          handover: { select: { id: true, status: true, method: true } },
        },
      });
      return reply.send(list);
    }
  );

  // GET /api/applications/:id — 单条申请详情
  app.get<{ Params: { id: string } }>(
    '/:id',
    { preHandler: requireAuth },
    async (req, reply) => {
      const userId = req.user.userId;
      const id = Number(req.params.id);
      const appl = await (prisma as any).application.findUnique({
        where: { id },
        include: {
          pet:  { select: { ...petSelect, userId: true } },
          user: { select: { id: true, nickname: true, avatar: true, phone: true, email: true } },
          agreement: true,
          handover: true,
          followups: { orderBy: { day: 'asc' } },
        },
      });
      if (!appl) return reply.code(404).send({ error: '申请不存在' });
      if (appl.userId !== userId && appl.pet.userId !== userId) {
        return reply.code(403).send({ error: '无权查看' });
      }
      return reply.send(appl);
    }
  );

  // POST /api/applications — 提交申请（含结构化表单）
  app.post<{ Body: { petId: number; formData: Record<string, unknown>; message?: string } }>(
    '/',
    { preHandler: requireAuth },
    async (req, reply) => {
      const userId = req.user.userId;
      const { petId, formData, message } = req.body;

      const pet = await prisma.pet.findUnique({
        where: { id: petId },
        select: { userId: true, status: true, name: true },
      });
      if (!pet) return reply.code(404).send({ error: '宠物不存在' });
      if (pet.status !== 0) return reply.code(400).send({ error: '该宠物已找到领养家庭' });
      if (pet.userId === userId) return reply.code(400).send({ error: '不能申请领养自己发布的宠物' });

      const existing = await (prisma as any).application.findFirst({
        where: { userId, petId },
        orderBy: { createdAt: 'desc' },
      });
      if (existing) {
        if (['pending', 'approved', 'completed'].includes(existing.status)) {
          return reply.code(400).send({ error: '您已提交过申请' });
        }
        if (existing.status === 'rejected' && existing.rejectedAt) {
          const cooldownUntil = new Date(existing.rejectedAt.getTime() + 30 * 24 * 60 * 60 * 1000);
          if (new Date() < cooldownUntil) {
            return reply.code(400).send({
              error: '申请冷却中',
              cooldownUntil: cooldownUntil.toISOString(),
            });
          }
        }
      }

      const appl = await (prisma as any).application.create({
        data: { userId, petId, formData: formData ?? null, message: message ?? null },
        include: { pet: { select: petSelect } },
      });

      // 通知宠主
      await createNotification(pet.userId, userId, 'application_received', appl.id);

      return reply.code(201).send(appl);
    }
  );

  // PATCH /api/applications/:id/cancel — 申请人撤销
  app.patch<{ Params: { id: string } }>(
    '/:id/cancel',
    { preHandler: requireAuth },
    async (req, reply) => {
      const userId = req.user.userId;
      const id = Number(req.params.id);
      const appl = await (prisma as any).application.findUnique({
        where: { id },
        include: { pet: { select: { userId: true } } },
      });
      if (!appl) return reply.code(404).send({ error: '申请不存在' });
      if (appl.userId !== userId) return reply.code(403).send({ error: '无权操作' });
      if (appl.status !== 'pending') return reply.code(400).send({ error: '只能撤销待审核的申请' });

      const updated = await (prisma as any).application.update({
        where: { id },
        data: { status: 'cancelled' },
        include: { pet: { select: petSelect } },
      });
      return reply.send(updated);
    }
  );

  // PATCH /api/applications/:id/approve — 宠主通过（自动拒绝其他申请）
  app.patch<{ Params: { id: string } }>(
    '/:id/approve',
    { preHandler: requireAuth },
    async (req, reply) => {
      const userId = req.user.userId;
      const id = Number(req.params.id);
      const appl = await (prisma as any).application.findUnique({
        where: { id },
        include: { pet: { select: { userId: true, id: true } } },
      });
      if (!appl) return reply.code(404).send({ error: '申请不存在' });
      if (appl.pet.userId !== userId) return reply.code(403).send({ error: '无权操作' });
      if (appl.status !== 'pending') return reply.code(400).send({ error: '该申请已处理' });

      // 找出同一宠物的其他待审申请
      const otherPending = await (prisma as any).application.findMany({
        where: { petId: appl.petId, status: 'pending', id: { not: id } },
        select: { id: true, userId: true },
      });

      await prisma.$transaction([
        (prisma as any).application.update({ where: { id }, data: { status: 'approved' } }),
        // 同时拒绝其他申请
        (prisma as any).application.updateMany({
          where: { petId: appl.petId, status: 'pending', id: { not: id } },
          data: { status: 'rejected', reason: '该宠物已被他人领养' },
        }),
        // 宠物标记为已找到领养家庭
        prisma.pet.update({ where: { id: appl.petId }, data: { status: 1 } }),
      ]);

      // 通知申请人：通过
      await createNotification(appl.userId, userId, 'application_approved', id);

      // 通知其他被拒绝的申请人
      for (const other of otherPending) {
        await createNotification(other.userId, userId, 'application_rejected', other.id);
      }

      const updated = await (prisma as any).application.findUnique({
        where: { id },
        include: { pet: { select: petSelect } },
      });
      return reply.send(updated);
    }
  );

  // PATCH /api/applications/:id/reject — 宠主拒绝
  app.patch<{ Params: { id: string }; Body: { reason?: string } }>(
    '/:id/reject',
    { preHandler: requireAuth },
    async (req, reply) => {
      const userId = req.user.userId;
      const id = Number(req.params.id);
      const appl = await (prisma as any).application.findUnique({
        where: { id },
        include: { pet: { select: { userId: true } } },
      });
      if (!appl) return reply.code(404).send({ error: '申请不存在' });
      if (appl.pet.userId !== userId) return reply.code(403).send({ error: '无权操作' });
      if (appl.status !== 'pending') return reply.code(400).send({ error: '该申请已处理' });

      const updated = await (prisma as any).application.update({
        where: { id },
        data: { status: 'rejected', reason: req.body.reason ?? null, rejectedAt: new Date() },
        include: { pet: { select: petSelect } },
      });

      // 通知申请人：被拒绝
      await createNotification(appl.userId, userId, 'application_rejected', id);

      return reply.send(updated);
    }
  );

  // ── 电子协议 ─────────────────────────────────────────────────────────────

  // POST /api/applications/:id/agreement — 宠主发起协议
  app.post<{ Params: { id: string }; Body: { templateType?: string; customFileUrl?: string } }>(
    '/:id/agreement',
    { preHandler: requireAuth },
    async (req, reply) => {
      const userId = req.user.userId;
      const id = Number(req.params.id);
      const appl = await (prisma as any).application.findUnique({
        where: { id },
        include: { pet: { select: { userId: true } } },
      });
      if (!appl) return reply.code(404).send({ error: '申请不存在' });
      if (appl.pet.userId !== userId) return reply.code(403).send({ error: '无权操作' });
      if (appl.status !== 'approved') return reply.code(400).send({ error: '申请未通过，无法发起协议' });

      const existing = await (prisma as any).adoptionAgreement.findUnique({ where: { applicationId: id } });
      if (existing) return reply.code(400).send({ error: '协议已发起' });

      const agreement = await (prisma as any).adoptionAgreement.create({
        data: {
          applicationId: id,
          templateType: req.body.templateType ?? 'platform',
          customFileUrl: req.body.customFileUrl ?? null,
        },
      });

      // 通知领养人签署
      await createNotification(appl.userId, userId, 'agreement_to_sign', id);

      return reply.code(201).send(agreement);
    }
  );

  // PATCH /api/applications/:id/agreement/adopter-sign — 领养人签字
  app.patch<{ Params: { id: string }; Body: { signature: string } }>(
    '/:id/agreement/adopter-sign',
    { preHandler: requireAuth },
    async (req, reply) => {
      const userId = req.user.userId;
      const id = Number(req.params.id);
      const appl = await (prisma as any).application.findUnique({
        where: { id },
        include: { pet: { select: { userId: true } }, agreement: true },
      });
      if (!appl) return reply.code(404).send({ error: '申请不存在' });
      if (appl.userId !== userId) return reply.code(403).send({ error: '无权操作' });
      if (!appl.agreement) return reply.code(400).send({ error: '协议未发起' });
      if (appl.agreement.status !== 'pending') return reply.code(400).send({ error: '已签署' });

      const agreement = await (prisma as any).adoptionAgreement.update({
        where: { applicationId: id },
        data: { adopterSignature: req.body.signature, adopterSignedAt: new Date(), status: 'adopter_signed' },
      });

      // 通知宠主确认签字
      await createNotification(appl.pet.userId, userId, 'agreement_signed', id);

      return reply.send(agreement);
    }
  );

  // PATCH /api/applications/:id/agreement/owner-sign — 宠主确认签字（完成协议）
  app.patch<{ Params: { id: string }; Body: { signature: string } }>(
    '/:id/agreement/owner-sign',
    { preHandler: requireAuth },
    async (req, reply) => {
      const userId = req.user.userId;
      const id = Number(req.params.id);
      const appl = await (prisma as any).application.findUnique({
        where: { id },
        include: { pet: { select: { userId: true } }, agreement: true },
      });
      if (!appl) return reply.code(404).send({ error: '申请不存在' });
      if (appl.pet.userId !== userId) return reply.code(403).send({ error: '无权操作' });
      if (!appl.agreement || appl.agreement.status !== 'adopter_signed') {
        return reply.code(400).send({ error: '等待领养人签署' });
      }

      const agreement = await (prisma as any).adoptionAgreement.update({
        where: { applicationId: id },
        data: { ownerSignature: req.body.signature, ownerSignedAt: new Date(), status: 'completed' },
      });

      // 通知领养人协议完成
      await createNotification(appl.userId, userId, 'agreement_completed', id);

      return reply.send(agreement);
    }
  );

  // ── 交接流程 ─────────────────────────────────────────────────────────────

  // POST /api/applications/:id/handover — 宠主发起交接
  app.post<{
    Params: { id: string };
    Body: {
      method: 'transport' | 'offline';
      trackingNumber?: string;
      appointmentTime?: string;
      appointmentLat?: number;
      appointmentLng?: number;
      appointmentAddr?: string;
      ownerPhotos?: string[];
    };
  }>(
    '/:id/handover',
    { preHandler: requireAuth },
    async (req, reply) => {
      const userId = req.user.userId;
      const id = Number(req.params.id);
      const appl = await (prisma as any).application.findUnique({
        where: { id },
        include: { pet: { select: { userId: true } }, agreement: true },
      });
      if (!appl) return reply.code(404).send({ error: '申请不存在' });
      if (appl.pet.userId !== userId) return reply.code(403).send({ error: '无权操作' });
      if (!appl.agreement || appl.agreement.status !== 'completed') {
        return reply.code(400).send({ error: '请先完成电子协议' });
      }
      const existing = await (prisma as any).adoptionHandover.findUnique({ where: { applicationId: id } });
      if (existing) return reply.code(400).send({ error: '交接已发起' });

      const { method, trackingNumber, appointmentTime, appointmentLat, appointmentLng, appointmentAddr, ownerPhotos } = req.body;

      const handover = await (prisma as any).adoptionHandover.create({
        data: {
          applicationId: id,
          method,
          trackingNumber: trackingNumber ?? null,
          appointmentTime: appointmentTime ? new Date(appointmentTime) : null,
          appointmentLat: appointmentLat ?? null,
          appointmentLng: appointmentLng ?? null,
          appointmentAddr: appointmentAddr ?? null,
          ownerPhotos: ownerPhotos?.length ? JSON.stringify(ownerPhotos) : null,
          status: method === 'transport' ? 'sent' : 'pending',
        },
      });

      // 通知领养人
      const notifType = method === 'transport' ? 'handover_sent' : 'handover_scheduled';
      await createNotification(appl.userId, userId, notifType, id);

      return reply.code(201).send(handover);
    }
  );

  // PATCH /api/applications/:id/handover/checkin — 领养人GPS打卡（线下面交）
  app.patch<{ Params: { id: string }; Body: { lat: number; lng: number } }>(
    '/:id/handover/checkin',
    { preHandler: requireAuth },
    async (req, reply) => {
      const userId = req.user.userId;
      const id = Number(req.params.id);
      const appl = await (prisma as any).application.findUnique({
        where: { id },
        include: { handover: true },
      });
      if (!appl || appl.userId !== userId) return reply.code(403).send({ error: '无权操作' });
      if (!appl.handover || appl.handover.method !== 'offline') {
        return reply.code(400).send({ error: '非线下面交模式' });
      }

      // 验证距离 ≤ 500m
      const { lat, lng } = req.body;
      const aLat = Number(appl.handover.appointmentLat);
      const aLng = Number(appl.handover.appointmentLng);
      const dist = haversine(lat, lng, aLat, aLng);
      if (dist > 500) {
        return reply.code(400).send({ error: `距约定地点 ${Math.round(dist)}m，需在 500m 范围内才能签到` });
      }

      const handover = await (prisma as any).adoptionHandover.update({
        where: { applicationId: id },
        data: { adopterCheckedIn: true, adopterLat: lat, adopterLng: lng, status: 'adopter_confirmed' },
      });
      return reply.send(handover);
    }
  );

  // PATCH /api/applications/:id/handover/complete — 领养人确认收到（运输模式）或宠主确认完成（线下）
  app.patch<{ Params: { id: string }; Body: { adopterPhotos?: string[] } }>(
    '/:id/handover/complete',
    { preHandler: requireAuth },
    async (req, reply) => {
      const userId = req.user.userId;
      const id = Number(req.params.id);
      const appl = await (prisma as any).application.findUnique({
        where: { id },
        include: { pet: { select: { userId: true } }, handover: true },
      });
      if (!appl) return reply.code(404).send({ error: '申请不存在' });

      const isAdopter = appl.userId === userId;
      const isOwner = appl.pet.userId === userId;
      if (!isAdopter && !isOwner) return reply.code(403).send({ error: '无权操作' });

      const { adopterPhotos } = req.body;
      const handover = await (prisma as any).adoptionHandover.update({
        where: { applicationId: id },
        data: {
          status: 'completed',
          adopterPhotos: adopterPhotos?.length ? JSON.stringify(adopterPhotos) : null,
        },
      });

      // 更新申请状态
      await (prisma as any).application.update({ where: { id }, data: { status: 'completed' } });

      // 创建30天回访任务
      await (prisma as any).adoptionFollowup.createMany({
        data: [1, 7, 30].map(day => ({ applicationId: id, day })),
      });

      // 通知双方
      const otherId = isAdopter ? appl.pet.userId : appl.userId;
      await createNotification(otherId, userId, 'handover_completed', id);

      return reply.send(handover);
    }
  );

  // ── 回访 ────────────────────────────────────────────────────────────────

  // GET /api/applications/:id/followups — 获取回访列表
  app.get<{ Params: { id: string } }>(
    '/:id/followups',
    { preHandler: requireAuth },
    async (req, reply) => {
      const userId = req.user.userId;
      const id = Number(req.params.id);
      const appl = await (prisma as any).application.findUnique({
        where: { id },
        include: { pet: { select: { userId: true } } },
      });
      if (!appl) return reply.code(404).send({ error: '申请不存在' });
      if (appl.userId !== userId && appl.pet.userId !== userId) {
        return reply.code(403).send({ error: '无权查看' });
      }
      const followups = await (prisma as any).adoptionFollowup.findMany({
        where: { applicationId: id },
        orderBy: { day: 'asc' },
      });
      return reply.send(followups);
    }
  );

  // POST /api/applications/:id/followups/:day — 领养人提交回访
  app.post<{ Params: { id: string; day: string }; Body: { photos: string[]; note?: string } }>(
    '/:id/followups/:day',
    { preHandler: requireAuth },
    async (req, reply) => {
      const userId = req.user.userId;
      const id = Number(req.params.id);
      const day = Number(req.params.day);
      if (![1, 7, 30].includes(day)) return reply.code(400).send({ error: '无效的回访日' });

      const appl = await (prisma as any).application.findUnique({
        where: { id },
        include: { pet: { select: { userId: true } } },
      });
      if (!appl || appl.userId !== userId) return reply.code(403).send({ error: '无权操作' });

      const followup = await (prisma as any).adoptionFollowup.update({
        where: { applicationId_day: { applicationId: id, day } },
        data: {
          photos: req.body.photos?.length ? JSON.stringify(req.body.photos) : null,
          note: req.body.note ?? null,
          submittedAt: new Date(),
          status: 'submitted',
        },
      });

      // 通知宠主
      await createNotification(appl.pet.userId, userId, 'followup_received', id);

      return reply.send(followup);
    }
  );
}

// 计算两点之间的距离（米）
function haversine(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371000;
  const φ1 = (lat1 * Math.PI) / 180;
  const φ2 = (lat2 * Math.PI) / 180;
  const Δφ = ((lat2 - lat1) * Math.PI) / 180;
  const Δλ = ((lng2 - lng1) * Math.PI) / 180;
  const a = Math.sin(Δφ / 2) ** 2 + Math.cos(φ1) * Math.cos(φ2) * Math.sin(Δλ / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}
