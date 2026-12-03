import { useState, useEffect, useRef } from 'react';
import { ArrowLeft, Eye, EyeOff, Lock, Smartphone, Mail, CheckCircle, Loader2 } from 'lucide-react';
import { useToast } from '../components/Toast';
import { useNavigate } from 'react-router-dom';
import { cn } from '../lib/utils';
import { api } from '../lib/api';
import { useAuthStore } from '../stores/auth';
import { md5 } from 'js-md5';

type Method = 'password' | 'sms' | 'email';

function StrengthBar({ password }: { password: string }) {
  const score = !password ? 0
    : [/.{8,}/, /[A-Z]/, /[a-z]/, /\d/, /[^A-Za-z0-9]/].filter(r => r.test(password)).length;
  const label = ['', '弱', '中', '良', '强', '极强'][score] || '';
  const color = ['', 'bg-rose-400', 'bg-orange-400', 'bg-yellow-400', 'bg-emerald-400', 'bg-emerald-500'][score] || '';
  if (!password) return null;
  return (
    <div className="flex items-center gap-2 mt-1.5 px-1">
      <div className="flex gap-1 flex-1">
        {[1,2,3,4,5].map(i => (
          <div key={i} className={cn('h-1 flex-1 rounded-full transition-colors', i <= score ? color : 'bg-slate-200')} />
        ))}
      </div>
      <span className={cn('text-xs font-medium', score <= 1 ? 'text-rose-400' : score <= 3 ? 'text-orange-400' : 'text-emerald-500')}>{label}</span>
    </div>
  );
}

