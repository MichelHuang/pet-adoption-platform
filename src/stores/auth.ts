import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { AuthUser } from '../lib/api';
import { saveToken, clearToken, getToken } from '../lib/request';

type AuthState = {
  token: string | null;
  user: AuthUser | null;
  isLoggedIn: boolean;
  justLoggedIn: boolean;
  loginRedirectTo: string;
  login: (token: string, user: AuthUser, redirectTo?: string) => void;
  updateUser: (user: AuthUser) => void;
  clearJustLoggedIn: () => void;
  logout: () => Promise<void>;
};

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      token: null,
      user: null,
      isLoggedIn: false,
      justLoggedIn: false,
      loginRedirectTo: '/home',

      login: (token, user, redirectTo = '/home') => {
        saveToken(token);
        set({ token, user, isLoggedIn: true, justLoggedIn: true, loginRedirectTo: redirectTo });
      },

      updateUser: (user) => set({ user }),

      clearJustLoggedIn: () => set({ justLoggedIn: false }),

      logout: async () => {
        // 通知后端让 token 进黑名单
        const token = get().token;
        if (token) {
          try {
            const { default: request } = await import('../lib/request');
            await request.post('/api/auth/logout');
          } catch { /* 即使接口失败也继续清本地 */ }
        }
        clearToken();
        set({ token: null, user: null, isLoggedIn: false });
      },
    }),
    {
      name: 'pet_auth',
      storage: {
        getItem: (k) => { const v = sessionStorage.getItem(k); return v ? JSON.parse(v) : null; },
        setItem: (k, v) => sessionStorage.setItem(k, JSON.stringify(v)),
        removeItem: (k) => sessionStorage.removeItem(k),
      },
      partialize: s => ({ token: s.token, user: s.user, isLoggedIn: s.isLoggedIn }),
      // 恢复时校验 token 是否仍有效
      onRehydrateStorage: () => state => {
        if (state && !getToken()) {
          state.token      = null;
          state.user       = null;
          state.isLoggedIn = false;
        }
      },
    },
  ),
);
