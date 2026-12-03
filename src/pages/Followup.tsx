import { useState, useEffect, useCallback } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Camera, CheckCircle2, LoaderCircle, X } from 'lucide-react';
import { cn } from '../lib/utils';
import { api, ApplicationItem, AdoptionFollowup } from '../lib/api';
import { useToast } from '../components/Toast';

const DAY_LABELS: Record<number, string> = { 1: '第 1 天', 7: '第 7 天', 30: '第 30 天' };
const DAY_DESC: Record<number, string> = {
  1:  '领养第 1 天，上传宠物到新家的照片',
  7:  '领养第 7 天，记录宠物适应情况',
  30: '领养第 30 天，分享宠物的生活近况',
};

export default function Followup() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { show: showToast, node: toastNode } = useToast();

  const [appl, setAppl] = useState<ApplicationItem | null>(null);
  const [followups, setFollowups] = useState<AdoptionFollowup[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeDay, setActiveDay] = useState<1 | 7 | 30>(1);
  const [photos, setPhotos] = useState<string[]>([]);
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(async () => {
    try {
      const [data, fps] = await Promise.all([
        api.applications.get(Number(id)),
        api.applications.followups(Number(id)),
      ]);
      setAppl(data);
      setFollowups(fps);
      // auto-select first pending day
      const firstPending = fps.find(f => f.status === 'pending');
      if (firstPending) setActiveDay(firstPending.day as 1 | 7 | 30);
    } catch {
      showToast('加载失败', 'error');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => { load(); }, [load]);

  const activeFollowup = followups.find(f => f.day === activeDay);

  const handlePhotoAdd = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    files.slice(0, 6 - photos.length).forEach(file => {
      const reader = new FileReader();
      reader.onload = () => setPhotos(prev => [...prev, reader.result as string]);
      reader.readAsDataURL(file);
    });
    e.target.value = '';
  };

  const handleSubmit = async () => {
    if (!appl || submitting) return;
    if (photos.length === 0) { showToast('请至少上传一张照片', 'error'); return; }
    setSubmitting(true);
    try {
      await api.applications.submitFollowup(appl.id, activeDay, photos, note.trim() || undefined);
      showToast('回访提交成功！', 'success');
      setPhotos([]);
      setNote('');
      await load();
    } catch (e: any) {
      showToast(e?.response?.data?.error ?? '提交失败', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex flex-col h-full bg-[#f8f7f5]">
        <header className="shrink-0 flex items-center px-2 py-3 bg-white border-b border-slate-100">
          <button onClick={() => navigate(-1)} className="flex size-10 items-center justify-center"><ArrowLeft className="w-6 h-6" /></button>
          <h2 className="text-lg font-bold text-slate-900 flex-1 text-center pr-10">领养回访</h2>
        </header>
        <div className="flex-1 flex items-center justify-center">
          <LoaderCircle className="w-6 h-6 text-[#fbbe30] animate-spin" />
        </div>
      </div>
    );
  }

  if (!appl) return null;

  return (
    <div className="flex flex-col h-full bg-[#f8f7f5]">
      <header className="shrink-0 flex items-center px-2 py-3 bg-white border-b border-slate-100">
        <button onClick={() => navigate(-1)} className="flex size-10 items-center justify-center active:scale-95">
          <ArrowLeft className="w-6 h-6" />
        </button>
        <h2 className="text-lg font-bold text-slate-900 flex-1 text-center pr-10">领养回访</h2>
      </header>

      {/* Day tabs */}
      <div className="shrink-0 bg-white border-b border-slate-100 px-4 flex">
        {([1, 7, 30] as const).map(day => {
          const fp = followups.find(f => f.day === day);
          const done = fp?.status === 'submitted';
          return (
            <button
              key={day}
              onClick={() => { setActiveDay(day); setPhotos([]); setNote(''); }}
              className="relative py-3 mr-5 flex items-center gap-1.5 shrink-0"
            >
              <span className={cn('text-sm font-medium', activeDay === day ? 'text-slate-900 font-bold' : 'text-slate-400')}>
                {DAY_LABELS[day]}
              </span>
              {done && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />}
              {activeDay === day && <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-[#fbbe30] rounded-full" />}
            </button>
          );
        })}
      </div>

      <main className="flex-1 overflow-y-auto pb-8 px-4 py-4 space-y-4">

        {/* 说明 */}
        <div className="bg-[#fbbe30]/10 rounded-2xl px-4 py-3">
          <p className="text-[13px] text-[#b8900a]">{DAY_DESC[activeDay]}</p>
        </div>

        {activeFollowup?.status === 'submitted' ? (
          /* 已提交：只读展示 */
          <div className="bg-white rounded-2xl p-4 border border-slate-100 space-y-3">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              <p className="text-[13px] font-bold text-emerald-700">已提交回访</p>
              <span className="text-[11px] text-slate-400 ml-auto">
                {activeFollowup.submittedAt ? new Date(activeFollowup.submittedAt).toLocaleDateString('zh-CN') : ''}
              </span>
            </div>
            {activeFollowup.photos && (
              <div className="grid grid-cols-3 gap-2">
                {JSON.parse(activeFollowup.photos).map((src: string, i: number) => (
                  <div key={i} className="aspect-square rounded-xl overflow-hidden bg-slate-100">
                    <img src={src} className="w-full h-full object-cover" />
                  </div>
                ))}
              </div>
            )}
            {activeFollowup.note && (
              <p className="text-[13px] text-slate-700 leading-relaxed whitespace-pre-wrap">{activeFollowup.note}</p>
            )}
          </div>
        ) : (
          /* 待提交表单 */
          <div className="bg-white rounded-2xl p-4 border border-slate-100 space-y-4">
            <p className="text-[12px] font-bold text-slate-500">上传照片（至少 1 张，最多 6 张）</p>
            <div className="grid grid-cols-3 gap-2">
              {photos.map((src, i) => (
                <div key={i} className="aspect-square rounded-xl overflow-hidden bg-slate-100 relative">
                  <img src={src} className="w-full h-full object-cover" />
                  <button
                    onClick={() => setPhotos(prev => prev.filter((_, j) => j !== i))}
                    className="absolute top-1 right-1 w-5 h-5 rounded-full bg-black/50 flex items-center justify-center"
                  >
                    <X className="w-3 h-3 text-white" />
                  </button>
                </div>
              ))}
              {photos.length < 6 && (
                <label className="aspect-square rounded-xl border-2 border-dashed border-slate-200 flex flex-col items-center justify-center cursor-pointer active:bg-slate-50 gap-1">
                  <Camera className="w-6 h-6 text-slate-300" />
                  <span className="text-[10px] text-slate-300">添加照片</span>
                  <input type="file" accept="image/*" multiple className="hidden" onChange={handlePhotoAdd} />
                </label>
              )}
            </div>

            <div className="space-y-1.5">
              <label className="text-[12px] text-slate-500">回访备注（选填）</label>
              <textarea
                value={note}
                onChange={e => setNote(e.target.value)}
                placeholder="描述宠物的状态、适应情况等…"
                rows={3}
                className="w-full bg-[#f8f7f5] rounded-xl px-3.5 py-3 text-[13px] text-slate-800 placeholder-slate-300 outline-none resize-none"
              />
            </div>

            <button
              onClick={handleSubmit}
              disabled={submitting || photos.length === 0}
              className="w-full py-3 rounded-2xl bg-[#fbbe30] text-slate-900 font-bold text-[14px] active:scale-[0.98] disabled:opacity-40 flex items-center justify-center gap-2"
            >
              {submitting ? <LoaderCircle className="w-4 h-4 animate-spin" /> : <Camera className="w-4 h-4" />}
              提交回访记录
            </button>
          </div>
        )}

      </main>

      {toastNode}
    </div>
  );
}
