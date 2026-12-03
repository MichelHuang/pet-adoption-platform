// 内存验证码存储，key=email，value={code, expiresAt}
// 生产环境应换成 Redis，开发阶段够用

type Entry = { code: string; expiresAt: number };
const store = new Map<string, Entry>();

export function setCode(key: string, code: string, ttlMs = 10 * 60 * 1000) {
  store.set(key, { code, expiresAt: Date.now() + ttlMs });
}

export function verifyCode(key: string, code: string): boolean {
  const entry = store.get(key);
  if (!entry) return false;
  if (Date.now() > entry.expiresAt) { store.delete(key); return false; }
  if (entry.code !== code) return false;
  store.delete(key); // 用完即删
  return true;
}
