import { useState } from 'react';
import { ArrowLeft, Check, MapPin, Clock, Users, Heart } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { cn } from '../lib/utils';

const ACTIVITIES = [
  { icon: '🐾', title: '日常喂食巡逻', desc: '定期前往救助点为流浪动物提供食物和饮水' },
  { icon: '🏠', title: '领养配对协助', desc: '协助寄养家庭与领养人沟通，促成成功领养' },
  { icon: '📣', title: '线上宣传推广', desc: '帮助转发救助信息，让更多人了解流浪动物现状' },
  { icon: '🎪', title: '活动现场支持', desc: '参与领养日、义卖等线下公益活动的组织工作' },
];

const REQUIREMENTS = [
  '真心热爱动物，有耐心和责任心',
  '每月至少参与 1 次志愿活动',
  '年龄 18 周岁及以上',
  '服从团队安排，遵守活动纪律',
];

// A simple SVG QR-code placeholder
function QrPlaceholder() {
  return (
    <svg width="96" height="96" viewBox="0 0 96 96" xmlns="http://www.w3.org/2000/svg">
      <rect width="96" height="96" fill="white" />
      {/* top-left finder */}
      <rect x="4" y="4" width="28" height="28" rx="2" fill="#1a1a1a" />
      <rect x="10" y="10" width="16" height="16" rx="1" fill="white" />
      <rect x="14" y="14" width="8" height="8" rx="1" fill="#1a1a1a" />
      {/* top-right finder */}
      <rect x="64" y="4" width="28" height="28" rx="2" fill="#1a1a1a" />
      <rect x="70" y="10" width="16" height="16" rx="1" fill="white" />
      <rect x="74" y="14" width="8" height="8" rx="1" fill="#1a1a1a" />
      {/* bottom-left finder */}
      <rect x="4" y="64" width="28" height="28" rx="2" fill="#1a1a1a" />
      <rect x="10" y="70" width="16" height="16" rx="1" fill="white" />
      <rect x="14" y="74" width="8" height="8" rx="1" fill="#1a1a1a" />
      {/* data dots pattern */}
      {[38,42,46,50,54,58,62].flatMap(x =>
        [4,8,14,20,26,38,42,46,50,56,62,68,74,80,86,92].map(y => {
          const on = (x * 7 + y * 3) % 5 !== 0;
          return on ? <rect key={`${x}-${y}`} x={x} y={y} width="4" height="4" fill="#1a1a1a" /> : null;
        })
      )}
    </svg>
  );
}

