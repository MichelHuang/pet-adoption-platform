import { useState, useEffect, useRef } from 'react';
import { ArrowLeft, CheckCircle, Loader2 } from 'lucide-react';
import { useNavigate, useLocation } from 'react-router-dom';
import { cn } from '../lib/utils';
import { api } from '../lib/api';
import { useAuthStore } from '../stores/auth';
import { useToast } from '../components/Toast';

const PHONE_RE = /^1[3-9]\d{9}$/;

/* ── SMS Hook（前端模拟，2s 延迟后随机生成 6 位） ── */
function useSmsCode(onSent?: () => void) {
  const [smsCode,    setSmsCode]    = useState('');
  const [smsLoading, setSmsLoading] = useState(false);
  const [countdown,  setCountdown]  = useState(0);
  const realCodeRef  = useRef('');
  const countdownRef = useRef<ReturnType<typeof setInterval> | null>(null);
  useEffect(() => () => { if (countdownRef.current) clearInterval(countdownRef.current); }, []);

  const startCountdown = () => {
    setCountdown(60);
    countdownRef.current = setInterval(() => {
      setCountdown(prev => { if (prev <= 1) { clearInterval(countdownRef.current!); return 0; } return prev - 1; });
    }, 1000);
  };

  const getCode = async (phone: string, onError: (m: string) => void) => {
    if (!PHONE_RE.test(phone)) { onError('请输入正确的手机号'); return; }
    setSmsLoading(true);
    await new Promise(r => setTimeout(r, 2000));
    const code = String(Math.floor(100000 + Math.random() * 900000));
    realCodeRef.current = code;
    setSmsCode(code);
    setSmsLoading(false);
    startCountdown();
    onSent?.();
  };

  const validate = (onError: (m: string) => void) => {
    if (!smsCode || !realCodeRef.current) { onError('请先获取验证码'); return false; }
    if (smsCode !== realCodeRef.current)  { onError('验证码错误，请重新获取'); return false; }
    return true;
  };

  return { smsCode, setSmsCode, smsLoading, countdown, getCode, validate };
}

