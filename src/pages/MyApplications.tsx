import { useState, useEffect } from 'react';
import { ArrowLeft, MapPin, ChevronRight } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { cn } from '../lib/utils';
import { api, ApplicationItem } from '../lib/api';
import { useToast } from '../components/Toast';

type Status = 'pending' | 'approved' | 'rejected' | 'cancelled';

const STATUS_CONFIG: Record<Status, { label: string; color: string; bg: string; dot: string }> = {
  pending:   { label: '审核中',  color: 'text-[#b8900a]',   bg: 'bg-[#fbbe30]/10', dot: 'bg-[#fbbe30]' },
  approved:  { label: '已通过',  color: 'text-emerald-600', bg: 'bg-emerald-50',   dot: 'bg-emerald-500' },
  rejected:  { label: '已拒绝',  color: 'text-rose-500',    bg: 'bg-rose-50',      dot: 'bg-rose-400' },
  cancelled: { label: '已撤销',  color: 'text-slate-400',   bg: 'bg-slate-100',    dot: 'bg-slate-300' },
};

const TABS: { value: Status | 'all'; label: string }[] = [
  { value: 'all',       label: '全部' },
  { value: 'pending',   label: '审核中' },
  { value: 'approved',  label: '已通过' },
  { value: 'rejected',  label: '已拒绝' },
  { value: 'cancelled', label: '已撤销' },
];

