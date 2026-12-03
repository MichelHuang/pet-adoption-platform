import { useState, useEffect, useRef } from 'react';
import { useNavigate, Link, useLocation } from 'react-router-dom';
import { Eye, EyeOff, ShieldCheck, PawPrint, X, CheckCircle, RefreshCw, Mail, Phone } from 'lucide-react';
import { md5 } from 'js-md5';
import { Header } from '../components/Layout';
import { api } from '../lib/api';
import { useAuthStore } from '../stores/auth';
import { randomNickname } from '../lib/nicknameGen';

/* ═══ Toast（挂载后固定触发，不受 onDone 引用变化影响） ═══ */
function Toast({ message, onDone }: { message: string; onDone: () => void }) {
  const cb = useRef(onDone); cb.current = onDone;
  useEffect(() => { const t = setTimeout(() => cb.current(), 1500); return () => clearTimeout(t); }, []);
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center pointer-events-none">
      <div className="flex items-center gap-2 bg-slate-900/90 text-white text-sm font-medium px-5 py-3 rounded-2xl shadow-xl">
        <CheckCircle className="w-4 h-4 text-green-400 shrink-0" />{message}
      </div>
    </div>
  );
}

/* ═══ 登录成功弹窗 ═══ */


/* ═══ SMS 弹窗 ═══ */
function SmsToast({ onDone }: { onDone: () => void }) {
  const cb = useRef(onDone); cb.current = onDone;
  useEffect(() => { const t = setTimeout(() => cb.current(), 2500); return () => clearTimeout(t); }, []);
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center" onClick={() => cb.current()}>
      <div className="bg-slate-900/90 text-white text-sm px-6 py-4 rounded-2xl shadow-xl text-center pointer-events-auto">
        <div className="flex items-center gap-2 justify-center mb-1">
          <CheckCircle className="w-4 h-4 text-green-400" />
          <span className="font-medium">验证码已发送</span>
        </div>
        <p className="text-slate-400 text-xs">请注意查收，点击任意处关闭</p>
      </div>
    </div>
  );
}

/* ═══ 协议弹窗 ═══ */
function TermsModal({ type, onClose }: { type: 'terms' | 'privacy'; onClose: () => void }) {
  const isTerms = type === 'terms';
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div className="relative w-full max-w-lg bg-white rounded-t-3xl max-h-[80vh] flex flex-col shadow-2xl">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
          <h3 className="text-base font-bold text-slate-900">{isTerms ? '用户服务协议' : '隐私政策'}</h3>
          <button onClick={onClose} className="text-slate-400 p-1"><X className="w-5 h-5" /></button>
        </div>
        <div className="overflow-y-auto flex-1 px-5 py-4 text-xs text-slate-600 leading-relaxed space-y-3">
          {isTerms ? <TermsContent /> : <PrivacyContent />}
        </div>
        <div className="p-4 border-t border-slate-100">
          <button onClick={onClose} className="w-full h-11 bg-[#fbbe30] text-slate-900 font-bold rounded-xl text-sm">我已阅读并了解</button>
        </div>
      </div>
    </div>
  );
}
function TermsContent() {
  return (<>
    <p className="font-semibold text-slate-800">欢迎使用宠物领养平台服务</p>
    <p>本协议是您与宠物领养平台之间关于您使用本平台各项服务的法律协议，请您务必仔细阅读。</p>
    <p className="font-semibold text-slate-800">一、账号注册与使用</p>
    <p>1. 注册时应提供真实信息，不得冒充他人。</p><p>2. 妥善保管账号密码，因使用不当引发的问题自行承担。</p><p>3. 禁止发布虚假宠物信息或从事违法活动。</p>
    <p className="font-semibold text-slate-800">二、领养规范</p>
    <p>1. 领养人须年满18周岁。</p><p>2. 提供安全适宜的生活环境。</p><p>3. 平台不参与线下交易纠纷。</p>
    <p className="font-semibold text-slate-800">三、内容规范</p>
    <p>发布内容须真实合法，平台有权删除违规内容，情节严重者封号处理。</p>
    <p className="font-semibold text-slate-800">四、免责声明</p>
    <p>平台为信息发布平台，不对用户行为及后果承担法律责任。</p>
  </>);
}
function PrivacyContent() {
  return (<>
    <p className="font-semibold text-slate-800">隐私政策</p>
    <p>我们将尽全力保护您的个人信息安全。</p>
    <p className="font-semibold text-slate-800">一、收集的信息</p>
    <p>手机号、邮箱、昵称、头像、位置（授权后）、您发布的内容。</p>
    <p className="font-semibold text-slate-800">二、使用方式</p>
    <p>提供及改善服务、推荐附近宠物、保障账号安全。</p>
    <p className="font-semibold text-slate-800">三、信息共享</p>
    <p>不出售个人信息。法律要求、保护安全或您明确同意时可能共享。</p>
    <p className="font-semibold text-slate-800">四、您的权利</p>
    <p>可查询、更正、删除信息或注销账号，通过"意见反馈"联系我们。</p>
  </>);
}

