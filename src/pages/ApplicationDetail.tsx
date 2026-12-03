import { useState, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, Clock, XCircle, ChevronRight, MessageCircle, LoaderCircle, FileText, Truck, Camera } from 'lucide-react';
import { cn } from '../lib/utils';
import { api, ApplicationItem, ApplicationFormData } from '../lib/api';
import { useAuthStore } from '../stores/auth';
import { useToast } from '../components/Toast';

const STATUS_CONFIG = {
  pending:   { label: '审核中',   color: 'text-[#b8900a]',   bg: 'bg-[#fbbe30]/10', icon: Clock },
  approved:  { label: '已通过',   color: 'text-emerald-600', bg: 'bg-emerald-50',   icon: CheckCircle2 },
  rejected:  { label: '已拒绝',   color: 'text-rose-500',    bg: 'bg-rose-50',      icon: XCircle },
  cancelled: { label: '已撤销',   color: 'text-slate-400',   bg: 'bg-slate-100',    icon: XCircle },
  completed: { label: '领养完成', color: 'text-emerald-600', bg: 'bg-emerald-50',   icon: CheckCircle2 },
};

const HOUSING_LABEL: Record<string, string> = {
  owned:              '自有住房',
  rented_allowed:     '租房（允许养宠）',
  rented_not_allowed: '租房（不确定/不允许）',
};
const DAILY_TIME_LABEL: Record<string, string> = {
  '<2h': '不足 2 小时', '2-4h': '2 – 4 小时', '4h+': '4 小时以上',
};

