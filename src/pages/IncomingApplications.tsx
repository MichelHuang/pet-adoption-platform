import { useState, useEffect } from 'react';
import { ArrowLeft, MapPin, ChevronRight } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { cn } from '../lib/utils';
import { api, ApplicationItem } from '../lib/api';

type Status = 'pending' | 'approved' | 'rejected' | 'cancelled' | 'completed';

const STATUS_CONFIG: Record<string, { label: string; color: string; bg: string; dot: string }> = {
  pending:   { label: '待审核',  color: 'text-[#b8900a]',   bg: 'bg-[#fbbe30]/10', dot: 'bg-[#fbbe30]' },
  approved:  { label: '进行中',  color: 'text-emerald-600', bg: 'bg-emerald-50',   dot: 'bg-emerald-500' },
  rejected:  { label: '已拒绝',  color: 'text-rose-500',    bg: 'bg-rose-50',      dot: 'bg-rose-400' },
  cancelled: { label: '已撤销',  color: 'text-slate-400',   bg: 'bg-slate-100',    dot: 'bg-slate-300' },
  completed: { label: '已完成',  color: 'text-emerald-600', bg: 'bg-emerald-50',   dot: 'bg-emerald-500' },
};

const TABS: { value: 'all' | Status; label: string }[] = [
  { value: 'all',       label: '全部' },
  { value: 'pending',   label: '待审核' },
  { value: 'approved',  label: '进行中' },
  { value: 'completed', label: '已完成' },
  { value: 'rejected',  label: '已拒绝' },
];

export default function IncomingApplications() {
  const navigate = useNavigate();
  const [tab, setTab] = useState<'all' | Status>('all');
  const [apps, setApps] = useState<ApplicationItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    api.applications.incoming()
      .then(setApps)
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const filtered = tab === 'all' ? apps : apps.filter(a => a.status === tab);

  return (
    <div className="flex flex-col h-full bg-[#f8f7f5]">
      <header className="shrink-0 flex items-center px-4 py-3 bg-white border-b border-slate-100">
        <button onClick={() => navigate(-1)} className="flex size-8 items-center justify-center active:scale-95 -ml-2 mr-1">
          <ArrowLeft className="w-5 h-5" />
        </button>
        <h2 className="text-lg font-bold text-slate-900">收到的申请</h2>
      </header>

      {/* Tabs */}
      <div className="shrink-0 bg-white border-b border-slate-100 px-4 overflow-x-auto flex" style={{ scrollbarWidth: 'none' }}>
        {TABS.map(t => {
          const count = t.value === 'all' ? apps.length : apps.filter(a => a.status === t.value).length;
          return (
            <button key={t.value} onClick={() => setTab(t.value)} className="relative py-3 mr-5 shrink-0">
              <span className={cn('text-sm font-medium whitespace-nowrap', tab === t.value ? 'text-slate-900 font-bold' : 'text-slate-400')}>
                {t.label}
                {count > 0 && (
                  <span className={cn('ml-1 text-[10px]', tab === t.value ? 'text-[#b8900a]' : 'text-slate-300')}>{count}</span>
                )}
              </span>
              {tab === t.value && <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-[#fbbe30] rounded-full" />}
            </button>
          );
        })}
      </div>

      <main className="flex-1 overflow-y-auto px-4 py-3 space-y-3">
        {loading ? (
          <div className="flex justify-center py-20">
            <div className="w-6 h-6 border-2 border-[#fbbe30] border-t-transparent rounded-full animate-spin" />
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-24 gap-3">
            <div className="text-4xl">🐾</div>
            <p className="text-sm text-slate-400">暂无相关申请</p>
          </div>
        ) : filtered.map(app => {
          const cfg = STATUS_CONFIG[app.status] ?? STATUS_CONFIG.pending;
          const imgs = Array.isArray(app.pet.images) ? app.pet.images : [];
          const cover = imgs[0] ?? '';
          const applicant = app.user;
          return (
            <div
              key={app.id}
              className="bg-white rounded-2xl overflow-hidden border border-slate-100 cursor-pointer active:scale-[0.99] transition-transform"
              onClick={() => navigate(`/incoming-application/${app.id}`)}
            >
              <div className="flex gap-3 p-3">
                {/* 宠物封面 */}
                <div className="w-16 h-16 rounded-xl overflow-hidden shrink-0 bg-slate-100">
                  {cover
                    ? <img src={cover} alt={app.pet.name} className="w-full h-full object-cover" />
                    : <div className="w-full h-full flex items-center justify-center text-xl">🐾</div>}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between mb-0.5">
                    <h3 className="text-[14px] font-bold text-slate-900">{app.pet.name}</h3>
                    <ChevronRight className="w-4 h-4 text-slate-300 shrink-0" />
                  </div>
                  <p className="text-[11px] text-slate-400 mb-1.5">{app.pet.category} · {app.pet.age}</p>

                  {/* 申请人 */}
                  <div className="flex items-center gap-1.5">
                    <div className="w-4 h-4 rounded-full overflow-hidden bg-slate-100 shrink-0">
                      {applicant?.avatar
                        ? <img src={applicant.avatar} className="w-full h-full object-cover" />
                        : <div className="w-full h-full flex items-center justify-center text-[8px]">👤</div>}
                    </div>
                    <span className="text-[11px] text-slate-500">{applicant?.nickname ?? '用户'} 申请领养</span>
                  </div>
                </div>
              </div>

              <div className="px-3 pb-3 flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <div className={cn('w-1.5 h-1.5 rounded-full shrink-0', cfg.dot)} />
                  <span className={cn('text-[11px] font-medium', cfg.color)}>{cfg.label}</span>
                </div>
                <span className="text-[11px] text-slate-300">{new Date(app.updatedAt).toLocaleDateString('zh-CN')}</span>
              </div>
            </div>
          );
        })}
      </main>
    </div>
  );
}
