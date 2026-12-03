import { useEffect } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuthStore } from '../stores/auth';
import { getToken } from '../lib/request';

function useAuthCheck() {
  const isLoggedIn = useAuthStore(s => s.isLoggedIn);
  const logout     = useAuthStore(s => s.logout);

  // token 实际已过期但 store 还是 isLoggedIn → 同步清掉
  useEffect(() => {
    if (isLoggedIn && !getToken()) {
      logout();
    }
  }, [isLoggedIn, logout]);

  // 双重校验：store 状态 + 本地 token 实际有效
  return isLoggedIn && !!getToken();
}

export function RequireAuth({ children }: { children: React.ReactNode }) {
  const authed   = useAuthCheck();
  const location = useLocation();

  if (!authed) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }
  return <>{children}</>;
}

export function RedirectIfLoggedIn({ children }: { children: React.ReactNode }) {
  const { isLoggedIn, justLoggedIn } = useAuthStore();
  // 如果是刚登录成功的用户（justLoggedIn=true），先让页面自行处理跳转逻辑，不要拦截
  if (isLoggedIn && !justLoggedIn) return <Navigate to="/home" replace />;
  return <>{children}</>;
}