export default function ApplicationDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { show: showToast, node: toastNode } = useToast();
  const myId = useAuthStore(s => s.user?.id);
  const [appl, setAppl] = useState<ApplicationItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [cancelling, setCancelling] = useState(false);
  const [showCancel, setShowCancel] = useState(false);

  useEffect(() => {
    api.applications.get(Number(id))
      .then(setAppl)
      .catch(() => showToast('加载失败', 'error'))
      .finally(() => setLoading(false));
  }, [id]);

  const handleCancel = async () => {
    if (cancelling || !appl) return;
    setCancelling(true);
    try {
      const updated = await api.applications.cancel(appl.id);
      setAppl(prev => prev ? { ...prev, status: updated.status } : prev);
      setShowCancel(false);
      showToast('申请已撤销', 'success');
    } catch {
      showToast('撤销失败', 'error');
    } finally {
      setCancelling(false);
    }
  };

  if (loading) {
    return (
      <div className="flex flex-col h-full bg-[#f8f7f5]">
        <header className="shrink-0 flex items-center px-2 py-3 bg-white border-b border-slate-100">
          <button onClick={() => navigate(-1)} className="flex size-10 items-center justify-center"><ArrowLeft className="w-6 h-6" /></button>
          <h2 className="text-lg font-bold text-slate-900 flex-1 text-center pr-10">申请详情</h2>
        </header>
        <div className="flex-1 flex items-center justify-center">
          <LoaderCircle className="w-6 h-6 text-[#fbbe30] animate-spin" />
        </div>
      </div>
    );
  }

  if (!appl) return null;

  const isMyApplication = myId === appl.userId; // 只有申请人本人才能撤销
  const isOwner = myId === appl.pet.user.id;    // 宠主看到的是只读视图

  const cfg = STATUS_CONFIG[appl.status] ?? STATUS_CONFIG.pending;
  const StatusIcon = cfg.icon;
  const fd = appl.formData as ApplicationFormData | null;

  // 流程进度节点
  const steps = [
    { key: 'apply',     label: '提交申请',   done: true },
    { key: 'review',    label: '宠主审核',   done: ['approved', 'completed'].includes(appl.status) },
    { key: 'agreement', label: '签署协议',   done: appl.agreement?.status === 'completed' },
    { key: 'handover',  label: '完成交接',   done: appl.handover?.status === 'completed' },
    { key: 'followup',  label: '领养回访',   done: (appl.followups?.filter(f => f.status === 'submitted').length ?? 0) >= 3 },
  ];

  return (
    <div className="flex flex-col h-full bg-[#f8f7f5]">
      <header className="shrink-0 flex items-center px-2 py-3 bg-white border-b border-slate-100">
        <button onClick={() => navigate(-1)} className="flex size-10 items-center justify-center active:scale-95">
          <ArrowLeft className="w-6 h-6" />
        </button>
        <h2 className="text-lg font-bold text-slate-900 flex-1 text-center pr-10">申请详情</h2>
      </header>

      <main className="flex-1 overflow-y-auto pb-6 space-y-3 px-4 py-4">

        {/* 状态卡 */}
        <div className="bg-white rounded-2xl p-4 border border-slate-100">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-xl overflow-hidden shrink-0 bg-slate-100">
              {appl.pet.images[0]
                ? <img src={appl.pet.images[0]} alt={appl.pet.name} className="w-full h-full object-cover" />
                : <div className="w-full h-full flex items-center justify-center text-xl">🐾</div>}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-[14px] font-bold text-slate-800">{appl.pet.name}</p>
              <p className="text-[11px] text-slate-400">{appl.pet.category} · {appl.pet.age}</p>
            </div>
            <span className={cn('flex items-center gap-1 text-[12px] font-bold px-2.5 py-1 rounded-full shrink-0', cfg.color, cfg.bg)}>
              <StatusIcon className="w-3.5 h-3.5" />
              {cfg.label}
            </span>
            {/* 申请人可随时联系宠主，宠主视角不重复显示 */}
            {isMyApplication && (
              <button
                onClick={() => navigate(`/chat/${appl.pet.user.id}?petId=${appl.petId}&petName=${encodeURIComponent(appl.pet.name)}`)}
                className="shrink-0 size-9 rounded-full bg-[#fbbe30]/10 flex items-center justify-center text-[#b8900a] active:scale-90 transition-transform"
                title="联系宠主"
              >
                <MessageCircle className="w-4 h-4" />
              </button>
            )}
          </div>
          {appl.status === 'rejected' && appl.reason && (
            <div className="mt-3 px-3 py-2 bg-rose-50 rounded-xl">
              <p className="text-[12px] text-rose-500"><span className="font-medium">拒绝原因：</span>{appl.reason}</p>
            </div>
          )}
          <p className="text-[10px] text-slate-300 mt-3 text-right">
            申请时间 {new Date(appl.createdAt).toLocaleDateString('zh-CN')}
          </p>
        </div>

        {/* 进度条 */}
        {['approved', 'completed'].includes(appl.status) && (
          <div className="bg-white rounded-2xl p-4 border border-slate-100">
            <p className="text-[12px] font-bold text-slate-500 mb-4">领养进度</p>
            <div className="flex items-center">
              {steps.map((step, i) => (
                <div key={step.key} className="flex-1 flex flex-col items-center">
                  <div className="flex items-center w-full">
                    {i > 0 && <div className={cn('flex-1 h-0.5', step.done ? 'bg-[#fbbe30]' : 'bg-slate-100')} />}
                    <div className={cn('w-6 h-6 rounded-full flex items-center justify-center shrink-0',
                      step.done ? 'bg-[#fbbe30]' : 'bg-slate-100')}>
                      {step.done
                        ? <CheckCircle2 className="w-4 h-4 text-slate-900" />
                        : <div className="w-2 h-2 rounded-full bg-slate-300" />}
                    </div>
                    {i < steps.length - 1 && <div className={cn('flex-1 h-0.5', steps[i + 1]?.done ? 'bg-[#fbbe30]' : 'bg-slate-100')} />}
                  </div>
                  <p className={cn('text-[9px] mt-1.5 text-center', step.done ? 'text-[#b8900a] font-bold' : 'text-slate-300')}>{step.label}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 宠主只读提示 */}
        {isOwner && !isMyApplication && (
          <div className="bg-amber-50 rounded-2xl px-4 py-3 flex items-center gap-2">
            <span className="text-amber-500 text-sm">👀</span>
            <p className="text-[12px] text-amber-700">您正在查看此申请（宠主视角），操作请前往「收到的申请」</p>
          </div>
        )}

        {/* 快捷操作 — 只对申请人展示 */}
        {isMyApplication && appl.status === 'approved' && (
          <div className="flex flex-col gap-2">
            {/* 协议 */}
            {!appl.agreement && (
              <div className="bg-white rounded-2xl p-4 border border-slate-100 flex items-center gap-3">
                <div className="w-9 h-9 rounded-full bg-amber-50 flex items-center justify-center shrink-0">
                  <FileText className="w-4.5 h-4.5 text-amber-500" />
                </div>
                <div className="flex-1">
                  <p className="text-[13px] font-bold text-slate-800">等待宠主发起协议</p>
                  <p className="text-[11px] text-slate-400 mt-0.5">宠主审核通过后将向您发起电子协议</p>
                </div>
              </div>
            )}
            {appl.agreement?.status === 'pending' && (
              <button
                onClick={() => navigate(`/agreement/${appl.id}`)}
                className="w-full bg-[#fbbe30] rounded-2xl p-4 flex items-center gap-3 active:scale-[0.98]"
              >
                <FileText className="w-5 h-5 text-slate-900 shrink-0" />
                <div className="flex-1 text-left">
                  <p className="text-[13px] font-bold text-slate-900">待签署领养协议</p>
                  <p className="text-[11px] text-slate-700 mt-0.5">请查看并签署协议</p>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-700 shrink-0" />
              </button>
            )}
            {appl.agreement?.status === 'adopter_signed' && (
              <div className="bg-white rounded-2xl p-4 border border-slate-100 flex items-center gap-3">
                <FileText className="w-5 h-5 text-slate-400 shrink-0" />
                <div className="flex-1">
                  <p className="text-[13px] font-bold text-slate-800">已签署，等待宠主确认</p>
                  <p className="text-[11px] text-slate-400 mt-0.5">宠主签署后协议即生效</p>
                </div>
              </div>
            )}
            {appl.agreement?.status === 'completed' && !appl.handover && (
              <div className="bg-white rounded-2xl p-4 border border-slate-100 flex items-center gap-3">
                <Truck className="w-5 h-5 text-slate-400 shrink-0" />
                <div className="flex-1">
                  <p className="text-[13px] font-bold text-slate-800">协议已完成，等待宠主安排交接</p>
                  <p className="text-[11px] text-slate-400 mt-0.5">宠主将发起交接流程</p>
                </div>
              </div>
            )}
            {appl.handover && appl.handover.status !== 'completed' && (
              <button
                onClick={() => navigate(`/handover/${appl.id}`)}
                className="w-full bg-white rounded-2xl p-4 border border-slate-100 flex items-center gap-3 active:bg-slate-50"
              >
                <Truck className="w-5 h-5 text-[#b8900a] shrink-0" />
                <div className="flex-1 text-left">
                  <p className="text-[13px] font-bold text-slate-800">交接进行中</p>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    {appl.handover.method === 'transport' ? '宠物运输中，点击查看详情' : '线下面交，点击确认到场'}
                  </p>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-300 shrink-0" />
              </button>
            )}
          </div>
        )}

        {/* 回访入口 — 只对申请人展示 */}
        {isMyApplication && appl.status === 'completed' && (appl.followups?.some(f => f.status === 'pending') ?? false) && (
          <button
            onClick={() => navigate(`/followup/${appl.id}`)}
            className="w-full bg-[#fbbe30]/10 border border-[#fbbe30]/30 rounded-2xl p-4 flex items-center gap-3 active:scale-[0.98]"
          >
            <Camera className="w-5 h-5 text-[#b8900a] shrink-0" />
            <div className="flex-1 text-left">
              <p className="text-[13px] font-bold text-[#b8900a]">待提交回访记录</p>
              <p className="text-[11px] text-slate-500 mt-0.5">上传照片，让宠主看到宠物近况</p>
            </div>
            <ChevronRight className="w-4 h-4 text-[#b8900a] shrink-0" />
          </button>
        )}


        {/* 申请表单内容 */}
        {fd && (
          <div className="bg-white rounded-2xl p-4 border border-slate-100">
            <p className="text-[12px] font-bold text-slate-400 mb-3">我的申请信息</p>
            <div className="space-y-3">
              <FormRow label="姓名" value={fd.name} />
              <FormRow label="联系电话" value={fd.phone} />
              <FormRow label="居住城市" value={fd.city} />
              <FormRow label="住房情况" value={HOUSING_LABEL[fd.housing] ?? fd.housing} />
              {fd.familyMembers && <FormRow label="家庭成员" value={fd.familyMembers} />}
              <FormRow label="每日陪伴时间" value={DAILY_TIME_LABEL[fd.dailyTime] ?? fd.dailyTime} />
              <FormRow label="养宠经验" value={fd.hasPetExp ? '有经验' : '第一次养'} />
              <FormRow label="搬家后继续养" value={fd.willKeepAfterMove === 'yes' ? '会继续养' : '不确定'} />
              <div>
                <p className="text-[11px] text-slate-400 mb-1">领养原因</p>
                <p className="text-[13px] text-slate-700 leading-relaxed whitespace-pre-wrap">{fd.reason}</p>
              </div>
            </div>
          </div>
        )}

        {/* 撤销 — 仅申请人自己可以撤销 */}
        {isMyApplication && appl.status === 'pending' && (
          <button
            onClick={() => setShowCancel(true)}
            className="w-full py-3 rounded-2xl bg-white border border-slate-100 text-[13px] text-slate-400 font-medium active:bg-slate-50"
          >
            撤销申请
          </button>
        )}

      </main>

      {/* 撤销确认弹窗 */}
      {showCancel && (
        <div className="fixed inset-0 z-50 flex items-center justify-center px-8">
          <div className="absolute inset-0 bg-black/40" onClick={() => setShowCancel(false)} />
          <div className="relative bg-white rounded-2xl w-full max-w-xs overflow-hidden shadow-xl">
            <div className="px-6 pt-6 pb-4 text-center">
              <div className="w-12 h-12 rounded-full bg-slate-100 flex items-center justify-center mx-auto mb-3 text-2xl">📋</div>
              <h3 className="text-base font-bold text-slate-900 mb-1">撤销申请</h3>
              <p className="text-sm text-slate-500">确定撤销对「{appl.pet.name}」的领养申请吗？</p>
            </div>
            <div className="flex border-t border-slate-100">
              <button onClick={() => setShowCancel(false)} className="flex-1 py-3.5 text-sm text-slate-500 font-medium border-r border-slate-100 active:bg-slate-50">取消</button>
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

function FormRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-4">
      <p className="text-[11px] text-slate-400 shrink-0">{label}</p>
      <p className="text-[12px] text-slate-700 text-right">{value}</p>
    </div>
  );
}
