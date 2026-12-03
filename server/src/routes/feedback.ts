import { FastifyInstance } from 'fastify';
import nodemailer from 'nodemailer';

const mailer = nodemailer.createTransport({
  host: 'smtp.qq.com',
  port: 465,
  secure: true,
  auth: { user: process.env['SMTP_USER'] ?? '', pass: process.env['SMTP_PASS'] ?? '' },
});
import prisma from '../utils/prisma';
import { requireAuth } from '../plugins/auth';
import { pushToUser } from './messages';
import { getBannedReason } from '../utils/contentFilter';
import '../types';

// ── 项目背景 system prompt ──────────────────────────────────
const SYSTEM_PROMPT = `你是「宠物领养平台客服领养平台」的智能客服助手，名字叫晓晓。
你的职责是帮助用户解答关于本平台的各类问题，语气亲切、简洁，适当使用 emoji。

平台核心功能：
- 浏览宠物列表，点击「申请领养」提交领养申请，宠物主人 48 小时内审核
- 发布宠物（点底部「+」→「发布领养」），填写信息后提交
- 发帖/论坛（点底部「+」→「发布帖子」）
- 私信聊天：进入宠物详情点「聊聊」联系发布者
- 收藏：详情页右上角爱心图标，查看「我的→收藏」
- 领养申请进度：「我的→待处理」查看
- 会员（VIP）：「我的→会员服务」，享优先审核、专属客服等权益
- 意见反馈：「我的→意见反馈」提交，官方 3 个工作日内回复
- 宠物状态「已找到家」表示已被领养，不再接受申请
- 修改密码/忘记密码：登录页「忘记密码」，用手机号或邮箱验证

如果用户上传了图片，请根据图片内容结合平台背景给出帮助。
如果遇到无法回答的问题，建议用户点击「转人工」联系真人客服。
回复语言与用户一致（用户说中文就用中文）。`;

// ── 调用智谱 GLM API ────────────────────────────────────────
interface GlmMessage {
  role: 'system' | 'user' | 'assistant';
  content: string | { type: string; text?: string; image_url?: { url: string } }[];
}

async function callGlm(messages: GlmMessage[], hasImage: boolean): Promise<string> {
  const model = hasImage ? 'glm-4v-flash' : 'glm-4-flash';
  const apiKey = process.env['ZHIPU_API_KEY'];
  if (!apiKey) throw new Error('ZHIPU_API_KEY not set');

  const res = await fetch('https://open.bigmodel.cn/api/paas/v4/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      messages,
      max_tokens: 1024,
      temperature: 0.7,
    }),
  });

  if (!res.ok) {
    const err = await res.text();
    throw new Error(`GLM API error ${res.status}: ${err}`);
  }

  const data = await res.json() as any;
  return data.choices?.[0]?.message?.content ?? '抱歉，我暂时无法回答，请稍后再试。';
}

