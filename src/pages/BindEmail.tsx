import { useState, useRef, useEffect } from 'react';
import { ArrowLeft, CheckCircle, Loader2 } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { cn } from '../lib/utils';
import { api } from '../lib/api';
import { useAuthStore } from '../stores/auth';
import { useToast } from '../components/Toast';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function BindEmail() {
  const navigate   = useNavigate();
  const updateUser = useAuthStore(s => s.updateUser);
  const { show: showToast, node: toastNode } = useToast();

  const [email,     setEmail]     = useState('');
  const [code,      setCode]      = useState('');
  const [countdown, setCountdown] = useState(0);
  const [sending,   setSending]   = useState(false);
  const [loading,   setLoading]   = useState(false);
  const [error,     setError]     = useState('');
  const [done,      setDone]      = useState(false);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => () => { if (timerRef.current) clearInterval(timerRef.current); }, []);

  const startCountdown = () => {
    setCountdown(60);
    timerRef.current = setInterval(() => {
      setCountdown(prev => { if (prev <= 1) { clearInterval(timerRef.current!); return 0; } return prev - 1; });
    }, 1000);
  };

  const handleSendCode = async () => {
    if (!EMAIL_RE.test(email)) { setError('请输入正确的邮箱地址'); return; }
    setSending(true); setError('');
    try {
      await api.users.sendBindEmailCode(email);
      startCountdown();
      showToast('验证码已发送，请注意查收', 'info');
    } catch (e) {
      setError((e as Error).message ?? '发送失败');
    } finally {
      setSending(false);
    }
  };

  const handleBind = async () => {
    if (!EMAIL_RE.test(email)) { setError('请输入正确的邮箱地址'); return; }
    if (code.length !== 6) { setError('请输入6位验证码'); return; }
    setLoading(true); setError('');
    try {
      const updated = await api.users.bindEmail(email, code);
      updateUser(updated);
      setDone(true);
    } catch (e) {
      setError((e as Error).message ?? '绑定失败');
    } finally {
      setLoading(false);
    }
  };

  if (done) return (
    <div className="flex flex-col h-full bg-[#fdfcf9]">
      <header className="shrink-0 flex items-center px-4 py-3 bg-white border-b border-slate-100">
        <button onClick={() => navigate(-1)} className="flex size-8 items-center justify-center active:scale-95 -ml-2">
          <ArrowLeft className="w-5 h-5" />
        </button>
        <h2 className="text-lg font-bold text-slate-900 ml-1">绑定邮箱</h2>
      </header>
      <div className="flex-1 flex flex-col items-center justify-center gap-4 px-6">
        <div className="w-16 h-16 rounded-full bg-emerald-100 flex items-center justify-center">
          <CheckCircle className="w-8 h-8 text-emerald-500" />
        </div>
        <p className="text-lg font-bold text-slate-900">绑定成功</p>
        <p className="text-sm text-slate-400 text-center">
          邮箱 {email.replace(/^(.{2}).*(@.*)$/, '$1***$2')} 已绑定
        </p>
        <button onClick={() => navigate(-1)}
          className="mt-4 w-full h-12 bg-[#fbbe30] rounded-full font-bold text-slate-900 active:scale-[0.98] transition-all">
          完成
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex flex-col h-full bg-[#fdfcf9]">
      {toastNode}
      <header className="shrink-0 flex items-center px-4 py-3 bg-white border-b border-slate-100">
        <button onClick={() => navigate(-1)} className="flex size-8 items-center justify-center active:scale-95 -ml-2">
          <ArrowLeft className="w-5 h-5" />
        </button>
        <h2 className="text-lg font-bold text-slate-900 ml-1">绑定邮箱</h2>
      </header>

      <main className="flex-1 overflow-y-auto px-6 py-8 space-y-5">
        <p className="text-sm text-slate-500">绑定后可使用邮箱登录，并用于账号安全验证</p>

        <div className="space-y-1.5">
          <label className="text-sm font-bold text-slate-700 ml-1">邮箱地址</label>
          <input type="email" placeholder="请输入邮箱地址" value={email}
            onChange={e => { setEmail(e.target.value); setError(''); }}
            className="w-full px-4 py-3 rounded-2xl border border-slate-200 bg-white text-sm focus:outline-none focus:border-[#fbbe30] focus:ring-1 focus:ring-[#fbbe30]/30 transition-all" />
        </div>

        <div className="space-y-1.5">
          <label className="text-sm font-bold text-slate-700 ml-1">验证码</label>
          <div className="flex gap-2">
            <input type="text" inputMode="numeric" placeholder="6位验证码" value={code}
              onChange={e => { setCode(e.target.value.replace(/\D/g, '').slice(0, 6)); setError(''); }}
              className="flex-1 px-4 py-3 rounded-2xl border border-slate-200 bg-white text-sm tracking-widest focus:outline-none focus:border-[#fbbe30] focus:ring-1 focus:ring-[#fbbe30]/30 transition-all" />
            <button onClick={handleSendCode} disabled={countdown > 0 || sending}
              className={cn('shrink-0 px-4 py-3 rounded-2xl text-sm font-medium transition-all',
                countdown > 0 ? 'bg-slate-100 text-slate-400' : 'bg-[#fbbe30] text-slate-900 active:scale-95')}>
              {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : countdown > 0 ? `${countdown}s` : '获取验证码'}
            </button>
          </div>
          {error && <p className="text-xs text-rose-500 ml-1">{error}</p>}
        </div>

        <button onClick={handleBind} disabled={loading}
          className="w-full h-12 bg-[#fbbe30] rounded-full font-bold text-slate-900 active:scale-[0.98] transition-all shadow-sm shadow-[#fbbe30]/30 disabled:opacity-60 flex items-center justify-center gap-2">
          {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : '确认绑定'}
        </button>
      </main>
    </div>
  );
}
