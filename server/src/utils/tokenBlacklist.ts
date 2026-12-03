// JWT 黑名单（内存，服务重启清空）
// 生产环境应换成 Redis SET + TTL

const blacklist = new Map<string, number>(); // token → expiresAt

export function blockToken(token: string, ttlMs = 24 * 60 * 60 * 1000) {
  blacklist.set(token, Date.now() + ttlMs);
}

export function isBlocked(token: string): boolean {
  const exp = blacklist.get(token);
  if (exp === undefined) return false;
  if (Date.now() > exp) { blacklist.delete(token); return false; }
  return true;
}

// 每小时清理过期条目
setInterval(() => {
  const now = Date.now();
  for (const [t, exp] of blacklist) {
    if (now > exp) blacklist.delete(t);
  }
}, 60 * 60 * 1000);
