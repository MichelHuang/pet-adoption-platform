import { useState, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, MapPin, CheckCircle2, Circle, ChevronDown, LoaderCircle } from 'lucide-react';
import { cn } from '../lib/utils';
import { api } from '../lib/api';
import { useAuthStore } from '../stores/auth';
import { useToast } from '../components/Toast';

interface FormData {
  name: string;
  phone: string;
  city: string;
  housing: 'owned' | 'rented_allowed' | 'rented_not_allowed' | '';
  familyMembers: string;
  dailyTime: '<2h' | '2-4h' | '4h+' | '';
  hasPetExp: boolean | null;
  willKeepAfterMove: 'yes' | 'uncertain' | '';
  reason: string;
}

const HOUSING_OPTIONS = [
  { value: 'owned', label: '自有住房' },
  { value: 'rented_allowed', label: '租房（允许养宠）' },
  { value: 'rented_not_allowed', label: '租房（不确定/不允许）' },
] as const;

const DAILY_TIME_OPTIONS = [
  { value: '<2h', label: '不足 2 小时' },
  { value: '2-4h', label: '2 – 4 小时' },
  { value: '4h+', label: '4 小时以上' },
] as const;

export default function Apply() {
  const navigate = useNavigate();
  const { id = '0' } = useParams<{ id: string }>();
  const user = useAuthStore(s => s.user);
  const { show: showToast, node: toastNode } = useToast();

  const [pet, setPet] = useState<{ id: number; name: string; category: string; images: string[] } | null>(null);
  const [applyStatusInfo, setApplyStatusInfo] = useState<{
    status: string; applicationId?: number; canReapply?: boolean;
    cooldownUntil?: string; daysLeft?: number;
  } | null>(null);
  const [applyCount, setApplyCount] = useState<number | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [showSuccess, setShowSuccess] = useState(false);

  const [form, setForm] = useState<FormData>({
    name: '',
    phone: user?.phone ?? '',
    city: '',
    housing: '',
    familyMembers: '',
    dailyTime: '',
    hasPetExp: null,
    willKeepAfterMove: '',
    reason: '',
  });

  useEffect(() => {
    api.pets.get(Number(id))
      .then(p => setPet({ id: p.id, name: p.name, category: p.category, images: p.images }))
      .catch(() => { });
    api.pets.applyCount(Number(id))
      .then(r => setApplyCount(r.count))
      .catch(() => { });
    if (user?.id) {
      api.pets.applyStatus(Number(id))
        .then(s => setApplyStatusInfo(s))
        .catch(() => setApplyStatusInfo({ status: 'none' }));
    } else {
      setApplyStatusInfo({ status: 'none' });
    }
  }, [id, user?.id]);

  const set = <K extends keyof FormData>(key: K, val: FormData[K]) =>
    setForm(prev => ({ ...prev, [key]: val }));

  const phoneValid = /^1[3-9]\d{9}$/.test(form.phone);
  const reasonLen = form.reason.trim().length;

  const canSubmit =
    form.name.trim().length > 0 &&
    phoneValid &&
    form.city.trim().length > 0 &&
    form.housing !== '' &&
    form.dailyTime !== '' &&
    form.hasPetExp !== null &&
    form.willKeepAfterMove !== '' &&
    reasonLen >= 10;

  const handleSubmit = async () => {
    if (!canSubmit || submitting) return;
    setSubmitting(true);
    try {
      await api.applications.submit(Number(id), undefined, form as Record<string, unknown>);
      setShowSuccess(true);
    } catch (e: any) {
      showToast(e?.response?.data?.error ?? '提交失败，请重试', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const s = applyStatusInfo;

  // 已有进行中申请
  if (s && ['pending', 'approved', 'completed'].includes(s.status)) {
    return (
      <div className="flex flex-col h-full bg-[#f8f7f5]">
        <header className="shrink-0 flex items-center px-2 py-3 bg-white border-b border-slate-100">
          <button onClick={() => navigate(-1)} className="flex size-10 items-center justify-center active:scale-95">
            <ArrowLeft className="w-6 h-6" />
          </button>
          <h2 className="text-lg font-bold text-slate-900 flex-1 text-center pr-10">领养申请</h2>
        </header>
        <div className="flex-1 flex flex-col items-center justify-center gap-4 px-8">
          <div className="w-16 h-16 rounded-full bg-[#fbbe30]/15 flex items-center justify-center text-3xl">📋</div>
          <p className="text-base font-bold text-slate-800">您已提交过申请</p>
          <p className="text-sm text-slate-400 text-center">请在「我的 → 我的申请」中查看申请状态</p>
          <button
            onClick={() => navigate('/my-applications')}
            className="mt-2 h-11 px-8 rounded-full bg-[#fbbe30] text-slate-900 font-bold text-sm active:scale-95"
          >
            查看我的申请
          </button>
        </div>
      </div>
    );
  }

  // 冷却中（被拒 30 天内）
  if (s && s.status === 'rejected' && s.canReapply === false) {
    const until = s.cooldownUntil ? new Date(s.cooldownUntil).toLocaleDateString('zh-CN') : '';
    return (
      <div className="flex flex-col h-full bg-[#f8f7f5]">
        <header className="shrink-0 flex items-center px-2 py-3 bg-white border-b border-slate-100">
          <button onClick={() => navigate(-1)} className="flex size-10 items-center justify-center active:scale-95">
            <ArrowLeft className="w-6 h-6" />
          </button>
          <h2 className="text-lg font-bold text-slate-900 flex-1 text-center pr-10">领养申请</h2>
        </header>
        <div className="flex-1 flex flex-col items-center justify-center gap-4 px-8 text-center">
          <div className="w-16 h-16 rounded-full bg-slate-100 flex items-center justify-center text-3xl">⏳</div>
          <p className="text-base font-bold text-slate-800">申请冷却中</p>
          <p className="text-sm text-slate-500 leading-relaxed">
            本次申请被拒绝后需等待 30 天才能重新申请。<br />
            预计 <span className="font-bold text-slate-700">{until}</span> 后可再次申请。
          </p>
          {s.daysLeft && (
            <div className="px-5 py-2 bg-slate-100 rounded-full">
              <span className="text-[13px] text-slate-500">还需等待 </span>
              <span className="text-[15px] font-bold text-slate-800">{s.daysLeft}</span>
              <span className="text-[13px] text-slate-500"> 天</span>
            </div>
          )}
          <button
            onClick={() => navigate(-1)}
            className="mt-2 h-11 px-8 rounded-full bg-slate-100 text-slate-600 font-bold text-sm active:scale-95"
          >
            返回
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full bg-[#f8f7f5]">
      <header className="shrink-0 flex items-center px-2 py-3 bg-white border-b border-slate-100">
        <button onClick={() => navigate(-1)} className="flex size-10 items-center justify-center active:scale-95">
          <ArrowLeft className="w-6 h-6" />
        </button>
        <h2 className="text-lg font-bold text-slate-900 flex-1 text-center pr-10">领养申请表单</h2>
      </header>

      <main className="flex-1 overflow-y-auto pb-28">
        {/* 宠物信息卡 */}
        {pet && (
          <div className="mx-4 mt-4 flex items-center gap-3 bg-white rounded-2xl p-3 border border-slate-100">
            <div className="w-12 h-12 rounded-xl overflow-hidden shrink-0 bg-slate-100">
              {pet.images[0]
                ? <img src={pet.images[0]} alt={pet.name} className="w-full h-full object-cover" />
                : <div className="w-full h-full flex items-center justify-center text-xl">🐾</div>}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-[14px] font-bold text-slate-800">{pet.name}</p>
              <p className="text-[11px] text-slate-400">{pet.category} · 待领养</p>
            </div>
            {applyCount !== null && applyCount > 0 && (
              <span className="shrink-0 text-[11px] font-medium text-[#b8900a] bg-[#fbbe30]/15 px-2 py-1 rounded-full">
                🐾 已有 {applyCount} 人申请
              </span>
            )}
          </div>
        )}

        <p className="px-4 pt-4 pb-1 text-[11px] text-slate-400">请如实填写，帮助宠主了解您的情况 <span className="text-rose-400">*</span> 为必填</p>

        <div className="flex flex-col gap-3 px-4 py-2">

          {/* 基本信息 */}
          <Section title="基本信息">
            <Field label="姓名" required>
              <input
                value={form.name}
                onChange={e => set('name', e.target.value)}
                placeholder="请输入您的真实姓名"
                className="form-input"
              />
            </Field>
            <Field label="联系电话" required hint={form.phone && !phoneValid ? '请输入 11 位有效手机号' : undefined}>
              <input
                value={form.phone}
                onChange={e => set('phone', e.target.value.replace(/\D/g, '').slice(0, 11))}
                type="tel"
                inputMode="numeric"
                placeholder="请输入手机号"
                className={cn('form-input', form.phone && !phoneValid && 'border-rose-400 text-rose-500')}
              />
            </Field>
            <Field label="居住城市" required>
              <div className="relative">
                <input
                  value={form.city}
                  onChange={e => set('city', e.target.value)}
                  placeholder="例如：上海市 浦东新区"
                  className="form-input pr-9"
                />
                <MapPin className="w-4 h-4 absolute right-3 top-1/2 -translate-y-1/2 text-slate-300 pointer-events-none" />
              </div>
            </Field>
          </Section>

          {/* 居住情况 */}
          <Section title="居住情况">
            <Field label="住房类型" required>
              <div className="flex flex-col gap-2">
                {HOUSING_OPTIONS.map(opt => (
                  <RadioRow
                    key={opt.value}
                    checked={form.housing === opt.value}
                    onChange={() => set('housing', opt.value)}
                    label={opt.label}
                  />
                ))}
              </div>
            </Field>
            <Field label="家庭成员">
              <input
                value={form.familyMembers}
                onChange={e => set('familyMembers', e.target.value)}
                placeholder="例如：夫妻+1岁孩子，无老人同住"
                className="form-input"
              />
            </Field>
          </Section>

          {/* 养宠情况 */}
          <Section title="养宠情况">
            <Field label="每日可陪伴时间" required>
              <div className="flex gap-2">
                {DAILY_TIME_OPTIONS.map(opt => (
                  <ChipButton
                    key={opt.value}
                    active={form.dailyTime === opt.value}
                    onClick={() => set('dailyTime', opt.value)}
                    label={opt.label}
                  />
                ))}
              </div>
            </Field>
            <Field label="是否有养宠经验" required>
              <div className="flex gap-3">
                <RadioRow checked={form.hasPetExp === true} onChange={() => set('hasPetExp', true)} label="有经验" />
                <RadioRow checked={form.hasPetExp === false} onChange={() => set('hasPetExp', false)} label="第一次养" />
              </div>
            </Field>
            <Field label="搬家后是否继续饲养" required>
              <div className="flex gap-3">
                <RadioRow checked={form.willKeepAfterMove === 'yes'} onChange={() => set('willKeepAfterMove', 'yes')} label="会继续养" />
                <RadioRow checked={form.willKeepAfterMove === 'uncertain'} onChange={() => set('willKeepAfterMove', 'uncertain')} label="不确定" />
              </div>
            </Field>
          </Section>

          {/* 领养原因 */}
          <Section title="领养原因">
            <Field
              label="请详细说明领养原因"
              required
              hint={reasonLen > 0 && reasonLen < 10 ? '至少 10 个字' : undefined}
              extra={<span className={cn('text-[11px]', reasonLen < 10 ? 'text-slate-300' : 'text-slate-400')}>{reasonLen}/300</span>}
            >
              <textarea
                value={form.reason}
                onChange={e => set('reason', e.target.value.slice(0, 300))}
                placeholder="请说明您想领养的原因、家庭环境、对宠物的期待…"
                className="form-input min-h-[100px] resize-none"
              />
            </Field>
          </Section>

        </div>
      </main>

      {/* 底部提交 */}
      <div className="absolute bottom-0 left-0 right-0 px-4 pt-3 pb-6 bg-white border-t border-slate-100">
        <button
          onClick={handleSubmit}
          disabled={!canSubmit || submitting}
          className={cn(
            'w-full h-12 rounded-2xl font-bold text-[15px] transition-all active:scale-[0.98] flex items-center justify-center gap-2',
            canSubmit && !submitting ? 'bg-[#fbbe30] text-slate-900 shadow-sm' : 'bg-slate-100 text-slate-300'
          )}
        >
          {submitting && <LoaderCircle className="w-4 h-4 animate-spin" />}
          {submitting ? '提交中…' : '提交申请'}
        </button>
        <p className="text-center text-slate-300 text-[11px] mt-2">领养代替买卖，让爱不再流浪</p>
      </div>

      {/* 提交成功弹窗 */}
      {showSuccess && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-6 bg-slate-900/50 backdrop-blur-sm">
          <div className="bg-white w-full max-w-[320px] rounded-3xl p-7 text-center shadow-2xl">
            <div className="size-16 mx-auto rounded-full bg-[#fbbe30]/15 flex items-center justify-center mb-4">
              <CheckCircle2 className="w-9 h-9 text-[#fbbe30]" />
            </div>
            <h3 className="text-xl font-bold text-slate-900 mb-2">申请已提交！</h3>
            <p className="text-sm text-slate-500 leading-relaxed">宠主会尽快审核您的申请，请保持手机畅通。</p>
            <div className="mt-6 flex gap-3">
              <button
                onClick={() => navigate('/my-applications')}
                className="flex-1 py-3 rounded-xl bg-slate-100 text-slate-700 font-bold active:scale-[0.98] text-sm"
              >
                查看申请
              </button>
              <button
                onClick={() => navigate('/home')}
                className="flex-1 py-3 rounded-xl bg-[#fbbe30] text-slate-900 font-bold active:scale-[0.98] text-sm"
              >
                回首页
              </button>
            </div>
          </div>
        </div>
      )}

      {toastNode}
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="bg-white rounded-2xl p-4 border border-slate-100 flex flex-col gap-4">
      <p className="text-[14px] font-bold text-slate-700">{title}</p>
      {children}
    </div>
  );
}

function Field({
  label, required, hint, extra, children,
}: {
  label: string; required?: boolean; hint?: string; extra?: React.ReactNode; children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between">
        <p className="text-[13px] font-medium text-slate-700">
          {label}{required && <span className="text-rose-400 ml-0.5">*</span>}
        </p>
        {extra}
      </div>
      {children}
      {hint && <p className="text-[11px] text-rose-400">{hint}</p>}
    </div>
  );
}

function RadioRow({ checked, onChange, label }: { checked: boolean; onChange: () => void; label: string }) {
  return (
    <button
      type="button"
      onClick={onChange}
      className={cn(
        'flex-1 flex items-center gap-2 px-3 py-2.5 rounded-xl border transition-all text-[13px] font-medium active:scale-[0.98]',
        checked ? 'border-[#fbbe30] bg-[#fbbe30]/8 text-slate-800' : 'border-slate-200 bg-slate-50 text-slate-500'
      )}
    >
      {checked
        ? <CheckCircle2 className="w-4 h-4 text-[#fbbe30] shrink-0" />
        : <Circle className="w-4 h-4 text-slate-300 shrink-0" />}
      {label}
    </button>
  );
}

function ChipButton({ active, onClick, label }: { active: boolean; onClick: () => void; label: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'flex-1 h-9 rounded-full text-[12px] font-medium transition-all active:scale-95',
        active ? 'bg-[#fbbe30] text-slate-900 font-bold' : 'bg-slate-100 text-slate-500'
      )}
    >
      {label}
    </button>
  );
}
