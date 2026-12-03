import { FastifyRequest, FastifyReply } from 'fastify';
import { isBlocked } from '../utils/tokenBlacklist';

export async function requireAuth(req: FastifyRequest, reply: FastifyReply) {
  try {
    await req.jwtVerify();
    const raw = req.headers.authorization?.split(' ')[1];
    if (raw && isBlocked(raw)) throw new Error('token revoked');
  } catch {
    reply.code(401).send({ error: '未登录或登录已过期' });
  }
}

// 可选认证：有 token 就解析，没有也不拦截
export async function optionalAuth(req: FastifyRequest, _reply: FastifyReply) {
  const raw = req.headers.authorization?.split(' ')[1];
  if (!raw) return;
  try {
    await req.jwtVerify();
    if (isBlocked(raw)) (req as any).user = undefined;
  } catch {
    (req as any).user = undefined;
  }
}
