import { useState } from 'react';
import { ArrowLeft, Check, X, Headphones, Star, Filter, Heart, Zap, Crown } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { cn } from '../lib/utils';

const IS_VIP = true; // mock: current user is vip

const BENEFITS = [
  {
    icon: Zap,
    title: '申请优先审核',
    desc: '您的领养申请排在普通用户前面，更快获得回复',
    free: false,
    vip: true,
  },
  {
    icon: Filter,
    title: '高级筛选',
    desc: '按疫苗、绝育、品种纯度等更多维度精准找宠物',
    free: false,
    vip: true,
  },
  {
    icon: Heart,
    title: '无限收藏与申请',
    desc: '普通用户每月限 5 次申请，黄金会员无上限',
    free: false,
    vip: true,
  },
  {
    icon: Headphones,
    title: '专属人工客服',
    desc: '1对1解答领养问题，优先处理纠纷与售后',
    free: false,
    vip: true,
  },
  {
    icon: Star,
    title: '基础浏览与申请',
    desc: '浏览宠物信息，每月最多提交 5 次领养申请',
    free: true,
    vip: true,
  },
];

const PLANS = [
  { id: 'month',   label: '月卡',  price: 18,  per: '/ 月', tag: null,   desc: '¥18/月' },
  { id: 'quarter', label: '季卡',  price: 45,  per: '/ 季', tag: '省18元', desc: '¥15/月' },
  { id: 'year',    label: '年卡',  price: 128, per: '/ 年', tag: '最划算', desc: '¥10.7/月' },
];

