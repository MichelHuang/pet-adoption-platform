import { FastifyInstance } from 'fastify';
import bcrypt from 'bcryptjs';
import prisma from '../utils/prisma';
import { sendVerifyCode } from '../utils/mailer';
import { setCode, verifyCode } from '../utils/codeStore';
import { blockToken, isBlocked } from '../utils/tokenBlacklist';
import '../types';

const userSelect = {
  id: true, username: true, nickname: true,
  avatar: true, phone: true, email: true, isVip: true,
} as const;

export async function authRoutes(app: FastifyInstance) {

  // ── POST /api/auth/send-email-code ──────────────────────────────
  app.post<{ Body: { email: string } }>('/send-email-code', {
    schema: {
      body: {
        type: 'object', required: ['email'],
        properties: { email: { type: 'string', format: 'email' } },
      },
    },
  }, async (req, reply) => {
    const { email } = req.body;
    const code = String(Math.floor(100000 + Math.random() * 900000));
    setCode(email, code);
    try {
      await sendVerifyCode(email, code);
      return reply.send({ ok: true });
    } catch (e) {
      console.error('邮件发送失败', e);
      return reply.code(500).send({ error: '邮件发送失败，请检查邮箱地址' });
    }
  });

  // ── POST /api/auth/register-phone ──────────────────────────────
  // 手机号注册（验证码前端模拟），可附带邮箱（需邮箱验证码校验）
  app.post<{
    Body: {
      phone: string; password: string; nickname?: string;
      email?: string; emailCode?: string;
    };
  }>('/register-phone', {
    schema: {
      body: {
        type: 'object', required: ['phone', 'password'],
        properties: {
          phone:     { type: 'string', pattern: '^1[3-9]\\d{9}$' },
          password:  { type: 'string', minLength: 6 },
          nickname:  { type: 'string', maxLength: 50 },
          email:     { type: 'string', format: 'email' },
          emailCode: { type: 'string' },
        },
      },
    },
  }, async (req, reply) => {
    const { phone, password, nickname, email, emailCode } = req.body;

    if (await prisma.user.findFirst({ where: { phone } }))
      return reply.code(400).send({ error: '该手机号已注册' });

    if (email) {
      if (!emailCode) return reply.code(400).send({ error: '请填写邮箱验证码' });
      if (!verifyCode(email, emailCode)) return reply.code(400).send({ error: '邮箱验证码错误或已过期' });
      if (await prisma.user.findFirst({ where: { email } }))
        return reply.code(400).send({ error: '该邮箱已注册' });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const user = await prisma.user.create({
      data: { phone, email: email || undefined, passwordHash, nickname: nickname || `用户${phone.slice(-4)}` },
      select: userSelect,
    });

    const token = app.jwt.sign({ userId: user.id, phone: user.phone ?? '' }, { expiresIn: '30d' });
    return reply.code(201).send({ token, user });
  });

  // ── POST /api/auth/register-email ──────────────────────────────
  // 纯邮箱注册
  app.post<{
    Body: { email: string; emailCode: string; password: string; nickname?: string };
  }>('/register-email', {
    schema: {
      body: {
        type: 'object', required: ['email', 'emailCode', 'password'],
        properties: {
          email:     { type: 'string', format: 'email' },
          emailCode: { type: 'string', minLength: 6, maxLength: 6 },
          password:  { type: 'string', minLength: 6 },
          nickname:  { type: 'string', maxLength: 50 },
        },
      },
    },
  }, async (req, reply) => {
    const { email, emailCode, password, nickname } = req.body;

    if (!verifyCode(email, emailCode))
      return reply.code(400).send({ error: '邮箱验证码错误或已过期' });

    if (await prisma.user.findFirst({ where: { email } }))
      return reply.code(400).send({ error: '该邮箱已注册' });

    const passwordHash = await bcrypt.hash(password, 10);
    const user = await prisma.user.create({
      data: { email, passwordHash, nickname: nickname || `用户${email.split('@')[0]}` },
      select: userSelect,
    });

    const token = app.jwt.sign({ userId: user.id, phone: '' }, { expiresIn: '30d' });
    return reply.code(201).send({ token, user });
  });

  // ── POST /api/auth/login ──────────────────────────────────────
  // 支持 手机号 / 邮箱 登录
  app.post<{ Body: { account: string; password: string } }>('/login', {
    schema: {
      body: {
        type: 'object', required: ['account', 'password'],
        properties: {
          account:  { type: 'string' },
          password: { type: 'string' },
        },
      },
    },
  }, async (req, reply) => {
    const { account, password } = req.body;

    const isPhone = /^1[3-9]\d{9}$/.test(account);
    const isEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(account);

    const user = await prisma.user.findFirst({
      where: isPhone
        ? { phone: account }
        : isEmail
          ? { email: account }
          : { username: account },
      select: { ...userSelect, passwordHash: true },
    });

    if (!user || !user.passwordHash)
      return reply.code(401).send({ error: '账号或密码错误' });

    if (!await bcrypt.compare(password, user.passwordHash))
      return reply.code(401).send({ error: '账号或密码错误' });

    const token = app.jwt.sign(
      { userId: user.id, phone: user.phone ?? '' },
      { expiresIn: '30d' }
    );
    const { passwordHash: _, ...safeUser } = user;
    return reply.send({ token, user: safeUser });
  });

  // ── POST /api/auth/reset-password ────────────────────────────
  app.post<{ Body: { phone?: string; email?: string; newPassword: string } }>('/reset-password', {
    schema: {
      body: {
        type: 'object', required: ['newPassword'],
        properties: {
          phone:       { type: 'string' },
          email:       { type: 'string' },
          newPassword: { type: 'string', minLength: 6 },
        },
      },
    },
  }, async (req, reply) => {
    const { phone, email, newPassword } = req.body;
    const user = await prisma.user.findFirst({
      where: phone ? { phone } : { email },
    });
    if (!user) return reply.code(404).send({ error: '该账号未注册' });

    const passwordHash = await bcrypt.hash(newPassword, 10);
    await prisma.user.update({ where: { id: user.id }, data: { passwordHash } });
    return reply.send({ ok: true });
  });

  // ── POST /api/auth/logout ────────────────────────────────────
  app.post('/logout', {
    preHandler: async (req, reply) => {
      try { await req.jwtVerify(); } catch { return reply.code(401).send({ error: '未登录' }); }
    },
  }, async (req, reply) => {
    const raw = req.headers.authorization?.split(' ')[1];
    if (raw) blockToken(raw);
    return reply.send({ ok: true });
  });

  // ── GET /api/auth/me ─────────────────────────────────────────
  app.get('/me', {
    preHandler: async (req, reply) => {
      try {
        await req.jwtVerify();
        const raw = req.headers.authorization?.split(' ')[1];
        if (raw && isBlocked(raw)) throw new Error('token revoked');
      } catch { reply.code(401).send({ error: '未登录或登录已过期' }); }
    },
  }, async (req, reply) => {
    const user = await prisma.user.findUnique({
      where: { id: req.user.userId },
      select: { ...userSelect, gender: true, bio: true, locationName: true, createdAt: true },
    });
    if (!user) return reply.code(404).send({ error: '用户不存在' });
    return reply.send(user);
  });
}
