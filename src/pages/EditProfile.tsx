import { useState, useRef, useEffect } from 'react';
import { ArrowLeft, ChevronRight, Camera, Loader2 } from 'lucide-react';
import { Toast } from '../components/Toast';
import { useNavigate } from 'react-router-dom';
import { cn } from '../lib/utils';
import { api, type FullUser } from '../lib/api';
import { useAuthStore } from '../stores/auth';

const DEFAULT_AVATAR = `data:image/svg+xml;utf8,${encodeURIComponent(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80">
  <circle cx="40" cy="40" r="40" fill="#fbbe30" opacity="0.2"/>
  <circle cx="40" cy="32" r="14" fill="#fbbe30"/>
  <ellipse cx="40" cy="72" rx="22" ry="16" fill="#fbbe30"/>
</svg>`)}`;

// gender: 0=保密, 1=男, 2=女
const GENDER_OPTIONS = [
  { label: '男', value: 1 },
  { label: '女', value: 2 },
  { label: '保密', value: 0 },
] as const;

// petExp: 0=未选择
const PET_EXP_OPTIONS = [
  { label: '暂无经验', value: 1 },
  { label: '新手上路（0-1 年）', value: 2 },
  { label: '资深铲屎官（2-5 年）', value: 3 },
  { label: '专家级别（5 年以上）', value: 4 },
];

function maskPhone(phone: string) {
  return phone.replace(/(\d{3})\d{4}(\d{4})/, '$1 **** $2');
}
function maskEmail(email: string) {
  const [local, domain] = email.split('@');
  return `${local.slice(0, 2)}***@${domain}`;
}

export default function EditProfile() {
  const navigate    = useNavigate();
  const storeUser   = useAuthStore(s => s.user);
  const updateUser  = useAuthStore(s => s.updateUser);
  const fileRef     = useRef<HTMLInputElement>(null);

  const [profile, setProfile] = useState<FullUser | null>(null);
  const [loading,  setLoading]  = useState(true);
  const [saving,     setSaving]     = useState(false);
  const [showToast,  setShowToast]  = useState(false);
  const [error,      setError]      = useState('');

  // 用 store 里的数据先填充，避免白屏等待
  const [avatar,   setAvatar]   = useState(storeUser?.avatar ?? DEFAULT_AVATAR);
  const [nickname, setNickname] = useState(storeUser?.nickname ?? '');
  const [gender,   setGender]   = useState(0);
  const [petExp,   setPetExp]   = useState(0);

  const countdownRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // store 水合完成后同步基础字段（防止水合时序导致初始值为空）
  useEffect(() => {
    if (!storeUser) return;
    if (!nickname) setNickname(storeUser.nickname);
    if (!avatar || avatar === DEFAULT_AVATAR) setAvatar(storeUser.avatar ?? DEFAULT_AVATAR);
  }, [storeUser]);

  // 从后端拉完整资料（含 gender、petExp、email 等）
  useEffect(() => {
    api.users.getMe().then(u => {
      setProfile(u);
      setAvatar(u.avatar ?? DEFAULT_AVATAR);
      setNickname(u.nickname);
      setGender(u.gender ?? 0);
      setPetExp(u.petExp ?? 0);
    }).catch(() => {
      if (storeUser) {
        setAvatar(storeUser.avatar ?? DEFAULT_AVATAR);
        setNickname(storeUser.nickname);
        setProfile(storeUser as unknown as FullUser);
      }
    }).finally(() => setLoading(false));
    return () => { if (countdownRef.current) clearInterval(countdownRef.current!); };
  }, []);

  const handleAvatarChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    const canvas = document.createElement('canvas');
    const img    = new Image();
    img.onload = () => {
      const size = Math.min(img.width, img.height, 400);
      canvas.width = canvas.height = size;
      const ctx = canvas.getContext('2d')!;
      ctx.drawImage(img, (img.width - size) / 2, (img.height - size) / 2, size, size, 0, 0, size, size);
      setAvatar(canvas.toDataURL('image/jpeg', 0.75));
    };
    img.src = URL.createObjectURL(f);
  };

  const handleSave = async () => {
    if (!nickname.trim()) { setError('昵称不能为空'); return; }
    setSaving(true); setError('');
    try {
      const updated = await api.users.updateMe({ nickname: nickname.trim(), avatar: avatar || undefined, gender, petExp });
      updateUser(updated);
      setShowToast(true);
      setTimeout(() => navigate(-1), 1000);
    } catch (e) {
      setError((e as Error).message ?? '保存失败');
      setSaving(false);
    }
  };

  if (loading) return (
    <div className="flex flex-col h-full bg-[#fdfcf9]">
      <header className="shrink-0 flex items-center px-4 py-3 bg-white border-b border-slate-100">
        <button onClick={() => navigate(-1)} className="flex size-8 items-center justify-center active:scale-95 -ml-2">
          <ArrowLeft className="w-5 h-5" />
        </button>
        <h2 className="text-lg font-bold text-slate-900 ml-1">编辑资料</h2>
      </header>
      <div className="flex-1 flex items-center justify-center">
        <Loader2 className="w-6 h-6 animate-spin text-slate-300" />
      </div>
    </div>
  );

  const hasPhone = !!profile?.phone;
  const hasEmail = !!profile?.email;

  return (
    <div className="flex flex-col h-full bg-[#fdfcf9]">
      {showToast && <Toast message="修改成功" />}
      <header className="shrink-0 flex items-center justify-between px-4 py-3 bg-white border-b border-slate-100 z-20">
        <div className="flex items-center gap-1">
          <button onClick={() => navigate(-1)} className="flex size-8 items-center justify-center active:scale-95 -ml-2 text-slate-900">
            <ArrowLeft className="w-5 h-5" />
          </button>
          <h2 className="text-lg font-bold text-slate-900">编辑资料</h2>
        </div>
        <div className="size-8" />
      </header>

      <main className="flex-1 overflow-y-auto px-6 py-6 space-y-6">
        {/* Avatar */}
        <div className="flex flex-col items-center mb-2">
          <div className="relative cursor-pointer" onClick={() => fileRef.current?.click()}>
            <img src={avatar || DEFAULT_AVATAR} alt="avatar" className="size-24 rounded-full object-cover ring-4 ring-white shadow-md" />
            <div className="absolute bottom-0 right-0 bg-[#fbbe30] rounded-full p-1.5 border-2 border-white shadow-sm">
              <Camera className="w-4 h-4 text-slate-900" />
            </div>
          </div>
          <p className="mt-2 text-xs text-slate-400 font-medium">点击更换头像</p>
          <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={handleAvatarChange} />
        </div>

        {/* 昵称 */}
        <div className="space-y-1.5">
          <label className="text-sm font-bold text-slate-700 ml-1">昵称</label>
          <input
            value={nickname}
            onChange={e => setNickname(e.target.value)}
            maxLength={20}
            placeholder="请输入昵称"
            className="w-full px-4 py-3 rounded-2xl border border-slate-200 bg-white text-sm focus:outline-none focus:border-[#fbbe30] focus:ring-1 focus:ring-[#fbbe30]/30 transition-all"
          />
        </div>

        {/* 性别 */}
        <div className="space-y-1.5">
          <label className="text-sm font-bold text-slate-700 ml-1">性别</label>
          <div className="flex bg-white p-1 rounded-2xl border border-slate-200 gap-1">
            {GENDER_OPTIONS.map(g => (
              <button key={g.value} onClick={() => setGender(g.value)}
                className={cn('flex-1 py-2 rounded-xl text-sm font-medium transition-all',
                  gender === g.value ? 'bg-[#fbbe30] text-slate-900 shadow-sm' : 'text-slate-400')}>
                {g.label}
              </button>
            ))}
          </div>
        </div>

        {/* 手机号 */}
        <div className="space-y-1.5">
          <label className="text-sm font-bold text-slate-700 ml-1">
            {hasPhone ? '手机号' : '绑定手机号'}
          </label>
          <button onClick={() => navigate('/change-phone', { state: { mode: hasPhone ? 'rebind' : 'bind' } })}
            className="w-full flex items-center justify-between px-4 py-3 rounded-2xl border border-slate-200 bg-white active:bg-slate-50 transition-colors">
            <span className={cn('text-sm', hasPhone ? 'text-slate-700' : 'text-slate-400')}>
              {hasPhone ? maskPhone(profile!.phone!) : '未绑定，点击绑定手机号'}
            </span>
            <div className="flex items-center gap-1 text-[#fbbe30]">
              <span className="text-xs font-medium">{hasPhone ? '换绑' : '绑定'}</span>
              <ChevronRight className="w-4 h-4" />
            </div>
          </button>
        </div>

        {/* 密码 */}
        <div className="space-y-1.5">
          <label className="text-sm font-bold text-slate-700 ml-1">密码</label>
          <button onClick={() => navigate('/change-password')}
            className="w-full flex items-center justify-between px-4 py-3 rounded-2xl border border-slate-200 bg-white active:bg-slate-50 transition-colors">
            <span className="text-sm text-slate-400 tracking-widest">••••••••••</span>
            <div className="flex items-center gap-1 text-[#fbbe30]">
              <span className="text-xs font-medium">修改</span>
              <ChevronRight className="w-4 h-4" />
            </div>
          </button>
        </div>

        {/* 邮箱 */}
        <div className="space-y-1.5">
          <label className="text-sm font-bold text-slate-700 ml-1">
            {hasEmail ? '邮箱' : '绑定邮箱'}
          </label>

          <button
            onClick={() => navigate(hasEmail ? '/change-email' : '/bind-email')}
            className="w-full flex items-center justify-between px-4 py-3 rounded-2xl border border-slate-200 bg-white active:bg-slate-50 transition-colors">
            <span className={cn('text-sm', hasEmail ? 'text-slate-700' : 'text-slate-400')}>
              {hasEmail ? maskEmail(profile!.email!) : '未绑定，点击绑定邮箱'}
            </span>
            <div className="flex items-center gap-1 text-[#fbbe30]">
              <span className="text-xs font-medium">{hasEmail ? '换绑' : '绑定'}</span>
              <ChevronRight className="w-4 h-4" />
            </div>
          </button>
        </div>

        {/* 养宠经验 */}
        <div className="space-y-1.5">
          <label className="text-sm font-bold text-slate-700 ml-1">养宠经验</label>
          <div className="relative">
            <select value={petExp} onChange={e => setPetExp(Number(e.target.value))}
              className={cn('w-full px-4 py-3 rounded-2xl border border-slate-200 bg-white text-sm appearance-none focus:outline-none focus:border-[#fbbe30] focus:ring-1 focus:ring-[#fbbe30]/30 transition-all pr-10',
                petExp === 0 ? 'text-slate-400' : 'text-slate-800')}>
              <option value={0} disabled>请选择养宠经验</option>
              {PET_EXP_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
            <ChevronRight className="absolute right-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 rotate-90 pointer-events-none" />
          </div>
        </div>

        {error && <p className="text-xs text-rose-500 ml-1">{error}</p>}
      </main>

      <div className="shrink-0 px-6 py-4 bg-white border-t border-slate-100">
        <button onClick={handleSave} disabled={saving}
          className={cn('w-full h-12 rounded-full font-bold text-base transition-all active:scale-[0.98] flex items-center justify-center gap-2',
            'bg-[#fbbe30] text-slate-900 shadow-sm shadow-[#fbbe30]/30 disabled:opacity-60')}>
          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : '保存修改'}
        </button>
      </div>
    </div>
  );
}