// ── 路由 ──────────────────────────────────────────────────
export async function feedbackRoutes(app: FastifyInstance) {

  // POST /api/feedback/ai-chat — 发送消息（支持图片 base64）
  app.post<{ Body: { content: string; image?: string } }>(
    '/ai-chat',
    { preHandler: requireAuth },
    async (req, reply) => {
      const userId = req.user.userId;
      const { content, image } = req.body;
      if (!content?.trim() && !image) return reply.code(400).send({ error: '消息不能为空' });

      const text = content?.trim() ?? '';

      // 存用户消息（图片不落库，仅记录文字内容）
      await (prisma as any).aiChatMessage.create({
        data: { userId, role: 'user', content: text || '[图片]' },
      });

      // 拼装历史上下文（最近 10 条）
      const history = await (prisma as any).aiChatMessage.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        take: 11, // 含刚存的那条
      }) as any[];
      history.reverse();
      // 去掉刚存的（最后一条），作为上文
      const ctxMsgs = history.slice(0, -1);

      // 构造 messages
      const messages: GlmMessage[] = [
        { role: 'system', content: SYSTEM_PROMPT },
        ...ctxMsgs.map((m: any) => ({
          role: m.role as 'user' | 'assistant',
          content: m.content,
        })),
      ];

      // 当前用户消息（有图片则用多模态格式）
      if (image) {
        const parts: GlmMessage['content'] = [];
        if (text) parts.push({ type: 'text', text });
        parts.push({ type: 'image_url', image_url: { url: image } });
        messages.push({ role: 'user', content: parts });
      } else {
        messages.push({ role: 'user', content: text });
      }

      const answer = await callGlm(messages, !!image);

      // AI 回复内容审核
      const bannedReason = getBannedReason(answer);
      const safeAnswer = bannedReason
        ? '抱歉，我的回答触发了安全审核机制，请换个问题或联系人工客服获取帮助。'
        : answer;

      // 存 AI 回复（存审核后的内容）
      const aiMsg = await (prisma as any).aiChatMessage.create({
        data: { userId, role: 'assistant', content: safeAnswer },
      });

      return reply.send({ content: safeAnswer, id: aiMsg.id, createdAt: aiMsg.createdAt });
    }
  );

  // GET /api/feedback/ai-chat/history — 获取对话历史（按天分组）
  app.get(
    '/ai-chat/history',
    { preHandler: requireAuth },
    async (req, reply) => {
      const userId = req.user.userId;
      const messages = await (prisma as any).aiChatMessage.findMany({
        where: { userId },
        orderBy: { createdAt: 'asc' },
      });

      const groups: Record<string, typeof messages> = {};
      for (const msg of messages) {
        const day = new Date(msg.createdAt).toLocaleDateString('zh-CN', {
          year: 'numeric', month: '2-digit', day: '2-digit',
        });
        if (!groups[day]) groups[day] = [];
        groups[day].push(msg);
      }

      return reply.send(Object.entries(groups).map(([date, msgs]) => ({ date, messages: msgs })));
    }
  );

  // POST /api/feedback — 提交意见反馈
  app.post<{ Body: { type: string; content: string; contact?: string; images?: string[] } }>(
    '/',
    { preHandler: requireAuth },
    async (req, reply) => {
      const userId = req.user.userId;
      const { type, content, contact, images } = req.body;

      const fb = await (prisma as any).feedback.create({
        data: { userId, type, content: content.trim(), contact: contact ?? null, images: images ? JSON.stringify(images) : null },
      });
      return reply.code(201).send(fb);
    }
  );

  // GET /api/feedback — 用户查自己的，admin 查全部；支持 ?status= 筛选
  app.get<{ Querystring: { status?: string } }>(
    '/',
    { preHandler: requireAuth },
    async (req, reply) => {
      const userId = req.user.userId;
      const adminId = Number(process.env['ADMIN_USER_ID']);
      const isAdmin = userId === adminId;
      const { status } = req.query;

      const where: any = isAdmin ? {} : { userId };
      if (status && status !== 'all') {
        if (status === 'unresolved') {
          where.status = { in: ['pending', 'active'] };
        } else {
          where.status = status;
        }
      }

      const list = await (prisma as any).feedback.findMany({
        where,
        orderBy: { updatedAt: 'desc' },
        include: { user: { select: { id: true, nickname: true, avatar: true } } },
      });
      return reply.send(list);
    }
  );

  // GET /api/feedback/:id/messages — 获取反馈对话消息
  app.get<{ Params: { id: string } }>(
    '/:id/messages',
    { preHandler: requireAuth },
    async (req, reply) => {
      const userId = req.user.userId;
      const adminId = Number(process.env['ADMIN_USER_ID']);
      const fb = await (prisma as any).feedback.findUnique({
        where: { id: Number(req.params.id) },
        select: { userId: true },
      });
      if (!fb) return reply.code(404).send({ error: '不存在' });
      if (userId !== fb.userId && userId !== adminId) return reply.code(403).send({ error: '无权查看' });

      const messages = await (prisma as any).feedbackMessage.findMany({
        where: { feedbackId: Number(req.params.id) },
        orderBy: { createdAt: 'asc' },
        include: { fromUser: { select: { id: true, nickname: true, avatar: true } } },
      });
      return reply.send(messages);
    }
  );

  // POST /api/feedback/:id/messages — 发送消息（含内容审核）
  app.post<{ Params: { id: string }; Body: { content?: string; images?: string[] } }>(
    '/:id/messages',
    { preHandler: requireAuth },
    async (req, reply) => {
      const userId = req.user.userId;
      const adminId = Number(process.env['ADMIN_USER_ID']);
      const isAdmin = userId === adminId;
      const fbId = Number(req.params.id);

      const fb = await (prisma as any).feedback.findUnique({
        where: { id: fbId },
        include: { user: { select: { id: true, email: true, nickname: true } } },
      });
      if (!fb) return reply.code(404).send({ error: '不存在' });
      if (fb.status === 'resolved') return reply.code(400).send({ error: '该反馈已关闭' });
      if (!isAdmin && userId !== fb.userId) return reply.code(403).send({ error: '无权操作' });

      const { content = '', images = [] } = req.body;
      if (!content.trim() && images.length === 0) return reply.code(400).send({ error: '消息不能为空' });

      // 文本审核
      if (content.trim()) {
        const reason = getBannedReason(content);
        if (reason) return reply.code(400).send({ error: `内容违规：${reason}` });
      }

      // 图片数量限制
      if (images.length > 5) return reply.code(400).send({ error: '最多上传 5 张图片' });

      const msg = await (prisma as any).feedbackMessage.create({
        data: {
          feedbackId: fbId,
          fromUserId: userId,
          content: content.trim(),
          images: images.length > 0 ? JSON.stringify(images) : null,
        },
        include: { fromUser: { select: { id: true, nickname: true, avatar: true } } },
      });

      // 更新反馈状态为 active，并更新 updatedAt
      await (prisma as any).feedback.update({
        where: { id: fbId },
        data: { status: 'active', updatedAt: new Date() },
      });

      // 若是 admin 回复，给用户发通知 + 邮件
      if (isAdmin) {
        try {
          await (prisma as any).notification.create({
            data: { userId: fb.userId, fromUserId: userId, type: 'feedback_reply', targetId: fbId },
          });
          pushToUser(fb.userId, { type: 'notification', data: { type: 'feedback_reply' } });
          if (fb.user.email && content.trim()) {
            mailer.sendMail({
              from: process.env['SMTP_FROM'] ?? process.env['SMTP_USER'],
              to: fb.user.email,
              subject: '您的反馈已收到官方回复',
              html: '<div style="font-family:sans-serif;max-width:480px;margin:auto"><h2 style="color:#b8900a">宠物领养平台客服 · 反馈回复</h2><p>您好 <b>' + fb.user.nickname + '</b>，您提交的反馈已收到官方回复：</p><blockquote style="border-left:3px solid #fbbe30;padding:8px 16px;background:#fffbe6;margin:16px 0"><p style="color:#555">' + content.trim() + '</p></blockquote><p style="color:#999;font-size:12px">感谢您对宠物领养平台客服的支持！</p></div>',
            }).catch(() => {});
          }
        } catch {}
      }

      return reply.code(201).send(msg);
    }
  );

  // PATCH /api/feedback/:id/resolve — admin 标记已解决
  app.patch<{ Params: { id: string } }>(
    '/:id/resolve',
    { preHandler: requireAuth },
    async (req, reply) => {
      const userId = req.user.userId;
      const adminId = Number(process.env['ADMIN_USER_ID']);
      if (userId !== adminId) return reply.code(403).send({ error: '无权操作' });

      const fb = await (prisma as any).feedback.update({
        where: { id: Number(req.params.id) },
        data: { status: 'resolved' },
      });
      return reply.send(fb);
    }
  );

  // 兼容旧的 reply 接口（直接转发到 messages）
  app.patch<{ Params: { id: string }; Body: { reply: string } }>(
    '/:id/reply',
    { preHandler: requireAuth },
    async (req, reply) => {
      const userId = req.user.userId;
      const adminId = Number(process.env['ADMIN_USER_ID']);
      if (userId !== adminId) return reply.code(403).send({ error: '无权操作' });
      // 内部复用新接口逻辑
      req.body = { content: req.body.reply } as any;
      return app.inject({
        method: 'POST',
        url: `/api/feedback/${req.params.id}/messages`,
        headers: req.headers,
        payload: { content: req.body.reply },
      }).then(r => reply.code(r.statusCode).send(JSON.parse(r.body)));
    }
  );

  // GET /api/feedback/admin-online
  app.get('/admin-online', { preHandler: requireAuth }, async (_req, reply) => {
    const adminId = Number(process.env['ADMIN_USER_ID']);
    if (!adminId) return reply.send({ online: false, adminId: null });
    const { wsClients } = await import('./messages');
    return reply.send({ online: wsClients.has(adminId), adminId });
  });
}
