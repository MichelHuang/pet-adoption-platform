import { useState, useRef, useEffect } from 'react';
import { ArrowLeft, CheckCircle, Loader2 } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { cn } from '../lib/utils';
import { api } from '../lib/api';
import { useAuthStore } from '../stores/auth';
import { useToast } from '../components/Toast';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function ChangeEmail() {
  const navigate   = useNavigate();
  const user       = useAuthStore(s => s.user);
  const updateUser = useAuthStore(s => s.updateUser);
  const { show: showToast, node: toastNode } = useToast();

  type Step = 'verify-current' | 'enter-new' | 'done';
  const [step,        setStep]       = useState<Step>('verify-current');
  const [curCode,     setCurCode]    = useState('');
  const [newEmail,    setNewEmail]   = useState('');
  const [newCode,     setNewCode]    = useState('');
  const [curCountdown,setCurCountdown] = useState(0);
  const [newCountdown,setNewCountdown] = useState(0);
  const [error,       setError]      = useState('');
  const [sending,     setSending]    = useState(false);
  const [loading,     setLoading]    = useState(false);
  const curTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const newTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => () => {
    if (curTimerRef.current) clearInterval(curTimerRef.current);
    if (newTimerRef.current) clearInterval(newTimerRef.current);
  }, []);

  const startCountdown = (setFn: (n: number) => void, ref: React.MutableRefObject<ReturnType<typeof setInterval> | null>) => {
    setFn(60);
    ref.current = setInterval(() => {
      setFn(prev => { if (prev <= 1) { clearInterval(ref.current!); return 0; } return prev - 1; });
    }, 1000);
  };

  const sendCurrentCode = async () => {
    if (curCountdown > 0) return;
    setSending(true); setError('');
    try {
      await api.auth.sendEmailCode(user!.email!);
      startCountdown(setCurCountdown, curTimerRef);
      showToast('验证码已发送，请注意查收', 'info');
    } catch (e) {
      setError((e as Error).message ?? '发送失败');
    } finally {
      setSending(false);
    }
  };

  const verifyCurrentStep = async () => {
    if (curCode.length !== 6) { setError('请输入6位验证码'); return; }
    setLoading(true); setError('');
    try {
      await api.users.changeEmailStep1(curCode);
      setStep('enter-new'); setCurCode('');
    } catch (e) {
      setError((e as Error).message ?? '验证失败');
    } finally {
      setLoading(false);
    }
  };

  const sendNewCode = async () => {
    if (newCountdown > 0) return;
    if (!EMAIL_RE.test(newEmail)) { setError('请输入正确的邮箱地址'); return; }
    setSending(true); setError('');
    try {
      await api.auth.sendEmailCode(newEmail);
      startCountdown(setNewCountdown, newTimerRef);
      showToast('验证码已发送，请注意查收', 'info');
    } catch (e) {
      setError((e as Error).message ?? '发送失败');
    } finally {
      setSending(false);
    }
  };

  const handleConfirm = async () => {
    if (!EMAIL_RE.test(newEmail)) { setError('请输入正确的邮箱地址'); return; }
    if (newCode.length !== 6) { setError('请输入6位验证码'); return; }
    setLoading(true); setError('');
    try {
      const updated = await api.users.changeEmailStep2(newEmail, newCode);
      updateUser(updated);
      setStep('done');
    } catch (e) {
      setError((e as Error).message ?? '换绑失败');
    } finally {
      setLoading(false);
    }
  };

  if (step === 'done') return (
    <div className="flex flex-col h-full bg-[#fdfcf9]">
      <header className="shrink-0 flex items-center px-4 py-3 bg-white border-b border-slate-100">
        <button onClick={() => navigate(-1)} className="flex size-8 items-center justify-center active:scale-95 -ml-2">
          <ArrowLeft className="w-5 h-5" />
        </button>
        <h2 className="text-lg font-bold text-slate-900 ml-1">换绑邮箱</h2>
      </header>
      <div className="flex-1 flex flex-col items-center justify-center gap-4 px-6">
        <div className="w-16 h-16 rounded-full bg-emerald-100 flex items-center justify-center">
          <CheckCircle className="w-8 h-8 text-emerald-500" />
        </div>
        <p className="text-lg font-bold text-slate-900">换绑成功</p>
        <p className="text-sm text-slate-400 text-center">
          新邮箱 {newEmail.replace(/^(.{2}).*(@.*)$/, '$1***$2')} 已绑定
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
        <h2 className="text-lg font-bold text-slate-900 ml-1">换绑邮箱</h2>
      </header>

      <main className="flex-1 overflow-y-auto px-6 py-8 space-y-6">
        {/* 步骤指示器 */}
        <div className="flex items-center gap-2">
          {(['verify-current', 'enter-new'] as Step[]).map((s, i) => (
            <div key={s} className="flex items-center gap-2">
              <div className={cn('size-6 rounded-full flex items-center justify-center text-xs font-bold transition-colors',
                step === s ? 'bg-[#fbbe30] text-slate-900' :
                (i === 0 && step === 'enter-new') ? 'bg-emerald-500 text-white' : 'bg-slate-200 text-slate-400')}>
                {i === 0 && step === 'enter-new' ? <CheckCircle className="w-3.5 h-3.5" /> : i + 1}
              </div>
              <span className={cn('text-xs font-medium', step === s ? 'text-slate-800' : 'text-slate-400')}>
                {i === 0 ? '验证当前邮箱' : '绑定新邮箱'}
              </span>
              {i === 0 && <div className="w-6 h-px bg-slate-200" />}
            </div>
          ))}
        </div>

        {/* Step 1: 验证当前邮箱 */}
        {step === 'verify-current' && (<>
          <p className="text-sm text-slate-500">
            验证码将发送至当前邮箱&nbsp;
            <span className="font-medium text-slate-700">
              {user?.email?.replace(/^(.{2}).*(@.*)$/, '$1***$2')}
            </span>
          </p>
          <div className="space-y-1.5">
            <label className="text-sm font-bold text-slate-700 ml-1">验证码</label>
            <div className="flex gap-2">
              <input value={curCode} inputMode="numeric" placeholder="输入6位验证码"
                onChange={e => { setCurCode(e.target.value.replace(/\D/g,'').slice(0,6)); setError(''); }}
                className="flex-1 px-4 py-3 rounded-2xl border border-slate-200 bg-white text-sm focus:outline-none focus:border-[#fbbe30] focus:ring-1 focus:ring-[#fbbe30]/30 transition-all" />
              <button onClick={sendCurrentCode} disabled={curCountdown > 0 || sending}
                className={cn('shrink-0 px-4 py-3 rounded-2xl text-sm font-medium transition-all',
                  curCountdown > 0 ? 'bg-slate-100 text-slate-400' : 'bg-[#fbbe30] text-slate-900 active:scale-95')}>
                {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : curCountdown > 0 ? `${curCountdown}s` : '获取验证码'}
              </button>
            </div>
            {error && <p className="text-xs text-rose-500 ml-1">{error}</p>}
          </div>
          <button onClick={verifyCurrentStep} disabled={loading}
            className="w-full h-12 bg-[#fbbe30] rounded-full font-bold text-slate-900 active:scale-[0.98] transition-all shadow-sm shadow-[#fbbe30]/30 disabled:opacity-60 flex items-center justify-center gap-2">
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : '下一步'}
          </button>
        </>)}

        {/* Step 2: 绑定新邮箱 */}
        {step === 'enter-new' && (<>
          <div className="space-y-1.5">
            <label className="text-sm font-bold text-slate-700 ml-1">新邮箱地址</label>
            <input type="email" placeholder="请输入新邮箱" value={newEmail}
              onChange={e => { setNewEmail(e.target.value); setError(''); }}
              className="w-full px-4 py-3 rounded-2xl border border-slate-200 bg-white text-sm focus:outline-none focus:border-[#fbbe30] focus:ring-1 focus:ring-[#fbbe30]/30 transition-all" />
          </div>
          <div className="space-y-1.5">
            <label className="text-sm font-bold text-slate-700 ml-1">新邮箱验证码</label>
            <div className="flex gap-2">
              <input value={newCode} inputMode="numeric" placeholder="输入6位验证码"
                onChange={e => { setNewCode(e.target.value.replace(/\D/g,'').slice(0,6)); setError(''); }}
                className="flex-1 px-4 py-3 rounded-2xl border border-slate-200 bg-white text-sm focus:outline-none focus:border-[#fbbe30] focus:ring-1 focus:ring-[#fbbe30]/30 transition-all" />
              <button onClick={sendNewCode} disabled={newCountdown > 0 || sending}
                className={cn('shrink-0 px-4 py-3 rounded-2xl text-sm font-medium transition-all',
                  newCountdown > 0 ? 'bg-slate-100 text-slate-400' : 'bg-[#fbbe30] text-slate-900 active:scale-95')}>
                {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : newCountdown > 0 ? `${newCountdown}s` : '获取验证码'}
              </button>
            </div>
            {error && <p className="text-xs text-rose-500 ml-1">{error}</p>}
          </div>
          <button onClick={handleConfirm} disabled={loading}
            className="w-full h-12 bg-[#fbbe30] rounded-full font-bold text-slate-900 active:scale-[0.98] transition-all shadow-sm shadow-[#fbbe30]/30 disabled:opacity-60 flex items-center justify-center gap-2">
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : '确认换绑'}
          </button>
        </>)}
      </main>
    </div>
  );
}
