import { useState, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, XCircle, MessageCircle, LoaderCircle, FileText, Truck } from 'lucide-react';
import { cn } from '../lib/utils';
import { api, ApplicationItem, ApplicationFormData } from '../lib/api';
import { useToast } from '../components/Toast';

const HOUSING_LABEL: Record<string, string> = {
  owned:              '自有住房',
  rented_allowed:     '租房（允许养宠）',
  rented_not_allowed: '租房（不确定/不允许）',
};
const DAILY_TIME_LABEL: Record<string, string> = {
  '<2h': '不足 2 小时', '2-4h': '2 – 4 小时', '4h+': '4 小时以上',
};

export default function IncomingApplicationDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { show: showToast, node: toastNode } = useToast();

  const [appl, setAppl] = useState<ApplicationItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [rejectReason, setRejectReason] = useState('');
  const [showRejectModal, setShowRejectModal] = useState(false);
  const [showApproveConfirm, setShowApproveConfirm] = useState(false);
  const [showApproveResult, setShowApproveResult] = useState(false);
  const [showRejectResult, setShowRejectResult] = useState(false);
  const [processing, setProcessing] = useState(false);

  useEffect(() => {
    api.applications.get(Number(id))
      .then(setAppl)
      .catch(() => showToast('加载失败', 'error'))
      .finally(() => setLoading(false));
  }, [id]);

  const handleApprove = async () => {
    if (!appl || processing) return;
    setProcessing(true);
    setShowApproveConfirm(false);
    try {
      const updated = await api.applications.approve(appl.id);
      setAppl(prev => prev ? { ...prev, status: updated.status } : prev);
      setShowApproveResult(true);
    } catch (e: any) {
      showToast(e?.response?.data?.error ?? '操作失败', 'error');
    } finally {
      setProcessing(false);
    }
  };

  const handleReject = async () => {
    if (!appl || processing) return;
    setProcessing(true);
    try {
      const updated = await api.applications.reject(appl.id, rejectReason || undefined);
      setAppl(prev => prev ? { ...prev, status: updated.status, reason: updated.reason } : prev);
      setShowRejectModal(false);
      setShowRejectResult(true);
    } catch (e: any) {
      showToast(e?.response?.data?.error ?? '操作失败', 'error');
    } finally {
      setProcessing(false);
    }
  };

  const handleInitAgreement = async () => {
    if (!appl || processing) return;
    setProcessing(true);
    try {
      await api.applications.createAgreement(appl.id);
      const updated = await api.applications.get(appl.id);
      setAppl(updated);
      showToast('协议已发起，等待领养人签署', 'success');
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
          <h2 className="text-lg font-bold text-slate-900 flex-1 text-center pr-10">申请详情</h2>
        </header>
        <div className="flex-1 flex items-center justify-center">
          <LoaderCircle className="w-6 h-6 text-[#fbbe30] animate-spin" />
        </div>
      </div>
    );
  }

  if (!appl) return null;

  const fd = appl.formData as ApplicationFormData | null;
  const applicant = appl.user;

  return (
    <div className="flex flex-col h-full bg-[#f8f7f5]">
      <header className="shrink-0 flex items-center px-2 py-3 bg-white border-b border-slate-100">
        <button onClick={() => navigate(-1)} className="flex size-10 items-center justify-center active:scale-95">
          <ArrowLeft className="w-6 h-6" />
        </button>
        <h2 className="text-lg font-bold text-slate-900 flex-1 text-center pr-10">申请详情</h2>
      </header>

      <main className="flex-1 overflow-y-auto pb-32 space-y-3 px-4 py-4">

        {/* 申请人信息 */}
        <div className="bg-white rounded-2xl p-4 border border-slate-100">
          <div className="flex items-center gap-3 mb-3">
            <div className="w-10 h-10 rounded-full bg-slate-100 overflow-hidden shrink-0 flex items-center justify-center text-lg">
              {applicant?.avatar ? <img src={applicant.avatar} className="w-full h-full object-cover" /> : '👤'}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-[14px] font-bold text-slate-800">{applicant?.nickname ?? '用户'}</p>
              <p className="text-[11px] text-slate-400">申请时间 {new Date(appl.createdAt).toLocaleDateString('zh-CN')}</p>
            </div>
            <span className={cn(
              'text-[11px] font-bold px-2.5 py-1 rounded-full shrink-0',
              appl.status === 'pending'   ? 'bg-[#fbbe30]/10 text-[#b8900a]' :
              appl.status === 'approved'  ? 'bg-emerald-50 text-emerald-600' :
              appl.status === 'completed' ? 'bg-emerald-50 text-emerald-600' :
              'bg-rose-50 text-rose-500'
            )}>
              {appl.status === 'pending' ? '待审核' : appl.status === 'approved' ? '已通过' : appl.status === 'completed' ? '已完成' : '已拒绝'}
            </span>
            <button
              onClick={() => navigate(`/chat/${appl.userId}?petId=${appl.petId}&petName=${encodeURIComponent(appl.pet.name)}`)}
              className="shrink-0 size-9 rounded-full bg-[#fbbe30]/10 flex items-center justify-center text-[#b8900a] active:scale-90 transition-transform"
              title="去聊聊"
            >
              <MessageCircle className="w-4 h-4" />
            </button>
          </div>

          {/* 宠物 */}
          <div className="flex items-center gap-2 p-2.5 bg-[#f8f7f5] rounded-xl">
            <div className="w-9 h-9 rounded-lg overflow-hidden shrink-0 bg-slate-100">
              {appl.pet.images[0]
                ? <img src={appl.pet.images[0]} alt={appl.pet.name} className="w-full h-full object-cover" />
                : <div className="w-full h-full flex items-center justify-center text-sm">🐾</div>}
            </div>
            <div>
              <p className="text-[12px] font-bold text-slate-700">{appl.pet.name}</p>
              <p className="text-[10px] text-slate-400">{appl.pet.category} · {appl.pet.age}</p>
            </div>
          </div>
        </div>

        {/* 协议/交接状态（审核通过后） */}
        {appl.status === 'approved' && (
          <div className="bg-white rounded-2xl p-4 border border-slate-100 space-y-3">
            <p className="text-[12px] font-bold text-slate-400">后续流程</p>

            {/* 协议 */}
            {!appl.agreement && (
              <button
                onClick={handleInitAgreement}
                disabled={processing}
                className="w-full flex items-center gap-3 p-3 bg-[#fbbe30] rounded-xl active:scale-[0.98] disabled:opacity-50"
              >
                {processing ? <LoaderCircle className="w-4 h-4 text-slate-900 animate-spin shrink-0" /> : <FileText className="w-4 h-4 text-slate-900 shrink-0" />}
                <p className="text-[13px] font-bold text-slate-900">发起电子协议</p>
              </button>
            )}
            {appl.agreement?.status === 'pending' && (
              <div className="flex items-center gap-2 p-3 bg-amber-50 rounded-xl">
                <FileText className="w-4 h-4 text-amber-500 shrink-0" />
                <p className="text-[12px] text-amber-700">等待领养人签署协议…</p>
              </div>
            )}
            {appl.agreement?.status === 'adopter_signed' && (
              <button
                onClick={() => navigate(`/agreement/${appl.id}`)}
                className="w-full flex items-center gap-3 p-3 bg-[#fbbe30] rounded-xl active:scale-[0.98]"
              >
                <FileText className="w-4 h-4 text-slate-900 shrink-0" />
                <p className="text-[13px] font-bold text-slate-900">领养人已签署，请确认签字</p>
              </button>
            )}
            {appl.agreement?.status === 'completed' && !appl.handover && (
              <button
                onClick={() => navigate(`/handover/${appl.id}?role=owner`)}
                className="w-full flex items-center gap-3 p-3 bg-[#fbbe30] rounded-xl active:scale-[0.98]"
              >
                <Truck className="w-4 h-4 text-slate-900 shrink-0" />
                <p className="text-[13px] font-bold text-slate-900">协议完成，发起交接</p>
              </button>
            )}
            {appl.handover && (
              <button
                onClick={() => navigate(`/handover/${appl.id}?role=owner`)}
                className="w-full flex items-center gap-3 p-3 bg-white border border-slate-100 rounded-xl active:bg-slate-50"
              >
                <Truck className="w-4 h-4 text-slate-400 shrink-0" />
                <p className="text-[13px] text-slate-700">
                  交接状态：{
                    appl.handover.status === 'sent'             ? '已发出，等待领养人确认' :
                    appl.handover.status === 'adopter_confirmed'? '领养人已到场，等待完成' :
                    appl.handover.status === 'pending'          ? '已预约，等待面交' :
                    '已完成'
                  }
                </p>
              </button>
            )}

          </div>
        )}

        {/* 申请表单信息 */}
        {fd ? (
          <div className="bg-white rounded-2xl p-4 border border-slate-100">
            <p className="text-[12px] font-bold text-slate-400 mb-3">申请人填写信息</p>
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
        ) : appl.message ? (
          <div className="bg-white rounded-2xl p-4 border border-slate-100">
            <p className="text-[12px] font-bold text-slate-400 mb-2">申请留言</p>
            <p className="text-[13px] text-slate-700 leading-relaxed">{appl.message}</p>
          </div>
        ) : null}

      </main>

      {/* 底部审核操作（仅待审核时显示） */}
      {appl.status === 'pending' && (
        <div className="absolute bottom-0 left-0 right-0 px-4 pt-3 pb-6 bg-white border-t border-slate-100 flex gap-3">
          <button
            onClick={() => setShowRejectModal(true)}
            disabled={processing}
            className="flex-1 h-12 rounded-2xl bg-slate-100 text-slate-600 font-bold text-[14px] active:scale-[0.98] disabled:opacity-50 flex items-center justify-center gap-1.5"
          >
            <XCircle className="w-4 h-4" /> 拒绝
          </button>
          <button
            onClick={() => setShowApproveConfirm(true)}
            disabled={processing}
            className="flex-1 h-12 rounded-2xl bg-[#fbbe30] text-slate-900 font-bold text-[14px] active:scale-[0.98] disabled:opacity-50 flex items-center justify-center gap-1.5"
          >
            {processing ? <LoaderCircle className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
            通过申请
          </button>
        </div>
      )}

      {/* 通过申请 — 确认弹窗 */}
      {showApproveConfirm && appl && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-6 bg-black/40">
          <div className="bg-white w-full max-w-[320px] rounded-3xl p-6 shadow-2xl text-center">
            <div className="size-14 mx-auto rounded-full bg-[#fbbe30]/15 flex items-center justify-center mb-4 text-2xl">🐾</div>
            <h3 className="text-[16px] font-bold text-slate-900 mb-1">确认通过申请？</h3>
            <p className="text-[12px] text-slate-400 leading-relaxed mb-5">
              通过后将进入协议签署流程，<br />其他申请人将自动收到拒绝通知。
            </p>
            <div className="flex gap-3">
              <button onClick={() => setShowApproveConfirm(false)} className="flex-1 h-11 rounded-xl bg-slate-100 text-slate-600 font-bold active:bg-slate-200 text-[14px]">再想想</button>
              <button
                onClick={handleApprove}
                disabled={processing}
                className="flex-1 h-11 rounded-xl bg-[#fbbe30] text-slate-900 font-bold active:scale-[0.97] disabled:opacity-50 flex items-center justify-center gap-1.5 text-[14px]"
              >
                {processing ? <LoaderCircle className="w-4 h-4 animate-spin" /> : '确认通过'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 通过申请 — 成功结果弹窗 */}
      {showApproveResult && appl && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-6 bg-black/40 backdrop-blur-sm">
          <div className="bg-white w-full max-w-[320px] rounded-3xl p-7 shadow-2xl text-center">
            <div className="size-16 mx-auto rounded-full bg-emerald-50 flex items-center justify-center mb-4">
              <CheckCircle2 className="w-9 h-9 text-emerald-500" />
            </div>
            <h3 className="text-[17px] font-bold text-slate-900 mb-1">已通过申请 🎉</h3>
            <p className="text-[12px] text-slate-400 leading-relaxed">
              {appl.user?.nickname ?? '领养人'} 已收到通知。<br />
              下一步请发起电子协议，完成签署后再安排交接。
            </p>
            <button
              onClick={() => setShowApproveResult(false)}
              className="mt-5 w-full h-11 rounded-xl bg-[#fbbe30] text-slate-900 font-bold text-[14px] active:scale-[0.97]"
            >
              好的，去发起协议
            </button>
          </div>
        </div>
      )}

      {/* 拒绝申请 — 输入原因弹窗 */}
      {showRejectModal && (
        <div className="fixed inset-0 z-50 flex items-end justify-center">
          <div className="absolute inset-0 bg-black/40" onClick={() => setShowRejectModal(false)} />
          <div className="relative bg-white rounded-t-3xl w-full max-w-lg p-6 pb-8 shadow-2xl">
            <h3 className="text-base font-bold text-slate-900 mb-1">拒绝申请</h3>
            <p className="text-[12px] text-slate-400 mb-3">填写拒绝原因（选填），对方会看到</p>
            <textarea
              value={rejectReason}
              onChange={e => setRejectReason(e.target.value)}
              placeholder="例如：希望为宠物寻找有养宠经验的家庭，感谢您的关注…"
              className="w-full bg-[#f8f7f5] rounded-xl px-3.5 py-3 text-[13px] text-slate-800 placeholder-slate-300 outline-none resize-none min-h-[80px] mb-4"
            />
            <div className="flex gap-3">
              <button onClick={() => setShowRejectModal(false)} className="flex-1 h-11 rounded-xl bg-slate-100 text-slate-600 font-bold active:bg-slate-200">取消</button>
              <button
                onClick={handleReject}
                disabled={processing}
                className="flex-1 h-11 rounded-xl bg-rose-500 text-white font-bold active:bg-rose-600 disabled:opacity-50 flex items-center justify-center gap-1.5"
              >
                {processing ? <LoaderCircle className="w-4 h-4 animate-spin" /> : '确认拒绝'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 拒绝申请 — 成功结果弹窗 */}
      {showRejectResult && appl && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-6 bg-black/40 backdrop-blur-sm">
          <div className="bg-white w-full max-w-[320px] rounded-3xl p-7 shadow-2xl text-center">
            <div className="size-16 mx-auto rounded-full bg-slate-100 flex items-center justify-center mb-4 text-3xl">💌</div>
            <h3 className="text-[17px] font-bold text-slate-900 mb-1">已发送拒绝通知</h3>
            <p className="text-[12px] text-slate-400 leading-relaxed">
              {appl.user?.nickname ?? '领养人'} 已收到通知。<br />
              {rejectReason ? '您填写的原因也一并发送给了对方。' : '继续等待其他合适的领养人吧！'}
            </p>
            <button
              onClick={() => { setShowRejectResult(false); navigate(-1); }}
              className="mt-5 w-full h-11 rounded-xl bg-slate-100 text-slate-700 font-bold text-[14px] active:scale-[0.97]"
            >
              返回申请列表
            </button>
          </div>
        </div>
      )}

      {toastNode}
    </div>
  );
}

function FormRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-4 py-1 border-b border-slate-50 last:border-0">
      <p className="text-[11px] text-slate-400 shrink-0">{label}</p>
      <p className="text-[12px] text-slate-700 text-right">{value}</p>
    </div>
  );
}