/* ═══ 共用 SMS Hook ═══ */
const PHONE_RE = /^1[3-9]\d{9}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function useSmsCode() {
  const [smsCode, setSmsCode] = useState('');
  const [smsLoading, setSmsLoading] = useState(false);
  const [countdown, setCountdown] = useState(0);
  const [showSmsToast, setShowSmsToast] = useState(false);
  const realCodeRef = useRef('');
  const countdownRef = useRef<ReturnType<typeof setInterval> | null>(null);
  useEffect(() => () => { if (countdownRef.current) clearInterval(countdownRef.current); }, []);

  const startCountdown = () => {
    setCountdown(60);
    countdownRef.current = setInterval(() => {
      setCountdown(prev => { if (prev <= 1) { clearInterval(countdownRef.current!); return 0; } return prev - 1; });
    }, 1000);
  };

  const getPhoneCode = async (phone: string, onError: (m: string) => void) => {
    if (!PHONE_RE.test(phone)) { onError('请输入正确的手机号'); return; }
    setSmsLoading(true);
    await new Promise(r => setTimeout(r, 2000));
    const code = String(Math.floor(100000 + Math.random() * 900000));
    realCodeRef.current = code; setSmsCode(code);
    setSmsLoading(false); setShowSmsToast(true); startCountdown();
  };

  const validate = (onError: (m: string) => void) => {
    if (!smsCode || !realCodeRef.current) { onError('请先获取验证码'); return false; }
    if (smsCode !== realCodeRef.current) { onError('验证码错误，请重新获取'); return false; }
    return true;
  };

  return { smsCode, setSmsCode, smsLoading, countdown, showSmsToast, setShowSmsToast, getPhoneCode, validate };
}

/* ═══ 共用 EmailCode Hook ═══ */
function useEmailCode() {
  const [emailCode, setEmailCode] = useState('');
  const [emailLoading, setEmailLoading] = useState(false);
  const [countdown, setCountdown] = useState(0);
  const [showSmsToast, setShowSmsToast] = useState(false);
  const countdownRef = useRef<ReturnType<typeof setInterval> | null>(null);
  useEffect(() => () => { if (countdownRef.current) clearInterval(countdownRef.current); }, []);

  const startCountdown = () => {
    setCountdown(60);
    countdownRef.current = setInterval(() => {
      setCountdown(prev => { if (prev <= 1) { clearInterval(countdownRef.current!); return 0; } return prev - 1; });
    }, 1000);
  };

  const getEmailCode = async (email: string, onError: (m: string) => void) => {
    if (!EMAIL_RE.test(email)) { onError('请输入正确的邮箱地址'); return; }
    setEmailLoading(true);
    try {
      await api.auth.sendEmailCode(email);
      setShowSmsToast(true); startCountdown();
    } catch (e) {
      onError((e as Error).message ?? '发送失败');
    } finally {
      setEmailLoading(false);
    }
  };

  return { emailCode, setEmailCode, emailLoading, countdown, showSmsToast, setShowSmsToast, getEmailCode };
}