export default function MyApplications() {
  const navigate = useNavigate();
  const { show: showToast, node: toastNode } = useToast();
  const [tab, setTab] = useState<Status | 'all'>('all');
  const [apps, setApps] = useState<ApplicationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [cancelTarget, setCancelTarget] = useState<number | null>(null);
  const [cancelling, setCancelling] = useState(false);

  useEffect(() => {
    setLoading(true);
    api.applications.list()
      .then(setApps)
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const filtered = tab === 'all' ? apps : apps.filter(a => a.status === tab);

  const handleCancel = async () => {
    if (cancelTarget === null || cancelling) return;
    setCancelling(true);
    try {
      const updated = await api.applications.cancel(cancelTarget);
      setApps(prev => prev.map(a => a.id === cancelTarget ? { ...a, status: updated.status } : a));
      setCancelTarget(null);
      showToast('申请已撤销', 'success');
    } catch {
      showToast('撤销失败，请重试', 'error');
    } finally {
      setCancelling(false);
    }
  };

  const cancelPet = apps.find(a => a.id === cancelTarget)?.pet.name;

  return (
    <div className="flex flex-col h-full bg-[#f8f7f5]">
      {/* Header */}
      <header className="shrink-0 flex items-center px-4 py-3 bg-white border-b border-slate-100">
        <button onClick={() => navigate(-1)} className="flex size-8 items-center justify-center active:scale-95 transition-transform -ml-2 mr-1">
          <ArrowLeft className="w-5 h-5" />
        </button>
        <h2 className="text-lg font-bold text-slate-900">我的申请</h2>
      </header>

      {/* Tab bar */}
      <div className="shrink-0 bg-white border-b border-slate-100 px-4 overflow-x-auto flex" style={{ scrollbarWidth: 'none' }}>
        {TABS.map(t => {
          const count = t.value === 'all' ? apps.length : apps.filter(a => a.status === t.value).length;
          return (
            <button key={t.value} onClick={() => setTab(t.value)} className="relative py-3 mr-5 shrink-0">
              <span className={cn('text-sm font-medium whitespace-nowrap', tab === t.value ? 'text-slate-900 font-bold' : 'text-slate-400')}>
                {t.label}
                {count > 0 && (
                  <span className={cn('ml-1 text-[10px]', tab === t.value ? 'text-[#b8900a]' : 'text-slate-300')}>
                    {count}
                  </span>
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
            <div className="text-4xl">📋</div>
            <p className="text-sm text-slate-400">暂无相关申请</p>
          </div>
        ) : filtered.map(app => {
          const cfg = STATUS_CONFIG[app.status];
          const imgs = Array.isArray(app.pet.images) ? app.pet.images : [];
          const cover = imgs[0] ?? '';
          return (
            <div key={app.id} className="bg-white rounded-2xl overflow-hidden border border-slate-100">
              <div
                className="flex gap-3 p-3 cursor-pointer active:bg-slate-50 transition-colors"
                onClick={() => navigate(`/application/${app.id}`)}
              >
                <div className="w-20 h-20 rounded-xl overflow-hidden shrink-0 bg-slate-100">
                  {cover
                    ? <img src={cover} alt={app.pet.name} className="w-full h-full object-cover" />
                    : <div className="w-full h-full flex items-center justify-center text-2xl">🐾</div>
                  }
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between mb-1">
                    <div className="flex items-center gap-1.5">
                      <h3 className="text-[14px] font-bold text-slate-900">{app.pet.name}</h3>
                      <span className={cn('text-[10px] px-1.5 py-0.5 rounded-full font-medium', app.pet.gender === 1 ? 'bg-sky-50 text-sky-500' : 'bg-rose-50 text-rose-400')}>
                        {app.pet.gender === 1 ? '公' : '母'}
                      </span>
                    </div>
                    <ChevronRight className="w-4 h-4 text-slate-300" />
                  </div>
                  <p className="text-[12px] text-slate-400 mb-1.5">{app.pet.category} · {app.pet.age}</p>
                  <div className="flex items-center gap-0.5 text-slate-400 mb-2">
                    <MapPin className="w-3 h-3 shrink-0" />
                    <span className="text-[11px]">{app.pet.locationName}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <div className={cn('w-1.5 h-1.5 rounded-full', cfg.dot)} />
                    <span className={cn('text-[11px] font-medium', cfg.color)}>{cfg.label}</span>
                    <span className="text-[11px] text-slate-300">· {new Date(app.updatedAt).toLocaleDateString('zh-CN')}</span>
                  </div>
                </div>
              </div>

              {app.status === 'rejected' && app.reason && (
                <div className="mx-3 mb-3 px-3 py-2 bg-rose-50 rounded-xl">
                  <p className="text-[11px] text-rose-400 leading-relaxed">
                    <span className="font-medium">拒绝原因：</span>{app.reason}
                  </p>
                </div>
              )}

              {app.status === 'pending' && (
                <div className="border-t border-slate-100 px-3 py-2.5 flex justify-end">
                  <button
                    onClick={() => setCancelTarget(app.id)}
                    className="text-[12px] text-slate-400 font-medium px-4 py-1.5 rounded-full bg-slate-100 active:bg-slate-200 transition-colors"
                  >
                    撤销申请
                  </button>
                </div>
              )}

              {app.status !== 'pending' && (
                <div className="border-t border-slate-100 px-3 py-2 flex items-center justify-between">
                  <span className="text-[11px] text-slate-300">申请时间 {new Date(app.createdAt).toLocaleDateString('zh-CN')}</span>
                  <button onClick={() => navigate(`/application/${app.id}`)} className="text-[11px] text-[#b8900a] font-medium">查看详情</button>
                </div>
              )}
            </div>
          );
        })}
      </main>

      {/* Cancel confirmation */}
      {cancelTarget !== null && (
        <div className="fixed inset-0 z-50 flex items-center justify-center px-8">
          <div className="absolute inset-0 bg-black/40" onClick={() => setCancelTarget(null)} />
          <div className="relative bg-white rounded-2xl w-full max-w-xs overflow-hidden shadow-xl">
            <div className="px-6 pt-6 pb-4 text-center">
              <div className="w-12 h-12 rounded-full bg-slate-100 flex items-center justify-center mx-auto mb-3 text-2xl">📋</div>
              <h3 className="text-base font-bold text-slate-900 mb-1">撤销申请</h3>
              <p className="text-sm text-slate-500 leading-relaxed">
                确定要撤销对<span className="font-medium text-slate-700">「{cancelPet}」</span>的领养申请吗？撤销后可重新提交。
              </p>
            </div>
            <div className="flex border-t border-slate-100">
              <button onClick={() => setCancelTarget(null)} className="flex-1 py-3.5 text-sm text-slate-500 font-medium border-r border-slate-100 active:bg-slate-50">取消</button>
              <button onClick={handleCancel} disabled={cancelling} className="flex-1 py-3.5 text-sm text-rose-500 font-bold active:bg-rose-50 disabled:opacity-50">
                {cancelling ? '撤销中…' : '确认撤销'}
              </button>
            </div>
          </div>
        </div>
      )}

      {toastNode}
    </div>
  );
}