export default function ChangePhone() {
  const navigate   = useNavigate();
  const location   = useLocation();
  const updateUser = useAuthStore(s => s.updateUser);
  const storeUser  = useAuthStore(s => s.user);

  const isBind   = (location.state as { mode?: string })?.mode === 'bind';
  const hasEmail = !!storeUser?.email;
  type Step = 'verify-current' | 'enter-new' | 'done';
  type VerifyMode = 'sms' | 'email';

  const [step,        setStep]       = useState<Step>(isBind ? 'enter-new' : 'verify-current');
  const [verifyMode,  setVerifyMode] = useState<VerifyMode>('sms');
  const [codeError,   setCodeError]  = useState('');
  const [phoneError,  setPhoneError] = useState('');
  const [newPhone,    setNewPhone]   = useState('');
  const [loading,     setLoading]    = useState(false);
  const { show: showToast, node: toastNode } = useToast();

  // 邮箱验证（备用，验证当前身份）
  const [emailCode,    setEmailCode]    = useState('');
  const [emailCountdown, setEmailCountdown] = useState(0);
  const [emailSending,   setEmailSending]   = useState(false);
  const emailTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  useEffect(() => () => { if (emailTimerRef.current) clearInterval(emailTimerRef.current); }, []);

  const startEmailCountdown = () => {
    setEmailCountdown(60);
    emailTimerRef.current = setInterval(() => {
      setEmailCountdown(prev => { if (prev <= 1) { clearInterval(emailTimerRef.current!); return 0; } return prev - 1; });
    }, 1000);
  };

  const sendEmailCode = async () => {
    if (emailCountdown > 0) return;
    setEmailSending(true); setCodeError('');
    try {
      await api.auth.sendEmailCode(storeUser!.email!);
      startEmailCountdown();
      showToast('验证码已发送，请注意查收', 'info');
    } catch (e) {
      setCodeError((e as Error).message ?? '发送失败');
    } finally {
      setEmailSending(false);
    }
  };

  const curSms = useSmsCode(() => showToast('验证码已发送，请注意查收', 'info'));
  const newSms = useSmsCode(() => showToast('验证码已发送，请注意查收', 'info'));

  const title = isBind ? '绑定手机号' : '换绑手机号';

  /* 验证当前身份（仅换绑模式） */
  const verifyCurrentStep = async () => {
    if (verifyMode === 'sms') {
      if (!curSms.validate(setCodeError)) return;
      setStep('enter-new');
      setCodeError('');
    } else {
      if (emailCode.length !== 6) { setCodeError('请输入6位验证码'); return; }
      setLoading(true);
      try {
        await api.users.verifyEmailIdentity(emailCode);
        setStep('enter-new');
        setCodeError('');
      } catch (e) {
        setCodeError((e as Error).message ?? '验证失败');
      } finally {
        setLoading(false);
      }
    }
  };

  /* 提交绑定/换绑 */
  const handleConfirm = async () => {
    if (!PHONE_RE.test(newPhone)) { setPhoneError('请输入正确的手机号'); return; }
    if (!newSms.validate(setCodeError)) return;
    setLoading(true);
    try {
      const updated = await (isBind ? api.users.bindPhone(newPhone) : api.users.rebindPhone(newPhone));
      updateUser(updated);
      setStep('done');
    } catch (e) {
      setPhoneError((e as Error).message ?? '绑定失败');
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
        <h2 className="text-lg font-bold text-slate-900 ml-1">{title}</h2>
      </header>
      <div className="flex-1 flex flex-col items-center justify-center gap-4 px-6">
        <div className="w-16 h-16 rounded-full bg-emerald-100 flex items-center justify-center">
          <CheckCircle className="w-8 h-8 text-emerald-500" />
        </div>
        <p className="text-lg font-bold text-slate-900">{isBind ? '绑定成功' : '换绑成功'}</p>
        <p className="text-sm text-slate-400 text-center">
          手机号 {newPhone.replace(/(\d{3})\d{4}(\d{4})/, '$1 **** $2')} 已绑定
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
        <h2 className="text-lg font-bold text-slate-900 ml-1">{title}</h2>
      </header>

      <main className="flex-1 overflow-y-auto px-6 py-8 space-y-6">
        {/* 步骤指示器（仅换绑） */}
        {!isBind && (
          <div className="flex items-center gap-2">
            {(['verify-current', 'enter-new'] as Step[]).map((s, i) => (
              <div key={s} className="flex items-center gap-2">
                <div className={cn('size-6 rounded-full flex items-center justify-center text-xs font-bold transition-colors',
                  step === s ? 'bg-[#fbbe30] text-slate-900' :
                  (i === 0 && step === 'enter-new') ? 'bg-emerald-500 text-white' : 'bg-slate-200 text-slate-400')}>
                  {i === 0 && step === 'enter-new' ? <CheckCircle className="w-3.5 h-3.5" /> : i + 1}
                </div>
                <span className={cn('text-xs font-medium', step === s ? 'text-slate-800' : 'text-slate-400')}>
                  {i === 0 ? '验证当前手机号' : '绑定新手机号'}
                </span>
                {i === 0 && <div className="w-6 h-px bg-slate-200" />}
              </div>
            ))}
          </div>
        )}

        {/* Step 1: 验证当前身份（换绑） */}
        {step === 'verify-current' && (
          <>
            {verifyMode === 'sms' ? (
              <>
                <p className="text-sm text-slate-500">
                  验证码将发送至当前手机号&nbsp;
                  <span className="font-medium text-slate-700">
                    {storeUser?.phone?.replace(/(\d{3})\d{4}(\d{4})/, '$1 **** $2')}
                  </span>
                </p>
                <div className="space-y-1.5">
                  <label className="text-sm font-bold text-slate-700 ml-1">验证码</label>
                  <div className="flex gap-2">
                    <input value={curSms.smsCode} inputMode="numeric" placeholder="输入6位验证码"
                      onChange={e => { curSms.setSmsCode(e.target.value.replace(/\D/g,'').slice(0,6)); setCodeError(''); }}
                      className={cn('flex-1 px-4 py-3 rounded-2xl border bg-white text-sm tracking-widest focus:outline-none focus:ring-1 transition-all',
                        codeError ? 'border-rose-400 focus:ring-rose-200' : 'border-slate-200 focus:border-[#fbbe30] focus:ring-[#fbbe30]/30')} />
                    <button
                      onClick={() => curSms.getCode(storeUser?.phone ?? '', setCodeError)}
                      disabled={curSms.countdown > 0 || curSms.smsLoading}
                      className={cn('shrink-0 px-4 py-3 rounded-2xl text-sm font-medium transition-all',
                        curSms.countdown > 0 ? 'bg-slate-100 text-slate-400' : 'bg-[#fbbe30] text-slate-900 active:scale-95')}>
                      {curSms.smsLoading
                        ? <span className="flex items-center gap-1"><span className="w-3.5 h-3.5 border-2 border-slate-400 border-t-slate-900 rounded-full animate-spin" /></span>
                        : curSms.countdown > 0 ? `${curSms.countdown}s` : '获取验证码'}
                    </button>
                  </div>
                  {codeError && <p className="text-xs text-rose-500 ml-1">{codeError}</p>}
                  {hasEmail && (
                    <button
                      onClick={() => { setVerifyMode('email'); setCodeError(''); curSms.setSmsCode(''); }}
                      className="text-xs text-slate-400 ml-1 mt-0.5 underline underline-offset-2 active:text-slate-600">
                      手机号不用了？改用邮箱验证
                    </button>
                  )}
                </div>
              </>
            ) : (
              <>
                <p className="text-sm text-slate-500">
                  验证码将发送至当前邮箱&nbsp;
                  <span className="font-medium text-slate-700">
                    {storeUser?.email?.replace(/^(.{2}).*(@.*)$/, '$1***$2')}
                  </span>
                </p>
                <div className="space-y-1.5">
                  <label className="text-sm font-bold text-slate-700 ml-1">邮箱验证码</label>
                  <div className="flex gap-2">
                    <input value={emailCode} inputMode="numeric" placeholder="输入6位验证码"
                      onChange={e => { setEmailCode(e.target.value.replace(/\D/g,'').slice(0,6)); setCodeError(''); }}
                      className={cn('flex-1 px-4 py-3 rounded-2xl border bg-white text-sm tracking-widest focus:outline-none focus:ring-1 transition-all',
                        codeError ? 'border-rose-400 focus:ring-rose-200' : 'border-slate-200 focus:border-[#fbbe30] focus:ring-[#fbbe30]/30')} />
                    <button onClick={sendEmailCode} disabled={emailCountdown > 0 || emailSending}
                      className={cn('shrink-0 px-4 py-3 rounded-2xl text-sm font-medium transition-all',
                        emailCountdown > 0 ? 'bg-slate-100 text-slate-400' : 'bg-[#fbbe30] text-slate-900 active:scale-95')}>
                      {emailSending
                        ? <Loader2 className="w-4 h-4 animate-spin" />
                        : emailCountdown > 0 ? `${emailCountdown}s` : '获取验证码'}
                    </button>
                  </div>
                  {codeError && <p className="text-xs text-rose-500 ml-1">{codeError}</p>}
                  <button
                    onClick={() => { setVerifyMode('sms'); setEmailCode(''); setCodeError(''); }}
                    className="text-xs text-slate-400 ml-1 mt-0.5 underline underline-offset-2 active:text-slate-600">
                    改用手机验证码
                  </button>
                </div>
              </>
            )}
            <button onClick={verifyCurrentStep} disabled={loading}
              className="w-full h-12 bg-[#fbbe30] rounded-full font-bold text-slate-900 active:scale-[0.98] transition-all shadow-sm shadow-[#fbbe30]/30 disabled:opacity-60 flex items-center justify-center">
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : '下一步'}
            </button>
          </>
        )}

        {/* Step 2: 填写新手机号 */}
        {step === 'enter-new' && (
          <>
            <div className="space-y-1.5">
              <label className="text-sm font-bold text-slate-700 ml-1">
                {isBind ? '手机号' : '新手机号'}
              </label>
              <input value={newPhone} inputMode="numeric" placeholder="请输入手机号"
                onChange={e => { setNewPhone(e.target.value.replace(/\D/g,'').slice(0,11)); setPhoneError(''); setCodeError(''); }}
                className={cn('w-full px-4 py-3 rounded-2xl border bg-white text-sm focus:outline-none focus:ring-1 transition-all',
                  phoneError ? 'border-rose-400 focus:ring-rose-200' : 'border-slate-200 focus:border-[#fbbe30] focus:ring-[#fbbe30]/30')} />
              {phoneError && <p className="text-xs text-rose-500 ml-1">{phoneError}</p>}
            </div>
            <div className="space-y-1.5">
              <label className="text-sm font-bold text-slate-700 ml-1">验证码</label>
              <div className="flex gap-2">
                <input value={newSms.smsCode} inputMode="numeric" placeholder="输入6位验证码"
                  onChange={e => { newSms.setSmsCode(e.target.value.replace(/\D/g,'').slice(0,6)); setCodeError(''); }}
                  className={cn('flex-1 px-4 py-3 rounded-2xl border bg-white text-sm tracking-widest focus:outline-none focus:ring-1 transition-all',
                    codeError ? 'border-rose-400 focus:ring-rose-200' : 'border-slate-200 focus:border-[#fbbe30] focus:ring-[#fbbe30]/30')} />
                <button
                  onClick={() => newSms.getCode(newPhone, setPhoneError)}
                  disabled={newSms.countdown > 0 || newSms.smsLoading}
                  className={cn('shrink-0 px-4 py-3 rounded-2xl text-sm font-medium transition-all',
                    newSms.countdown > 0 ? 'bg-slate-100 text-slate-400' : 'bg-[#fbbe30] text-slate-900 active:scale-95')}>
                  {newSms.smsLoading
                    ? <span className="flex items-center gap-1"><span className="w-3.5 h-3.5 border-2 border-slate-400 border-t-slate-900 rounded-full animate-spin" /></span>
                    : newSms.countdown > 0 ? `${newSms.countdown}s` : '获取验证码'}
                </button>
              </div>
              {codeError && <p className="text-xs text-rose-500 ml-1">{codeError}</p>}
            </div>
            <button onClick={handleConfirm} disabled={loading}
              className="w-full h-12 bg-[#fbbe30] rounded-full font-bold text-slate-900 active:scale-[0.98] transition-all shadow-sm shadow-[#fbbe30]/30 disabled:opacity-60 flex items-center justify-center">
              {loading
                ? <span className="w-4 h-4 border-2 border-slate-400 border-t-slate-900 rounded-full animate-spin" />
                : isBind ? '确认绑定' : '确认换绑'}
            </button>
          </>
        )}
      </main>
    </div>
  );
}