export default function JoinRescue() {
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [errors, setErrors] = useState<{ name?: string; phone?: string }>({});

  const validate = () => {
    const e: typeof errors = {};
    if (!name.trim()) e.name = '请输入您的姓名';
    if (!/^1[3-9]\d{9}$/.test(phone)) e.phone = '请输入正确的手机号';
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const handleSubmit = () => {
    if (!validate()) return;
    setSubmitted(true);
  };

  return (
    <div className="flex flex-col h-full bg-[#f8f7f5]">
      {/* Header */}
      <header className="shrink-0 flex items-center px-4 py-3 bg-white border-b border-slate-100">
        <button onClick={() => navigate(-1)} className="flex size-8 items-center justify-center active:scale-95 transition-transform -ml-2 mr-1">
          <ArrowLeft className="w-5 h-5" />
        </button>
        <h2 className="text-lg font-bold text-slate-900">参与救助</h2>
      </header>

      <main className="flex-1 overflow-y-auto">

        {/* Hero poster */}
        <div className="relative bg-white overflow-hidden">
          {/* Background decoration */}
          <div className="absolute top-0 right-0 w-40 h-40 bg-[#fbbe30]/10 rounded-full -translate-y-12 translate-x-12 pointer-events-none" />
          <div className="absolute bottom-0 left-0 w-24 h-24 bg-[#fbbe30]/8 rounded-full translate-y-8 -translate-x-8 pointer-events-none" />

          <div className="relative px-6 pt-8 pb-7">
            {/* Label */}
            <div className="inline-flex items-center gap-1.5 bg-[#fbbe30]/15 px-3 py-1 rounded-full mb-4">
              <span className="w-1.5 h-1.5 rounded-full bg-[#fbbe30]" />
              <span className="text-[11px] font-bold text-[#b8900a] tracking-wide uppercase">志愿者招募</span>
            </div>

            {/* Title */}
            <h1 className="text-[28px] font-black text-slate-900 leading-tight tracking-tight mb-2">
              加入我们<br />
              <span className="text-[#fbbe30]">一起守护</span>毛孩子
            </h1>
            <p className="text-[13px] text-slate-500 leading-relaxed mb-6">
              每一次出行，都是对生命的守护。<br />我们需要像你一样有爱心的人，加入晓晓救助志愿团队。
            </p>

            {/* Stats row */}
            <div className="flex gap-3">
              {[
                { icon: Users, num: '238', label: '在册志愿者' },
                { icon: Heart, num: '1,024', label: '救助动物' },
                { icon: MapPin, num: '12', label: '覆盖区域' },
              ].map(s => (
                <div key={s.label} className="flex-1 bg-[#f8f7f5] rounded-xl py-3 px-2 text-center">
                  <p className="text-[15px] font-bold text-slate-800">{s.num}</p>
                  <p className="text-[10px] text-slate-400 mt-0.5">{s.label}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Yellow bottom strip */}
          <div className="h-1 bg-gradient-to-r from-[#fbbe30] via-[#fbbe30]/60 to-transparent" />
        </div>

        {/* Activities */}
        <div className="px-4 pt-5 pb-2">
          <h3 className="text-[14px] font-bold text-slate-900 mb-1">志愿者可以做什么</h3>
          <p className="text-[12px] text-slate-400 mb-3">根据您的时间和能力自由选择参与方式</p>
          <div className="grid grid-cols-2 gap-2.5">
            {ACTIVITIES.map(a => (
              <div key={a.title} className="bg-white rounded-2xl p-3.5 border border-slate-100">
                <span className="text-xl">{a.icon}</span>
                <p className="text-[13px] font-bold text-slate-800 mt-2 mb-1">{a.title}</p>
                <p className="text-[11px] text-slate-400 leading-snug">{a.desc}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Requirements */}
        <div className="px-4 pt-4 pb-2">
          <h3 className="text-[14px] font-bold text-slate-900 mb-3">参与要求</h3>
          <div className="bg-white rounded-2xl p-4 border border-slate-100 space-y-2.5">
            {REQUIREMENTS.map(r => (
              <div key={r} className="flex items-start gap-2.5">
                <div className="w-4 h-4 rounded-full bg-[#fbbe30]/20 flex items-center justify-center shrink-0 mt-0.5">
                  <Check className="w-2.5 h-2.5 text-[#b8900a]" />
                </div>
                <p className="text-[13px] text-slate-600 leading-snug">{r}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Schedule hint */}
        <div className="px-4 pt-3 pb-2">
          <div className="flex items-center gap-2 bg-[#fbbe30]/10 rounded-xl px-4 py-3">
            <Clock className="w-4 h-4 text-[#b8900a] shrink-0" />
            <p className="text-[12px] text-[#b8900a] font-medium">下次活动：2023年12月10日（周日）09:00 · 浦东新区救助站</p>
          </div>
        </div>

        {/* Sign-up form */}
        <div className="px-4 pt-4 pb-2">
          <h3 className="text-[14px] font-bold text-slate-900 mb-3">
            {submitted ? '✅ 报名成功！' : '立即报名'}
          </h3>

          {submitted ? (
            <div className="bg-white rounded-2xl border border-slate-100 p-6 flex flex-col items-center gap-3 text-center">
              <div className="w-14 h-14 rounded-full bg-emerald-50 flex items-center justify-center text-2xl">🎉</div>
              <p className="text-[14px] font-bold text-slate-800">感谢您的报名！</p>
              <p className="text-[12px] text-slate-400 leading-relaxed">
                我们会在 1-2 个工作日内通过短信联系您，<br />请保持手机畅通。
              </p>
              <button
                onClick={() => { setSubmitted(false); setName(''); setPhone(''); }}
                className="mt-1 text-[12px] text-slate-400 underline underline-offset-2"
              >
                重新填写
              </button>
            </div>
          ) : (
            <div className="bg-white rounded-2xl border border-slate-100 p-4 space-y-3">
              {/* Name */}
              <div>
                <label className="text-[12px] font-bold text-slate-600 block mb-1.5">姓名 <span className="text-rose-400">*</span></label>
                <input
                  value={name}
                  onChange={e => { setName(e.target.value); setErrors(prev => ({ ...prev, name: undefined })); }}
                  placeholder="请输入您的真实姓名"
                  className={cn(
                    'w-full h-10 bg-[#f8f7f5] rounded-xl px-3 text-[13px] text-slate-800 placeholder-slate-300 outline-none border',
                    errors.name ? 'border-rose-300' : 'border-transparent'
                  )}
                />
                {errors.name && <p className="text-[11px] text-rose-400 mt-1">{errors.name}</p>}
              </div>
              {/* Phone */}
              <div>
                <label className="text-[12px] font-bold text-slate-600 block mb-1.5">手机号 <span className="text-rose-400">*</span></label>
                <input
                  value={phone}
                  onChange={e => { setPhone(e.target.value); setErrors(prev => ({ ...prev, phone: undefined })); }}
                  placeholder="请输入您的手机号"
                  inputMode="numeric"
                  maxLength={11}
                  className={cn(
                    'w-full h-10 bg-[#f8f7f5] rounded-xl px-3 text-[13px] text-slate-800 placeholder-slate-300 outline-none border',
                    errors.phone ? 'border-rose-300' : 'border-transparent'
                  )}
                />
                {errors.phone && <p className="text-[11px] text-rose-400 mt-1">{errors.phone}</p>}
              </div>

              <button
                onClick={handleSubmit}
                className="w-full h-11 rounded-xl bg-[#fbbe30] text-slate-900 font-bold text-[14px] active:scale-[0.98] transition-transform shadow-sm mt-1"
              >
                提交报名
              </button>
              <p className="text-center text-[10px] text-slate-300">提交即表示同意我们使用您的信息与您联系</p>
            </div>
          )}
        </div>

        {/* QR code */}
        <div className="px-4 pt-4 pb-8">
          <div className="bg-white rounded-2xl border border-slate-100 p-5 flex items-center gap-5">
            <div className="shrink-0 p-2 border border-slate-100 rounded-xl">
              <QrPlaceholder />
            </div>
            <div>
              <p className="text-[13px] font-bold text-slate-800 mb-1">扫码加入志愿者群</p>
              <p className="text-[11px] text-slate-400 leading-relaxed mb-2">
                添加晓晓救助助手，<br />获取最新活动通知与救助资讯
              </p>
              <div className="flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                <span className="text-[11px] text-emerald-500 font-medium">助手在线，随时响应</span>
              </div>
            </div>
          </div>
        </div>

      </main>
    </div>
  );
}
