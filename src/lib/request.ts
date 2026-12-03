import axios, { type AxiosError, type InternalAxiosRequestConfig } from 'axios';

// ─── Token 有效期 ──────────────────────────────────────────────────────────────
// 测试期间设 30 秒，功能稳定后改为 86400000（1天）
export const TOKEN_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours

const TOKEN_KEY  = 'pet_token';
const EXPIRY_KEY = 'pet_token_expiry';

export function saveToken(token: string) {
  sessionStorage.setItem(TOKEN_KEY, token);
  sessionStorage.setItem(EXPIRY_KEY, String(Date.now() + TOKEN_TTL_MS));
}

export function getToken(): string | null {
  const token  = sessionStorage.getItem(TOKEN_KEY);
  const expiry = sessionStorage.getItem(EXPIRY_KEY);
  if (!token) return null;
  if (expiry && Date.now() > Number(expiry)) {
    clearToken();
    return null;
  }
  return token;
}

export function clearToken() {
  sessionStorage.removeItem(TOKEN_KEY);
  sessionStorage.removeItem(EXPIRY_KEY);
}

// ─── 自定义错误类 ───────────────────────────────────────────────────────────────
export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status?: number,
    public readonly raw?: unknown,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

// ─── Axios 实例 ─────────────────────────────────────────────────────────────────
const BASE = (import.meta.env.VITE_API_BASE_URL as string) ?? 'http://localhost:4000';

const instance = axios.create({
  baseURL: BASE,
  timeout: 15000,
  headers: { 'Content-Type': 'application/json' },
});

// ─── 请求拦截 ───────────────────────────────────────────────────────────────────
instance.interceptors.request.use(
  (config: InternalAxiosRequestConfig) => {
    const token = getToken();

    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    } else if (localStorage.getItem(TOKEN_KEY)) {
      // token 存在但已过期 → 主动登出
      handleExpired();
      return Promise.reject(new ApiError('登录已过期，请重新登录', 401));
    }

    if (import.meta.env.DEV) {
      console.log(
        `%c[API] ${config.method?.toUpperCase()} ${config.url}`,
        'color:#fbbe30;font-weight:bold',
        config.data ?? '',
      );
    }
    return config;
  },
  err => Promise.reject(err),
);

// ─── 响应拦截 ───────────────────────────────────────────────────────────────────
instance.interceptors.response.use(
  res => {
    if (import.meta.env.DEV) {
      console.log(
        `%c[API] ✓ ${res.config.url}`,
        'color:#22c55e;font-weight:bold',
        res.data,
      );
    }
    return res.data;
  },
  (err: AxiosError<{ error?: string; message?: string }>) => {
    const status = err.response?.status;
    const msg =
      err.response?.data?.error ??
      err.response?.data?.message ??
      (err.code === 'ECONNABORTED' ? '请求超时，请检查网络' : null) ??
      err.message ??
      '请求失败';

    if (import.meta.env.DEV) {
      console.error(
        `%c[API] ✗ ${err.config?.url} [${status ?? 'NET'}]`,
        'color:#ef4444;font-weight:bold',
        msg,
      );
    }

    // 401 → token 失效，强制登出
    if (status === 401) handleExpired();

    return Promise.reject(new ApiError(msg, status, err.response?.data));
  },
);

// ─── Token 过期处理（全局唯一，防抖避免多次跳转） ──────────────────────────────
let _expiredHandled = false;
function handleExpired() {
  if (_expiredHandled) return;
  _expiredHandled = true;

  clearToken();
  // 清除 zustand persist 缓存
  sessionStorage.removeItem('pet_auth');

  // 短暂延迟让当前渲染周期结束再跳转
  setTimeout(() => {
    _expiredHandled = false;
    if (!window.location.pathname.includes('/login')) {
      window.location.replace('/login');
    }
  }, 100);
}

export default instance;