export default function MemberService() {
  const navigate = useNavigate();
  const [plan, setPlan] = useState('year');
  const [showPayDialog, setShowPayDialog] = useState(false);

  const selectedPlan = PLANS.find(p => p.id === plan)!;

  return (
    <div className="flex flex-col h-full bg-[#f8f7f5]">
      {/* Header */}
      <header className="shrink-0 flex items-center px-4 py-3 bg-white border-b border-slate-100">
        <button onClick={() => navigate(-1)} className="flex size-8 items-center justify-center active:scale-95 transition-transform -ml-2 mr-1">
          <ArrowLeft className="w-5 h-5" />
        </button>
        <h2 className="text-lg font-bold text-slate-900">会员服务</h2>
      </header>

      <main className="flex-1 overflow-y-auto">
        {/* Hero */}
        <div className="relative bg-gradient-to-br from-[#2c2c2c] to-[#1a1a1a] px-6 pt-8 pb-10 overflow-hidden">
          {/* Decorative glow */}
          <div className="absolute top-0 right-0 w-48 h-48 bg-[#fbbe30]/20 rounded-full blur-3xl pointer-events-none" />
          <div className="absolute bottom-0 left-0 w-32 h-32 bg-[#fbbe30]/10 rounded-full blur-2xl pointer-events-none" />

          <div className="relative z-10 flex items-center gap-4">
            <div className="w-16 h-16 rounded-full bg-[#fbbe30]/20 flex items-center justify-center ring-2 ring-[#fbbe30]/40">
              <span className="text-2xl">👑</span>
            </div>
            <div>
              <div className="flex items-center gap-2 mb-1">
                <span className="text-white text-lg font-bold">黄金会员</span>
                {IS_VIP && (
                  <span className="text-[10px] font-bold px-2 py-0.5 bg-[#fbbe30] text-slate-900 rounded-full">当前身份</span>
                )}
              </div>
              {IS_VIP
                ? <p className="text-[12px] text-white/50">有效期至 2024-12-31</p>
                : <p className="text-[12px] text-white/50">解锁专属权益，加速找到毛孩子</p>
              }
            </div>
          </div>

          {/* Stats row for VIP */}
          {IS_VIP && (
            <div className="relative z-10 mt-6 grid grid-cols-3 gap-2">
              {[
                { num: '∞', label: '可申请次数' },
                { num: '优先', label: '审核排序' },
                { num: '1对1', label: '专属客服' },
              ].map(s => (
                <div key={s.label} className="bg-white/5 rounded-xl py-3 text-center">
                  <p className="text-[#fbbe30] text-base font-bold">{s.num}</p>
                  <p className="text-white/40 text-[10px] mt-0.5">{s.label}</p>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Benefits comparison */}
        <div className="px-4 pt-5 pb-2">
          <h3 className="text-[14px] font-bold text-slate-900 mb-3">权益对比</h3>
          <div className="bg-white rounded-2xl border border-slate-100 overflow-hidden">
            {/* Column headers */}
            <div className="grid grid-cols-[1fr_56px_56px] border-b border-slate-100 px-4 py-2.5">
              <div />
              <div className="text-center text-[11px] text-slate-400 font-medium">普通</div>
              <div className="text-center text-[11px] text-[#b8900a] font-bold">黄金</div>
            </div>
            {BENEFITS.map((b, i) => (
              <div key={b.title} className={cn('grid grid-cols-[1fr_56px_56px] px-4 py-3 items-center', i < BENEFITS.length - 1 && 'border-b border-slate-50')}>
                <div className="flex items-start gap-2.5 pr-2">
                  <div className="w-7 h-7 rounded-lg bg-[#fbbe30]/10 flex items-center justify-center shrink-0 mt-0.5">
                    <b.icon className="w-3.5 h-3.5 text-[#b8900a]" />
                  </div>
                  <div>
                    <p className="text-[13px] font-semibold text-slate-800">{b.title}</p>
                    <p className="text-[11px] text-slate-400 leading-snug mt-0.5">{b.desc}</p>
                  </div>
                </div>
                <div className="flex justify-center">
                  {b.free
                    ? <Check className="w-4 h-4 text-slate-400" />
                    : <X className="w-4 h-4 text-slate-200" />
                  }
                </div>
                <div className="flex justify-center">
                  <Check className="w-4 h-4 text-[#fbbe30]" />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Pricing — only show if not VIP */}
        {!IS_VIP && (
          <div className="px-4 pt-4 pb-6">
            <h3 className="text-[14px] font-bold text-slate-900 mb-3">选择套餐</h3>
            <div className="grid grid-cols-3 gap-2 mb-4">
              {PLANS.map(p => (
                <button
                  key={p.id}
                  onClick={() => setPlan(p.id)}
                  className={cn(
                    'relative rounded-2xl p-3 text-center border-2 transition-all active:scale-95',
                    plan === p.id ? 'border-[#fbbe30] bg-[#fbbe30]/5' : 'border-slate-100 bg-white'
                  )}
                >
                  {p.tag && (
                    <div className="absolute -top-2 left-1/2 -translate-x-1/2 px-2 py-0.5 bg-[#fbbe30] text-slate-900 text-[9px] font-bold rounded-full whitespace-nowrap">
                      {p.tag}
                    </div>
                  )}
                  <p className="text-[13px] font-bold text-slate-800 mt-1">{p.label}</p>
                  <p className={cn('text-xl font-bold mt-1', plan === p.id ? 'text-[#b8900a]' : 'text-slate-700')}>¥{p.price}</p>
                  <p className="text-[10px] text-slate-400">{p.per}</p>
                  <p className="text-[10px] text-slate-400 mt-0.5">{p.desc}</p>
                </button>
              ))}
            </div>
            <button
              onClick={() => setShowPayDialog(true)}
              className="w-full h-12 rounded-2xl bg-gradient-to-r from-[#fbbe30] to-[#f0a500] text-slate-900 font-bold text-[15px] shadow-sm active:scale-[0.98] transition-transform"
            >
              立即开通 · {selectedPlan.label} ¥{selectedPlan.price}
            </button>
            <p className="text-center text-[11px] text-slate-300 mt-2">开通即视为同意《会员服务协议》</p>
          </div>
        )}

        {/* Renew for VIP */}
        {IS_VIP && (
          <div className="px-4 pt-2 pb-8">
            <h3 className="text-[14px] font-bold text-slate-900 mb-3">续费套餐</h3>
            <div className="grid grid-cols-3 gap-2 mb-4">
              {PLANS.map(p => (
                <button
                  key={p.id}
                  onClick={() => setPlan(p.id)}
                  className={cn(
                    'relative rounded-2xl p-3 text-center border-2 transition-all active:scale-95',
                    plan === p.id ? 'border-[#fbbe30] bg-[#fbbe30]/5' : 'border-slate-100 bg-white'
                  )}
                >
                  {p.tag && (
                    <div className="absolute -top-2 left-1/2 -translate-x-1/2 px-2 py-0.5 bg-[#fbbe30] text-slate-900 text-[9px] font-bold rounded-full whitespace-nowrap">
                      {p.tag}
                    </div>
                  )}
                  <p className="text-[13px] font-bold text-slate-800 mt-1">{p.label}</p>
                  <p className={cn('text-xl font-bold mt-1', plan === p.id ? 'text-[#b8900a]' : 'text-slate-700')}>¥{p.price}</p>
                  <p className="text-[10px] text-slate-400">{p.per}</p>
                  <p className="text-[10px] text-slate-400 mt-0.5">{p.desc}</p>
                </button>
              ))}
            </div>
            <button
              onClick={() => setShowPayDialog(true)}
              className="w-full h-12 rounded-2xl bg-gradient-to-r from-[#fbbe30] to-[#f0a500] text-slate-900 font-bold text-[15px] shadow-sm active:scale-[0.98] transition-transform"
            >
              续费 · {selectedPlan.label} ¥{selectedPlan.price}
            </button>
            <p className="text-center text-[11px] text-slate-300 mt-2">续费有效期顺延，不会重置当前会员</p>
          </div>
        )}
      </main>

      {/* 支付功能未上线弹窗 */}
      {showPayDialog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center px-8" onClick={() => setShowPayDialog(false)}>
          <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" />
          <div className="relative bg-white rounded-3xl w-full max-w-xs overflow-hidden shadow-2xl" onClick={e => e.stopPropagation()}>
            <div className="px-6 pt-8 pb-6 flex flex-col items-center text-center">
              <div className="w-16 h-16 rounded-2xl bg-[#fbbe30]/15 flex items-center justify-center mb-4">
                <Crown className="w-8 h-8 text-[#fbbe30]" strokeWidth={1.5} />
              </div>
              <h3 className="text-[17px] font-bold text-slate-900 mb-2">功能即将上线</h3>
              <p className="text-sm text-slate-500 leading-relaxed">
                支付功能正在紧锣密鼓地开发中，敬请期待！<br />
                上线后您将第一时间收到通知。
              </p>
            </div>
            <div className="border-t border-slate-100">
              <button
                onClick={() => setShowPayDialog(false)}
                className="w-full py-3.5 text-sm font-bold text-[#fbbe30] active:bg-slate-50 transition-colors"
              >
                我知道了
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
