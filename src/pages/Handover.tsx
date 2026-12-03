import { useState, useEffect, useCallback } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Truck, MapPin, Camera, CheckCircle2, LoaderCircle, X } from 'lucide-react';
import { cn } from '../lib/utils';
import { api, ApplicationItem, AdoptionHandover } from '../lib/api';
import { useAuthStore } from '../stores/auth';
import { useToast } from '../components/Toast';

const HANDOVER_STATUS_LABEL: Record<string, string> = {
  pending:           '等待面交',
  sent:              '运输中',
  adopter_confirmed: '已到场确认',
  completed:         '已完成',
};

export default function Handover() {
  const { id } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();
  const role = searchParams.get('role'); // 'owner' or null (adopter)
  const navigate = useNavigate();
  const { show: showToast, node: toastNode } = useToast();
  const myId = useAuthStore(s => s.user?.id);

  const [appl, setAppl] = useState<ApplicationItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState(false);

  // owner: create handover form
  const [method, setMethod] = useState<'transport' | 'offline'>('transport');
  const [trackingNo, setTrackingNo] = useState('');
  const [apptTime, setApptTime] = useState('');
  const [apptAddr, setApptAddr] = useState('');
  const [ownerPhotos, setOwnerPhotos] = useState<string[]>([]);
  const [checkingIn, setCheckingIn] = useState(false);
  const [gpsError, setGpsError] = useState('');

  // adopter: confirm photos
  const [adopterPhotos, setAdopterPhotos] = useState<string[]>([]);

  const load = useCallback(async () => {
    try {
      const data = await api.applications.get(Number(id));
      setAppl(data);
    } catch {
      showToast('加载失败', 'error');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => { load(); }, [load]);

  const isOwner = myId === appl?.pet?.user?.id;

  const handleOwnerPhoto = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    files.slice(0, 4 - ownerPhotos.length).forEach(file => {
      const reader = new FileReader();
      reader.onload = () => setOwnerPhotos(prev => [...prev, reader.result as string]);
      reader.readAsDataURL(file);
    });
    e.target.value = '';
  };

  const handleAdopterPhoto = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    files.slice(0, 4 - adopterPhotos.length).forEach(file => {
      const reader = new FileReader();
      reader.onload = () => setAdopterPhotos(prev => [...prev, reader.result as string]);
      reader.readAsDataURL(file);
    });
    e.target.value = '';
  };

  const handleCreateHandover = async () => {
    if (!appl || processing) return;
    if (method === 'transport' && !trackingNo.trim()) {
      showToast('请填写快递单号', 'error'); return;
    }
    if (method === 'offline' && (!apptTime || !apptAddr.trim())) {
      showToast('请填写预约时间和地址', 'error'); return;
    }
    setProcessing(true);
    try {
      await api.applications.createHandover(appl.id, {
        method,
        trackingNumber: method === 'transport' ? trackingNo.trim() : undefined,
        appointmentTime: method === 'offline' ? apptTime : undefined,
        appointmentAddr: method === 'offline' ? apptAddr.trim() : undefined,
        ownerPhotos: ownerPhotos.length > 0 ? ownerPhotos : undefined,
      } as any);
      await load();
      showToast(method === 'transport' ? '已发出！等待领养人确认收到' : '面交预约已创建', 'success');
    } catch (e: any) {
      showToast(e?.response?.data?.error ?? '操作失败', 'error');
    } finally {
      setProcessing(false);
    }
  };

  const handleGpsCheckin = () => {
    if (!appl || checkingIn) return;
    setGpsError('');
    setCheckingIn(true);
    navigator.geolocation.getCurrentPosition(
      async pos => {
        try {
          await api.applications.checkin(appl.id, pos.coords.latitude, pos.coords.longitude);
          await load();
          showToast('到场确认成功！', 'success');
        } catch (e: any) {
          setGpsError(e?.response?.data?.error ?? '位置不在范围内（需在约定地点 500 米以内）');
        } finally {
          setCheckingIn(false);
        }
      },
      err => {
        setGpsError('无法获取位置，请允许浏览器访问定位权限');
        setCheckingIn(false);
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  };

  const handleComplete = async () => {
    if (!appl || processing) return;
    setProcessing(true);
    try {
      await api.applications.completeHandover(appl.id, adopterPhotos.length > 0 ? adopterPhotos : undefined);
      await load();
      showToast('交接完成！恭喜领养成功 🎉', 'success');
    } catch (e: any) {
      showToast(e?.response?.data?.error ?? '操作失败', 'error');
    } finally {
      setProcessing(false);
    }
  };

  if (loading) {
    return (
      <div className="flex flex-col h-full bg-[#f8f7f5]">
        <header className="shrink-0 flex items-center px-2 py-3 bg-white border-b border-slate-100">
          <button onClick={() => navigate(-1)} className="flex size-10 items-center justify-center"><ArrowLeft className="w-6 h-6" /></button>
          <h2 className="text-lg font-bold text-slate-900 flex-1 text-center pr-10">宠物交接</h2>
        </header>
        <div className="flex-1 flex items-center justify-center">
          <LoaderCircle className="w-6 h-6 text-[#fbbe30] animate-spin" />
        </div>
      </div>
    );
  }

  if (!appl) return null;

  const handover = appl.handover as AdoptionHandover | null | undefined;
  const isCompleted = handover?.status === 'completed';

  return (
    <div className="flex flex-col h-full bg-[#f8f7f5]">
      <header className="shrink-0 flex items-center px-2 py-3 bg-white border-b border-slate-100">
        <button onClick={() => navigate(-1)} className="flex size-10 items-center justify-center active:scale-95">
          <ArrowLeft className="w-6 h-6" />
        </button>
        <h2 className="text-lg font-bold text-slate-900 flex-1 text-center pr-10">宠物交接</h2>
      </header>

      <main className="flex-1 overflow-y-auto pb-8 px-4 py-4 space-y-4">

        {/* 宠物信息 */}
        <div className="bg-white rounded-2xl p-4 border border-slate-100 flex items-center gap-3">
          <div className="w-12 h-12 rounded-xl overflow-hidden shrink-0 bg-slate-100">
            {appl.pet.images[0]
              ? <img src={appl.pet.images[0]} alt={appl.pet.name} className="w-full h-full object-cover" />
              : <div className="w-full h-full flex items-center justify-center text-xl">🐾</div>}
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-[14px] font-bold text-slate-800">{appl.pet.name}</p>
            <p className="text-[11px] text-slate-400">{appl.pet.category} · {appl.pet.age}</p>
          </div>
          {handover && (
            <span className={cn(
              'text-[11px] font-bold px-2.5 py-1 rounded-full shrink-0',
              isCompleted ? 'bg-emerald-50 text-emerald-600' : 'bg-[#fbbe30]/10 text-[#b8900a]'
            )}>
              {HANDOVER_STATUS_LABEL[handover.status]}
            </span>
          )}
        </div>

        {/* ── 已有交接记录 ── */}
        {handover ? (
          <>
            {/* 运输模式 */}
            {handover.method === 'transport' && (
              <div className="bg-white rounded-2xl p-4 border border-slate-100 space-y-3">
                <div className="flex items-center gap-2">
                  <Truck className="w-4 h-4 text-[#b8900a]" />
                  <p className="text-[13px] font-bold text-slate-800">安全运输</p>
                </div>
                <div className="bg-slate-50 rounded-xl px-3 py-2.5">
                  <p className="text-[11px] text-slate-400 mb-0.5">快递单号</p>
                  <p className="text-[15px] font-mono font-bold text-slate-800">{handover.trackingNumber || '暂无'}</p>
                </div>
                <p className="text-[11px] text-slate-400">宠物已寄出，请自行查询快递状态。收到宠物后点击「确认收到」。</p>
                {isCompleted ? (
                  <div className="flex items-center gap-2 p-3 bg-emerald-50 rounded-xl">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    <p className="text-[13px] font-bold text-emerald-700">交接已完成！</p>
                  </div>
                ) : handover.status === 'sent' && !isOwner && (
                  <div className="space-y-3">
                    {/* adopter confirm photos */}
                    <p className="text-[12px] text-slate-500">可上传收到宠物的照片（选填）</p>
                    <div className="flex flex-wrap gap-2">
                      {adopterPhotos.map((src, i) => (
                        <div key={i} className="relative w-16 h-16 rounded-lg overflow-hidden bg-slate-100">
                          <img src={src} className="w-full h-full object-cover" />
                          <button
                            onClick={() => setAdopterPhotos(prev => prev.filter((_, j) => j !== i))}
                            className="absolute top-0.5 right-0.5 w-4 h-4 rounded-full bg-black/50 flex items-center justify-center"
                          >
                            <X className="w-2.5 h-2.5 text-white" />
                          </button>
                        </div>
                      ))}
                      {adopterPhotos.length < 4 && (
                        <label className="w-16 h-16 rounded-lg border-2 border-dashed border-slate-200 flex items-center justify-center cursor-pointer active:bg-slate-50">
                          <Camera className="w-5 h-5 text-slate-300" />
                          <input type="file" accept="image/*" multiple className="hidden" onChange={handleAdopterPhoto} />
                        </label>
                      )}
                    </div>
                    <button
                      onClick={handleComplete}
                      disabled={processing}
                      className="w-full py-3 rounded-2xl bg-[#fbbe30] text-slate-900 font-bold text-[14px] active:scale-[0.98] disabled:opacity-50 flex items-center justify-center gap-2"
                    >
                      {processing ? <LoaderCircle className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                      确认收到宠物
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* 线下面交模式 */}
            {handover.method === 'offline' && (
              <div className="bg-white rounded-2xl p-4 border border-slate-100 space-y-3">
                <div className="flex items-center gap-2">
                  <MapPin className="w-4 h-4 text-[#b8900a]" />
                  <p className="text-[13px] font-bold text-slate-800">线下面交</p>
                </div>
                <div className="space-y-2">
                  {handover.appointmentTime && (
                    <div className="bg-slate-50 rounded-xl px-3 py-2.5">
                      <p className="text-[11px] text-slate-400 mb-0.5">预约时间</p>
                      <p className="text-[13px] font-medium text-slate-800">
                        {new Date(handover.appointmentTime).toLocaleString('zh-CN', { month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                      </p>
                    </div>
                  )}
                  {handover.appointmentAddr && (
                    <div className="bg-slate-50 rounded-xl px-3 py-2.5">
                      <p className="text-[11px] text-slate-400 mb-0.5">面交地点</p>
                      <p className="text-[13px] font-medium text-slate-800">{handover.appointmentAddr}</p>
                    </div>
                  )}
                </div>

                {isCompleted ? (
                  <div className="flex items-center gap-2 p-3 bg-emerald-50 rounded-xl">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    <p className="text-[13px] font-bold text-emerald-700">面交已完成！</p>
                  </div>
                ) : !isOwner && handover.status === 'pending' && !handover.adopterCheckedIn && (
                  <div className="space-y-2">
                    <p className="text-[12px] text-slate-400">到达约定地点后，点击 GPS 到场确认（需在约定位置 500 米以内）</p>
                    {gpsError && <p className="text-[12px] text-rose-500 bg-rose-50 rounded-xl px-3 py-2">{gpsError}</p>}
                    <button
                      onClick={handleGpsCheckin}
                      disabled={checkingIn}
                      className="w-full py-3 rounded-2xl bg-[#fbbe30] text-slate-900 font-bold text-[14px] active:scale-[0.98] disabled:opacity-50 flex items-center justify-center gap-2"
                    >
                      {checkingIn ? <LoaderCircle className="w-4 h-4 animate-spin" /> : <MapPin className="w-4 h-4" />}
                      GPS 到场确认
                    </button>
                  </div>
                )}

                {handover.adopterCheckedIn && !isCompleted && isOwner && (
                  <div className="space-y-3">
                    <div className="p-3 bg-amber-50 rounded-xl">
                      <p className="text-[13px] font-bold text-amber-700">领养人已到场确认，请完成面交</p>
                    </div>
                    <p className="text-[12px] text-slate-500">可上传面交照片（选填）</p>
                    <div className="flex flex-wrap gap-2">
                      {adopterPhotos.map((src, i) => (
                        <div key={i} className="relative w-16 h-16 rounded-lg overflow-hidden bg-slate-100">
                          <img src={src} className="w-full h-full object-cover" />
                          <button onClick={() => setAdopterPhotos(prev => prev.filter((_, j) => j !== i))} className="absolute top-0.5 right-0.5 w-4 h-4 rounded-full bg-black/50 flex items-center justify-center">
                            <X className="w-2.5 h-2.5 text-white" />
                          </button>
                        </div>
                      ))}
                      {adopterPhotos.length < 4 && (
                        <label className="w-16 h-16 rounded-lg border-2 border-dashed border-slate-200 flex items-center justify-center cursor-pointer active:bg-slate-50">
                          <Camera className="w-5 h-5 text-slate-300" />
                          <input type="file" accept="image/*" multiple className="hidden" onChange={handleAdopterPhoto} />
                        </label>
                      )}
                    </div>
                    <button
                      onClick={handleComplete}
                      disabled={processing}
                      className="w-full py-3 rounded-2xl bg-[#fbbe30] text-slate-900 font-bold text-[14px] active:scale-[0.98] disabled:opacity-50 flex items-center justify-center gap-2"
                    >
                      {processing ? <LoaderCircle className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                      确认面交完成
                    </button>
                  </div>
                )}
              </div>
            )}
          </>
        ) : isOwner ? (
          /* ── 宠主发起交接表单 ── */
          <div className="bg-white rounded-2xl p-4 border border-slate-100 space-y-4">
            <p className="text-[13px] font-bold text-slate-800">发起交接</p>

            {/* 方式选择 */}
            <div>
              <p className="text-[12px] text-slate-500 mb-2">交接方式</p>
              <div className="flex gap-2">
                <button
                  onClick={() => setMethod('transport')}
                  className={cn('flex-1 py-2.5 rounded-xl text-[13px] font-medium border transition-colors',
                    method === 'transport' ? 'border-[#fbbe30] bg-[#fbbe30]/10 text-[#b8900a]' : 'border-slate-100 bg-slate-50 text-slate-500')}
                >
                  📦 安全运输
                </button>
                <button
                  onClick={() => setMethod('offline')}
                  className={cn('flex-1 py-2.5 rounded-xl text-[13px] font-medium border transition-colors',
                    method === 'offline' ? 'border-[#fbbe30] bg-[#fbbe30]/10 text-[#b8900a]' : 'border-slate-100 bg-slate-50 text-slate-500')}
                >
                  🤝 线下面交
                </button>
              </div>
            </div>

            {method === 'transport' ? (
              <div className="space-y-2">
                <label className="text-[12px] text-slate-500">快递单号</label>
                <input
                  value={trackingNo}
                  onChange={e => setTrackingNo(e.target.value)}
                  placeholder="请输入快递单号"
                  className="w-full bg-[#f8f7f5] rounded-xl px-3.5 py-3 text-[13px] text-slate-800 placeholder-slate-300 outline-none"
                />
              </div>
            ) : (
              <div className="space-y-3">
                <div className="space-y-1.5">
                  <label className="text-[12px] text-slate-500">预约时间</label>
                  <input
                    type="datetime-local"
                    value={apptTime}
                    onChange={e => setApptTime(e.target.value)}
                    className="w-full bg-[#f8f7f5] rounded-xl px-3.5 py-3 text-[13px] text-slate-800 outline-none"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-[12px] text-slate-500">面交地点</label>
                  <input
                    value={apptAddr}
                    onChange={e => setApptAddr(e.target.value)}
                    placeholder="请填写详细地址"
                    className="w-full bg-[#f8f7f5] rounded-xl px-3.5 py-3 text-[13px] text-slate-800 placeholder-slate-300 outline-none"
                  />
                </div>
              </div>
            )}

            {/* 宠主可选上传当前照片 */}
            <div className="space-y-2">
              <label className="text-[12px] text-slate-500">上传宠物当前照片（选填）</label>
              <div className="flex flex-wrap gap-2">
                {ownerPhotos.map((src, i) => (
                  <div key={i} className="relative w-16 h-16 rounded-lg overflow-hidden bg-slate-100">
                    <img src={src} className="w-full h-full object-cover" />
                    <button onClick={() => setOwnerPhotos(prev => prev.filter((_, j) => j !== i))} className="absolute top-0.5 right-0.5 w-4 h-4 rounded-full bg-black/50 flex items-center justify-center">
                      <X className="w-2.5 h-2.5 text-white" />
                    </button>
                  </div>
                ))}
                {ownerPhotos.length < 4 && (
                  <label className="w-16 h-16 rounded-lg border-2 border-dashed border-slate-200 flex items-center justify-center cursor-pointer active:bg-slate-50">
                    <Camera className="w-5 h-5 text-slate-300" />
                    <input type="file" accept="image/*" multiple className="hidden" onChange={handleOwnerPhoto} />
                  </label>
                )}
              </div>
            </div>

            <button
              onClick={handleCreateHandover}
              disabled={processing}
              className="w-full py-3 rounded-2xl bg-[#fbbe30] text-slate-900 font-bold text-[14px] active:scale-[0.98] disabled:opacity-50 flex items-center justify-center gap-2"
            >
              {processing ? <LoaderCircle className="w-4 h-4 animate-spin" /> : <Truck className="w-4 h-4" />}
              {method === 'transport' ? '确认发出' : '发起面交预约'}
            </button>
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center py-16 gap-3">
            <Truck className="w-10 h-10 text-slate-200" />
            <p className="text-sm text-slate-400">等待宠主安排交接</p>
          </div>
        )}

      </main>

      {toastNode}
    </div>
  );
}