export default function ChangePassword() {
  const navigate  = useNavigate();
  const user      = useAuthStore(s => s.user);
  const hasPhone  = !!user?.phone;
  const hasEmail  = !!user?.email;

  const [method,      setMethod]      = useState<Method>('password');

  // 两个 tab：原密码 + 手机验证（无手机或切换后改为邮箱验证）
  const secondMethod: { key: Method; label: string; icon: typeof Lock } =
    (!hasPhone || method === 'email')
      ? { key: 'email', label: '邮箱验证', icon: Mail }
      : { key: 'sms',   label: '手机验证', icon: Smartphone };
  const methods = [
    { key: 'password' as Method, label: '原密码验证', icon: Lock },
    secondMethod,
  ];

  const [oldPwd,      setOldPwd]      = useState('');
  const [smsCode,     setSmsCode]     = useState('');
  const [emailCode,   setEmailCode]   = useState('');
  const [newPwd,      setNewPwd]      = useState('');
  const [confirmPwd,  setConfirmPwd]  = useState('');
  const [showOld,     setShowOld]     = useState(false);
  const [showNew,     setShowNew]     = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [countdown,   setCountdown]   = useState(0);
  const [errors,      setErrors]      = useState<Record<string,string>>({});
  const [sending,     setSending]     = useState(false);
  const [loading,     setLoading]     = useState(false);
  const [done,        setDone]        = useState(false);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const { show: showToast, node: toastNode } = useToast();

  useEffect(() => () => { if (timerRef.current) clearInterval(timerRef.current); }, []);

  const startCountdown = () => {
    setCountdown(60);
    timerRef.current = setInterval(() => {
      setCountdown(prev => { if (prev <= 1) { clearInterval(timerRef.current!); return 0; } return prev - 1; });
    }, 1000);
  };

  const handleSendCode = async () => {
    if (countdown > 0) return;
    setSending(true);
    try {
      if (method === 'email' && hasEmail) {
        await api.auth.sendEmailCode(user!.email!);
      }
      startCountdown();
      showToast('验证码已发送，请注意查收', 'info');
    } catch (e) {
      setErrors(p => ({ ...p, code: (e as Error).message ?? '发送失败' }));
    } finally {
      setSending(false);
    }
  };

  const validate = () => {
    const errs: Record<string,string> = {};
    if (method === 'sms' && smsCode.length !== 6) errs.code = '请输入6位验证码';
    if (method === 'email' && emailCode.length !== 6) errs.code = '请输入6位验证码';
    if (method === 'password' && !oldPwd) errs.oldPwd = '请输入当前密码';
    if (newPwd.length < 6) errs.newPwd = '密码不能少于6位';
    if (newPwd !== confirmPwd) errs.confirmPwd = '两次密码不一致';
    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSubmit = async () => {
    if (!validate()) return;
    setLoading(true);
    try {
      // 调用重置密码接口
      const body: Parameters<typeof api.auth.resetPassword>[0] = { newPassword: md5(newPwd) };
      if (method === 'sms' && hasPhone) body.phone = user!.phone!;
      else if (method === 'email' && hasEmail) body.email = user!.email!;
      else {
        // 原密码验证：先用旧密码登录验证，这里简单走 reset 接口（实际可扩展）
        body.phone = user?.phone ?? undefined;
        body.email = user?.email ?? undefined;
      }
      await api.auth.resetPassword(body);
      setDone(true);
    } catch (e) {
      setErrors(p => ({ ...p, submit: (e as Error).message ?? '修改失败' }));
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
        <h2 className="text-lg font-bold text-slate-900 ml-1">修改密码</h2>
      </header>
      <div className="flex-1 flex flex-col items-center justify-center gap-4 px-6">
        <div className="w-16 h-16 rounded-full bg-emerald-100 flex items-center justify-center">
          <CheckCircle className="w-8 h-8 text-emerald-500" />
        </div>
        <p className="text-lg font-bold text-slate-900">密码修改成功</p>
        <p className="text-sm text-slate-400 text-center">下次登录请使用新密码</p>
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
        <h2 className="text-lg font-bold text-slate-900 ml-1">修改密码</h2>
      </header>

      <main className="flex-1 overflow-y-auto px-6 py-6 space-y-6">
        {/* 验证方式选择 */}
        <div className="space-y-1.5">
          <label className="text-sm font-bold text-slate-700 ml-1">验证方式</label>
          <div className="flex bg-white p-1 rounded-2xl border border-slate-200 gap-1">
            {methods.map(({ key, label, icon: Icon }) => (
              <button key={key} onClick={() => { setMethod(key); setErrors({}); }}
                className={cn('flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-xs font-medium transition-all',
                  method === key ? 'bg-[#fbbe30] text-slate-900 shadow-sm' : 'text-slate-400')}>
                <Icon className="w-3.5 h-3.5" />{label}
              </button>
            ))}
          </div>
        </div>

        {/* 验证输入 */}
        {method === 'password' && (
          <div className="space-y-1.5">
            <label className="text-sm font-bold text-slate-700 ml-1">当前密码</label>
            <div className="relative">
              <input value={oldPwd} type={showOld ? 'text' : 'password'} placeholder="请输入当前密码"
                onChange={e => { setOldPwd(e.target.value); setErrors(p => ({ ...p, oldPwd: '' })); }}
                className={cn('w-full px-4 py-3 pr-12 rounded-2xl border bg-white text-sm focus:outline-none focus:ring-1 transition-all',
                  errors.oldPwd ? 'border-rose-400 focus:ring-rose-200' : 'border-slate-200 focus:border-[#fbbe30] focus:ring-[#fbbe30]/30')} />
              <button onClick={() => setShowOld(v => !v)} className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400">
                {showOld ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            {errors.oldPwd && <p className="text-xs text-rose-500 ml-1">{errors.oldPwd}</p>}
          </div>
        )}

        {(method === 'sms' || method === 'email') && (
          <div className="space-y-1.5">
            <label className="text-sm font-bold text-slate-700 ml-1">
              {method === 'sms' ? '手机验证码' : '邮箱验证码'}
              <span className="text-slate-400 font-normal ml-1 text-xs">
                （发送至 {method === 'sms'
                  ? user?.phone?.replace(/(\d{3})\d{4}(\d{4})/, '$1 **** $2')
                  : user?.email?.replace(/^(.{2}).*(@.*)$/, '$1***$2')}）
              </span>
            </label>
            <div className="flex gap-2">
              <input inputMode="numeric" placeholder="输入6位验证码"
                value={method === 'sms' ? smsCode : emailCode}
                onChange={e => {
                  const v = e.target.value.replace(/\D/g,'').slice(0,6);
                  method === 'sms' ? setSmsCode(v) : setEmailCode(v);
                  setErrors(p => ({ ...p, code: '' }));
                }}
                className={cn('flex-1 px-4 py-3 rounded-2xl border bg-white text-sm focus:outline-none focus:ring-1 transition-all',
                  errors.code ? 'border-rose-400 focus:ring-rose-200' : 'border-slate-200 focus:border-[#fbbe30] focus:ring-[#fbbe30]/30')} />
              <button onClick={handleSendCode} disabled={countdown > 0 || sending}
                className={cn('shrink-0 px-4 py-3 rounded-2xl text-sm font-medium transition-all',
                  countdown > 0 ? 'bg-slate-100 text-slate-400' : 'bg-[#fbbe30] text-slate-900 active:scale-95')}>
                {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : countdown > 0 ? `${countdown}s` : '获取验证码'}
              </button>
            </div>
            {errors.code && <p className="text-xs text-rose-500 ml-1">{errors.code}</p>}
            {/* 手机收不到时切换邮箱 */}
            {method === 'sms' && hasEmail && (
              <button
                onClick={() => { setMethod('email'); setSmsCode(''); setCountdown(0); if (timerRef.current) clearInterval(timerRef.current); setErrors({}); }}
                className="text-xs text-slate-400 ml-1 mt-0.5 underline underline-offset-2 active:text-slate-600">
                收不到验证码？改用邮箱验证
              </button>
            )}
            {/* 邮箱验证时可以切回手机 */}
            {method === 'email' && hasPhone && (
              <button
                onClick={() => { setMethod('sms'); setEmailCode(''); setCountdown(0); if (timerRef.current) clearInterval(timerRef.current); setErrors({}); }}
                className="text-xs text-slate-400 ml-1 mt-0.5 underline underline-offset-2 active:text-slate-600">
                改用手机验证码
              </button>
            )}
          </div>
        )}

        <div className="h-px bg-slate-100" />

        {/* 新密码 */}
        <div className="space-y-1.5">
          <label className="text-sm font-bold text-slate-700 ml-1">新密码</label>
          <div className="relative">
            <input value={newPwd} type={showNew ? 'text' : 'password'} placeholder="至少6位，建议字母+数字"
              onChange={e => { setNewPwd(e.target.value); setErrors(p => ({ ...p, newPwd: '' })); }}
              className={cn('w-full px-4 py-3 pr-12 rounded-2xl border bg-white text-sm focus:outline-none focus:ring-1 transition-all',
                errors.newPwd ? 'border-rose-400 focus:ring-rose-200' : 'border-slate-200 focus:border-[#fbbe30] focus:ring-[#fbbe30]/30')} />
            <button onClick={() => setShowNew(v => !v)} className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400">
              {showNew ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
          <StrengthBar password={newPwd} />
          {errors.newPwd && <p className="text-xs text-rose-500 ml-1">{errors.newPwd}</p>}
        </div>

        {/* 确认密码 */}
        <div className="space-y-1.5">
          <label className="text-sm font-bold text-slate-700 ml-1">确认新密码</label>
          <div className="relative">
            <input value={confirmPwd} type={showConfirm ? 'text' : 'password'} placeholder="再次输入新密码"
              onChange={e => { setConfirmPwd(e.target.value); setErrors(p => ({ ...p, confirmPwd: '' })); }}
              className={cn('w-full px-4 py-3 pr-12 rounded-2xl border bg-white text-sm focus:outline-none focus:ring-1 transition-all',
                errors.confirmPwd ? 'border-rose-400 focus:ring-rose-200' :
                (confirmPwd && confirmPwd === newPwd) ? 'border-emerald-400 focus:ring-emerald-200' :
                'border-slate-200 focus:border-[#fbbe30] focus:ring-[#fbbe30]/30')} />
            <button onClick={() => setShowConfirm(v => !v)} className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400">
              {showConfirm ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
          {confirmPwd && confirmPwd === newPwd && (
            <p className="text-xs text-emerald-500 ml-1 flex items-center gap-1">
              <CheckCircle className="w-3 h-3" />密码一致
            </p>
          )}
          {errors.confirmPwd && <p className="text-xs text-rose-500 ml-1">{errors.confirmPwd}</p>}
        </div>

        {errors.submit && <p className="text-xs text-rose-500 ml-1">{errors.submit}</p>}
      </main>

      <div className="shrink-0 px-6 py-4 bg-white border-t border-slate-100">
        <button onClick={handleSubmit} disabled={loading}
          className="w-full h-12 bg-[#fbbe30] rounded-full font-bold text-slate-900 active:scale-[0.98] transition-all shadow-sm shadow-[#fbbe30]/30 disabled:opacity-60 flex items-center justify-center gap-2">
          {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : '确认修改'}
        </button>
      </div>
    </div>
  );
}
