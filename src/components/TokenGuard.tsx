import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ShieldOff, CheckCircle } from 'lucide-react';
import { useAuthStore } from '../stores/auth';
import { clearToken } from '../lib/request';

const EXPIRY_KEY = 'pet_token_expiry';

export function TokenGuard() {
  const isLoggedIn        = useAuthStore(s => s.isLoggedIn);
  const justLoggedIn      = useAuthStore(s => s.justLoggedIn);
  const user              = useAuthStore(s => s.user);
  const logout            = useAuthStore(s => s.logout);
  const clearJustLoggedIn = useAuthStore(s => s.clearJustLoggedIn);
  const navigate         = useNavigate();
  const timerRef         = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [expired, setExpired]     = useState(false);
  const [showWelcome, setShowWelcome] = useState(false);

  /* ── 登录成功弹窗（overlay 盖在首页上，2s 后自动消失） ── */
  const shownRef = useRef(false);
  useEffect(() => {
    if (!justLoggedIn || shownRef.current) return;
    shownRef.current = true;
    setShowWelcome(true);
    const t = setTimeout(() => {
      clearJustLoggedIn();
      setShowWelcome(false);
      shownRef.current = false;
    }, 2000);
    return () => clearTimeout(t);
  }, [justLoggedIn]);

  /* ── Token 过期强制退出 ── */
  useEffect(() => {
    if (timerRef.current) clearTimeout(timerRef.current);
    if (!isLoggedIn) return;

    const expiry    = Number(sessionStorage.getItem(EXPIRY_KEY) ?? 0);
    const remaining = expiry - Date.now();

    if (remaining <= 0) { showAndRedirect(); return; }

    timerRef.current = setTimeout(showAndRedirect, remaining);
    return () => { if (timerRef.current) clearTimeout(timerRef.current); };

    function showAndRedirect() {
      clearToken();
      logout();
      setExpired(true);
      setTimeout(() => {
        setExpired(false);
        navigate('/login', { replace: true });
      }, 2000);
    }
  }, [isLoggedIn]);

  if (showWelcome) return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center pointer-events-none">
      <div className="flex items-center gap-2 bg-slate-900/90 text-white text-sm font-medium px-5 py-3 rounded-2xl shadow-xl">
        <CheckCircle className="w-4 h-4 text-green-400 shrink-0" />
        登录成功，欢迎回来 {user?.nickname}
      </div>
    </div>
  );

  if (expired) return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/40 backdrop-blur-sm">
      <div className="flex flex-col items-center gap-3 bg-white rounded-2xl shadow-2xl px-8 py-7 mx-6 text-center">
        <div className="w-12 h-12 rounded-full bg-orange-50 flex items-center justify-center">
          <ShieldOff className="w-6 h-6 text-orange-400" />
        </div>
        <div>
          <p className="text-base font-semibold text-slate-800">登录已过期</p>
          <p className="mt-1 text-sm text-slate-500">为了你的账号安全，请重新登录</p>
        </div>
      </div>
    </div>
  );

  return null;
}