/* ═══ 获取验证码按钮 ═══ */
function CodeButton({ onClick, loading, countdown, disabled }: {
  onClick: () => void; loading: boolean; countdown: number; disabled: boolean;
}) {
  return (
    <button type="button" onClick={onClick} disabled={loading || countdown > 0 || disabled}
      className="px-3 h-12 bg-[#fbbe30] text-slate-900 font-bold rounded-xl text-xs whitespace-nowrap disabled:opacity-50 active:scale-[0.98] transition-all min-w-[88px]">
      {loading
        ? <span className="flex items-center justify-center gap-1"><span className="w-3 h-3 border-2 border-slate-900/30 border-t-slate-900 rounded-full animate-spin" />发送中</span>
        : countdown > 0 ? `${countdown}s后重发` : '获取验证码'}
    </button>
  );
}

/* ═══════════════════════ LOGIN ═══════════════════════ */
export function Login() {
  const navigate = useNavigate();
  const location = useLocation();
  const storeLogin = useAuthStore(s => s.login);
  const [account, setAccount] = useState('');
  const [password, setPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [showToast, setShowToast] = useState(false);
  const fromRef = useRef((location.state as { from?: string })?.from ?? '/home');

  const handleLogin = async () => {
    if (!account || !password) { setError('请填写账号和密码'); return; }
    setError(''); setLoading(true);
    try {
      const { token, user } = await api.auth.login(account, md5(password));
      storeLogin(token, user, fromRef.current);
      setShowToast(true);
    } catch (e) {
      setError((e as Error).message ?? '登录失败');
      setLoading(false);
    }
  };

  return (
    <div className="flex flex-col h-full bg-[#fcfbf8]">
      {showToast && <Toast message="登录成功" onDone={() => navigate(fromRef.current, { replace: true })} />}
      <Header title="登录" showBack={false} />
      <main className="flex-1 overflow-y-auto w-full pb-8">
        <div className="flex flex-col items-center pt-8 pb-6 px-4">
          <div className="w-20 h-20 bg-[#fbbe30]/20 rounded-full flex items-center justify-center mb-6">
            <PawPrint className="text-[#fbbe30] w-10 h-10" fill="currentColor" />
          </div>
          <h1 className="text-slate-900 text-2xl font-bold">欢迎回来</h1>
          <p className="text-slate-600 text-sm pt-2 text-center">继续您的领养之旅</p>
        </div>

        <div className="flex flex-col gap-4 px-6 py-4">
          <label className="flex flex-col">
            <p className="text-slate-800 text-xs font-medium pb-2 px-1">账号</p>
            <input type="text" placeholder="请输入手机号或邮箱" value={account}
              onChange={e => setAccount(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-white focus:border-[#fbbe30] focus:ring-2 focus:ring-[#fbbe30]/20 focus:outline-none h-12 px-4 text-sm" />
          </label>

          <label className="flex flex-col">
            <p className="text-slate-800 text-xs font-medium pb-2 px-1">密码</p>
            <div className="relative">
              <input type={showPwd ? 'text' : 'password'} placeholder="请输入密码" value={password}
                onChange={e => setPassword(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && handleLogin()}
                className="w-full rounded-xl border border-slate-200 bg-white focus:border-[#fbbe30] focus:ring-2 focus:ring-[#fbbe30]/20 focus:outline-none h-12 px-4 pr-12 text-sm" />
              <button type="button" onClick={() => setShowPwd(!showPwd)}
                className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 hover:text-[#fbbe30]">
                {showPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </label>

          {error && <p className="text-red-500 text-xs px-1">{error}</p>}
          <div className="flex justify-end px-1">
            <Link to="/forgot-password" className="text-xs font-medium text-[#fbbe30]">忘记密码？</Link>
          </div>

          <div className="pt-4">
            <button onClick={handleLogin} disabled={loading || showToast}
              className="w-full h-12 bg-[#fbbe30] text-slate-900 font-bold text-base rounded-xl shadow-lg shadow-[#fbbe30]/20 active:scale-[0.98] hover:bg-[#ebae20] transition-all disabled:opacity-60">
              {loading
                ? <span className="flex items-center justify-center gap-2"><span className="w-4 h-4 border-2 border-slate-900/30 border-t-slate-900 rounded-full animate-spin" />登录中…</span>
                : '立即登录'}
            </button>
          </div>
        </div>

        <div className="mt-8 text-center">
          <p className="text-slate-600 text-xs">还没有账号？<Link to="/register" className="text-[#fbbe30] font-bold ml-1">立即注册</Link></p>
        </div>
      </main>
    </div>
  );
}

/* ═══════════════════════ REGISTER ═══════════════════════ */
type RegMode = 'phone' | 'email';

export function Register() {
  const navigate = useNavigate();
  const storeLogin = useAuthStore(s => s.login);

  const [mode, setMode] = useState<RegMode>('phone');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [nickname, setNickname] = useState('');
  const [password, setPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [agreed, setAgreed] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [showToast, setShowToast] = useState(false);
  const [modal, setModal] = useState<'terms' | 'privacy' | null>(null);

  const sms = useSmsCode();
  const email_ = useEmailCode();

  const handleRegister = async () => {
    setError('');
    if (mode === 'phone') {
      if (!PHONE_RE.test(phone)) { setError('请输入正确的手机号'); return; }
      if (!sms.validate(setError)) return;
    } else {
      if (!EMAIL_RE.test(email)) { setError('请输入正确的邮箱地址'); return; }
      if (!email_.emailCode) { setError('请获取并填写邮箱验证码'); return; }
    }
    if (!password) { setError('请设置登录密码'); return; }
    if (password.length < 6) { setError('密码至少6位'); return; }
    if (!agreed) { setError('请阅读并同意用户协议与隐私政策'); return; }

    setLoading(true);
    try {
      const hashedPwd = md5(password);
      const nick = nickname || undefined;
      let result;
      if (mode === 'phone') {
        result = await api.auth.registerPhone(phone, hashedPwd, nick);
      } else {
        result = await api.auth.registerEmail(email, email_.emailCode, hashedPwd, nick);
      }
      storeLogin(result.token, result.user);
      setShowToast(true);
    } catch (e) {
      setError((e as Error).message ?? '注册失败');
      setLoading(false);
    }
  };

  return (
    <div className="flex flex-col h-full bg-[#fcfbf8]">
      {showToast && <Toast message="注册成功，欢迎加入！" onDone={() => navigate('/home', { replace: true })} />}
      {sms.showSmsToast && <SmsToast onDone={() => sms.setShowSmsToast(false)} />}
      {email_.showSmsToast && <SmsToast onDone={() => email_.setShowSmsToast(false)} />}
      {modal && <TermsModal type={modal} onClose={() => setModal(null)} />}

      <Header title="注册账号" />
      <main className="flex-1 overflow-y-auto pb-8">
        <div className="px-6 pt-5 pb-4">
          <h1 className="text-xl font-bold text-slate-900 mb-1">欢迎加入领养大家庭</h1>
          <p className="text-slate-500 text-xs">开启你的温暖领养之旅</p>
        </div>

        {/* 注册方式切换 */}
        <div className="px-6 mb-4">
          <div className="flex bg-slate-100 rounded-xl p-1">
            {(['phone', 'email'] as RegMode[]).map(m => (
              <button key={m} type="button" onClick={() => setMode(m)}
                className={`flex-1 flex items-center justify-center gap-1.5 h-9 rounded-lg text-xs font-bold transition-all ${mode === m ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-400'}`}>
                {m === 'phone' ? <><Phone className="w-3.5 h-3.5" />手机号注册</> : <><Mail className="w-3.5 h-3.5" />邮箱注册</>}
              </button>
            ))}
          </div>
        </div>

        <div className="px-6 space-y-4">
          {/* ── 手机号模式 ── */}
          {mode === 'phone' && (<>
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700 ml-1">手机号 <span className="text-red-400">*</span></label>
              <input type="tel" placeholder="请输入手机号" value={phone}
                onChange={e => setPhone(e.target.value.replace(/\D/g, '').slice(0, 11))}
                className="w-full px-4 h-12 rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-[#fbbe30]/40 focus:border-[#fbbe30] text-sm" />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700 ml-1">手机验证码 <span className="text-red-400">*</span></label>
              <div className="flex gap-3">
                <input type="text" inputMode="numeric" placeholder="6位验证码" value={sms.smsCode}
                  onChange={e => sms.setSmsCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  className="flex-1 px-4 h-12 rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-[#fbbe30]/40 focus:border-[#fbbe30] text-sm tracking-widest" />
                <CodeButton onClick={() => sms.getPhoneCode(phone, setError)}
                  loading={sms.smsLoading} countdown={sms.countdown} disabled={!PHONE_RE.test(phone)} />
              </div>
            </div>
          </>)}

          {/* ── 邮箱模式 ── */}
          {mode === 'email' && (<>
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700 ml-1">邮箱 <span className="text-red-400">*</span></label>
              <input type="email" placeholder="请输入邮箱地址" value={email}
                onChange={e => setEmail(e.target.value)}
                className="w-full px-4 h-12 rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-[#fbbe30]/40 focus:border-[#fbbe30] text-sm" />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700 ml-1">邮箱验证码 <span className="text-red-400">*</span></label>
              <div className="flex gap-3">
                <input type="text" inputMode="numeric" placeholder="6位验证码" value={email_.emailCode}
                  onChange={e => email_.setEmailCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  className="flex-1 px-4 h-12 rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-[#fbbe30]/40 focus:border-[#fbbe30] text-sm tracking-widest" />
                <CodeButton onClick={() => email_.getEmailCode(email, setError)}
                  loading={email_.emailLoading} countdown={email_.countdown} disabled={!EMAIL_RE.test(email)} />
              </div>
            </div>
          </>)}

          {/* 昵称（带随机生成） */}
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-700 ml-1">昵称（选填）</label>
            <div className="relative">
              <input type="text" placeholder="不填将随机生成昵称" value={nickname}
                onChange={e => setNickname(e.target.value.slice(0, 20))}
                className="w-full px-4 h-12 rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-[#fbbe30]/40 focus:border-[#fbbe30] text-sm pr-12" />
              <button type="button" title="随机生成"
                onClick={() => setNickname(randomNickname())}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-[#fbbe30] transition-colors">
                <RefreshCw className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* 密码 */}
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-700 ml-1">设置密码 <span className="text-red-400">*</span></label>
            <div className="relative">
              <input type={showPwd ? 'text' : 'password'} placeholder="6位以上数字或字母" value={password}
                onChange={e => setPassword(e.target.value)}
                className="w-full px-4 h-12 rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-[#fbbe30]/40 focus:border-[#fbbe30] text-sm pr-12" />
              <button type="button" onClick={() => setShowPwd(!showPwd)}
                className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 hover:text-[#fbbe30]">
                {showPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {/* 协议 */}
          <div className="flex items-start gap-2 pt-1">
            <button type="button" onClick={() => setAgreed(!agreed)}
              className={`w-5 h-5 shrink-0 mt-0.5 rounded border-2 flex items-center justify-center transition-colors ${agreed ? 'bg-[#fbbe30] border-[#fbbe30]' : 'border-slate-300 bg-white'}`}>
              {agreed && <svg viewBox="0 0 10 8" className="w-3 h-3 fill-none stroke-slate-900 stroke-[1.8]"><path d="M1 4l3 3 5-6" strokeLinecap="round" strokeLinejoin="round" /></svg>}
            </button>
            <p className="text-xs text-slate-500 leading-relaxed">
              我已阅读并同意{' '}
              <button type="button" onClick={() => setModal('terms')} className="text-[#fbbe30] font-medium">《用户服务协议》</button>
              {' '}和{' '}
              <button type="button" onClick={() => setModal('privacy')} className="text-[#fbbe30] font-medium">《隐私政策》</button>
            </p>
          </div>

          {error && <p className="text-red-500 text-xs px-1">{error}</p>}

          <div className="pt-2 pb-4">
            <button onClick={handleRegister} disabled={loading || showToast}
              className="w-full h-12 bg-[#fbbe30] text-slate-900 font-bold rounded-xl shadow-lg shadow-[#fbbe30]/20 active:scale-[0.98] flex items-center justify-center text-base disabled:opacity-60">
              {loading
                ? <span className="flex items-center gap-2"><span className="w-4 h-4 border-2 border-slate-900/30 border-t-slate-900 rounded-full animate-spin" />注册中…</span>
                : '立即注册'}
            </button>
          </div>
        </div>

        <div className="text-center pb-4">
          <p className="text-slate-600 text-xs">已有账号？<Link to="/login" className="text-[#fbbe30] font-bold ml-1">立即登录</Link></p>
        </div>
      </main>
    </div>
  );
}

/* ═══════════════════════ FORGOT PASSWORD ═══════════════════════ */
type ForgotMode = 'phone' | 'email';

export function ForgotPassword() {
  const navigate = useNavigate();
  const [mode, setMode] = useState<ForgotMode>('phone');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [showToast, setShowToast] = useState(false);

  const sms = useSmsCode();
  const email_ = useEmailCode();

  const handleReset = async () => {
    setError('');
    if (mode === 'phone') {
      if (!PHONE_RE.test(phone)) { setError('请输入正确的手机号'); return; }
      if (!sms.validate(setError)) return;
    } else {
      if (!EMAIL_RE.test(email)) { setError('请输入正确的邮箱地址'); return; }
      if (!email_.emailCode) { setError('请填写邮箱验证码'); return; }
    }
    if (!password || password.length < 6) { setError('密码至少6位'); return; }

    setLoading(true);
    try {
      const hashedPwd = md5(password);
      await api.auth.resetPassword(
        mode === 'phone' ? { phone, newPassword: hashedPwd } : { email, newPassword: hashedPwd }
      );
      setShowToast(true);
    } catch (e) {
      setError((e as Error).message ?? '重置失败');
      setLoading(false);
    }
  };

  return (
    <div className="flex flex-col h-full bg-[#fcfbf8]">
      {showToast && <Toast message="密码重置成功" onDone={() => navigate('/login', { replace: true })} />}
      {sms.showSmsToast && <SmsToast onDone={() => sms.setShowSmsToast(false)} />}
      {email_.showSmsToast && <SmsToast onDone={() => email_.setShowSmsToast(false)} />}

      <Header title="找回密码" />
      <main className="flex-1 overflow-y-auto w-full">
        <div className="px-6 py-4">
          <h2 className="text-xl font-bold text-slate-900 mb-2">重置您的密码</h2>
          <p className="text-slate-600 text-xs leading-relaxed">通过手机号或邮箱验证后设置新密码。</p>
        </div>

        {/* 方式切换 */}
        <div className="px-6 mb-4">
          <div className="flex bg-slate-100 rounded-xl p-1">
            {(['phone', 'email'] as ForgotMode[]).map(m => (
              <button key={m} type="button" onClick={() => setMode(m)}
                className={`flex-1 flex items-center justify-center gap-1.5 h-9 rounded-lg text-xs font-bold transition-all ${mode === m ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-400'}`}>
                {m === 'phone' ? <><Phone className="w-3.5 h-3.5" />手机号</> : <><Mail className="w-3.5 h-3.5" />邮箱</>}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-col gap-4 px-6">
          {mode === 'phone' ? (<>
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700 ml-1">手机号</label>
              <input type="tel" placeholder="请输入注册手机号" value={phone}
                onChange={e => setPhone(e.target.value.replace(/\D/g, '').slice(0, 11))}
                className="w-full h-12 rounded-xl border border-slate-200 bg-white px-4 text-sm focus:outline-none focus:ring-2 focus:ring-[#fbbe30]/40 focus:border-[#fbbe30]" />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700 ml-1">验证码</label>
              <div className="flex gap-3">
                <input type="text" inputMode="numeric" placeholder="6位验证码" value={sms.smsCode}
                  onChange={e => sms.setSmsCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  className="flex-1 h-12 rounded-xl border border-slate-200 bg-white px-4 text-sm focus:outline-none focus:ring-2 focus:ring-[#fbbe30]/40 focus:border-[#fbbe30] tracking-widest" />
                <CodeButton onClick={() => sms.getPhoneCode(phone, setError)}
                  loading={sms.smsLoading} countdown={sms.countdown} disabled={!PHONE_RE.test(phone)} />
              </div>
            </div>
          </>) : (<>
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700 ml-1">邮箱</label>
              <input type="email" placeholder="请输入注册邮箱" value={email}
                onChange={e => setEmail(e.target.value)}
                className="w-full h-12 rounded-xl border border-slate-200 bg-white px-4 text-sm focus:outline-none focus:ring-2 focus:ring-[#fbbe30]/40 focus:border-[#fbbe30]" />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700 ml-1">邮箱验证码</label>
              <div className="flex gap-3">
                <input type="text" inputMode="numeric" placeholder="6位验证码" value={email_.emailCode}
                  onChange={e => email_.setEmailCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  className="flex-1 h-12 rounded-xl border border-slate-200 bg-white px-4 text-sm focus:outline-none focus:ring-2 focus:ring-[#fbbe30]/40 focus:border-[#fbbe30] tracking-widest" />
                <CodeButton onClick={() => email_.getEmailCode(email, setError)}
                  loading={email_.emailLoading} countdown={email_.countdown} disabled={!EMAIL_RE.test(email)} />
              </div>
            </div>
          </>)}

          {/* 新密码 */}
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-700 ml-1">设置新密码</label>
            <div className="relative">
              <input type={showPwd ? 'text' : 'password'} placeholder="6位以上数字或字母" value={password}
                onChange={e => setPassword(e.target.value)}
                className="w-full h-12 rounded-xl border border-slate-200 bg-white px-4 pr-12 text-sm focus:outline-none focus:ring-2 focus:ring-[#fbbe30]/40 focus:border-[#fbbe30]" />
              <button type="button" onClick={() => setShowPwd(!showPwd)}
                className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 hover:text-[#fbbe30]">
                {showPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {error && <p className="text-red-500 text-xs px-1">{error}</p>}

          <div className="mt-2 mb-4">
            <button onClick={handleReset} disabled={loading || showToast}
              className="w-full h-12 bg-[#fbbe30] text-slate-900 font-bold text-base rounded-xl shadow-lg shadow-[#fbbe30]/30 active:scale-[0.98] transition-all disabled:opacity-60 flex items-center justify-center">
              {loading
                ? <span className="flex items-center gap-2"><span className="w-4 h-4 border-2 border-slate-900/30 border-t-slate-900 rounded-full animate-spin" />提交中…</span>
                : '确认重置密码'}
            </button>
          </div>
        </div>

        <div className="pb-8 pt-2 flex flex-col items-center">
          <p className="text-slate-400 text-xs flex items-center gap-1">
            <ShieldCheck className="w-4 h-4" />您的账号安全受到保护
          </p>
        </div>
      </main>
    </div>
  );
}
