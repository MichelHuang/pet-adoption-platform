import { useState, useRef, useEffect } from 'react';
import { ArrowLeft, Send, Headphones, ImagePlus, Play, Loader2 } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { cn } from '../lib/utils';
import { api } from '../lib/api';
import { useToast } from '../components/Toast';

type Role = 'ai' | 'user' | 'system';
type Mode = 'ai' | 'transferring' | 'human';

interface MediaAttachment {
  url: string;
  type: 'image' | 'video';
  name: string;
}

interface Message {
  id: string;
  role: Role;
  text: string;
  time: string;
  media?: MediaAttachment[];
}

const QUICK_QUESTIONS = [
  '如何提交领养申请？',
  '申请被拒绝怎么办？',
  '如何发布宠物信息？',
  '会员有哪些权益？',
];

const AI_AVATAR = '🤖';
const HUMAN_AVATAR = '👩‍💼';

const AI_REPLIES: { keywords: string[]; reply: string }[] = [
  { keywords: ['申请', '领养', '怎么'], reply: '您好！提交领养申请非常简单：在宠物详情页点击「申请领养」，填写您的基本情况和养宠经验，提交后等待发布者审核即可。通常 1-3 个工作日会有回复～' },
  { keywords: ['拒绝', '驳回', '不通过'], reply: '很遗憾您的申请未通过😢 通常原因是居住条件或养宠经验不符合发布者要求。您可以完善个人资料后重新申请，也可以在申请页面查看拒绝原因并针对性改进。' },
  { keywords: ['发布', '上传', '宠物信息'], reply: '发布宠物很便捷！点击底部「+发布」按钮，选择「发布领养」，上传照片并填写宠物信息即可。发布后会经过平台审核，通常 24 小时内完成。' },
  { keywords: ['会员', '黄金', '权益', '付费'], reply: '黄金会员享有以下专属权益：① 申请优先审核 ② 高级筛选功能 ③ 无限次收藏和申请 ④ 专属人工客服。您可以在「个人中心 → 会员服务」查看详细介绍和套餐价格～' },
  { keywords: ['退款', '取消', '订单'], reply: '关于退款问题，请提供您的订单号，我们会在 1-3 个工作日内处理。如需更快解决，建议您使用「转人工客服」功能，由专属客服为您处理。' },
];

function getAiReply(input: string): string {
  const matched = AI_REPLIES.find(r => r.keywords.some(k => input.includes(k)));
  return matched?.reply ?? '感谢您的提问！这个问题我暂时无法给出精准解答，建议您点击右上角「转人工」，由专属客服为您详细解答 😊';
}

function nowTime() {
  const d = new Date();
  return `${d.getHours().toString().padStart(2, '0')}:${d.getMinutes().toString().padStart(2, '0')}`;
}

let idCounter = 10;
function uid() { return String(++idCounter); }

const INIT_MESSAGES: Message[] = [
  {
    id: '1', role: 'ai', time: nowTime(),
    text: '您好！我是晓晓智能客服 🐾 请问有什么可以帮助您的？您可以直接输入问题，或选择下方常见问题快速咨询。',
  },
];

export default function CustomerService() {
  const navigate = useNavigate();
  const { show: showToast, node: toastNode } = useToast();
  const [mode, setMode] = useState<Mode>('ai');
  const [messages, setMessages] = useState<Message[]>(INIT_MESSAGES);
  const [input, setInput] = useState('');
  const [thinking, setThinking] = useState(false);
  const [pendingMedia, setPendingMedia] = useState<MediaAttachment[]>([]);
  const [transferring, setTransferring] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, thinking]);

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    files.forEach(f => {
      const url = URL.createObjectURL(f);
      const type: 'image' | 'video' = f.type.startsWith('video') ? 'video' : 'image';
      setPendingMedia(prev => [...prev, { url, type, name: f.name }].slice(0, 4));
    });
    e.target.value = '';
  };

  const sendMessage = (text: string) => {
    if ((!text.trim() && pendingMedia.length === 0) || thinking || transferring) return;
    const userMsg: Message = {
      id: uid(), role: 'user', text: text.trim(), time: nowTime(),
      media: pendingMedia.length > 0 ? [...pendingMedia] : undefined,
    };
    setMessages(prev => [...prev, userMsg]);
    setInput('');
    setPendingMedia([]);
    setThinking(true);

    setTimeout(() => {
      const reply = mode === 'human'
        ? '好的，我这边已经了解您的情况了，稍等一下我帮您核实～ 如果还有其他问题随时告诉我！'
        : getAiReply(text);
      const botMsg: Message = { id: uid(), role: 'ai', text: reply, time: nowTime() };
      setMessages(prev => [...prev, botMsg]);
      setThinking(false);
    }, 1200);
  };

  const handleTransfer = async () => {
    if (mode !== 'ai' || transferring) return;
    setTransferring(true);
    const sysMsg: Message = {
      id: uid(), role: 'system', time: nowTime(),
      text: '正在为您转接人工客服，请稍候…',
    };
    setMessages(prev => [...prev, sysMsg]);

    try {
      const { online, adminId } = await api.feedback.adminOnline();
      if (online && adminId) {
        // 客服在线，跳转到实时聊天页面
        navigate(`/chat/${adminId}`);
      } else {
        // 客服不在线，移除转接中提示，改为提示用户
        setMessages(prev => prev.filter(m => m.id !== sysMsg.id));
        showToast('人工客服暂时不在线，请稍后再试', 'info');
        setTransferring(false);
      }
    } catch {
      // 请求失败，移除转接中提示
      setMessages(prev => prev.filter(m => m.id !== sysMsg.id));
      showToast('转接失败，请稍后重试', 'error');
      setTransferring(false);
    }
  };

  const isHuman = mode === 'human';
  const avatarEmoji = isHuman ? HUMAN_AVATAR : AI_AVATAR;

  return (
    <div className="flex flex-col h-full bg-[#f8f7f5]">
      {/* Header */}
      <header className="shrink-0 flex items-center justify-between px-4 py-3 bg-white border-b border-slate-100">
        <div className="flex items-center gap-1">
          <button onClick={() => navigate(-1)} className="flex size-8 items-center justify-center active:scale-95 transition-transform -ml-2">
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <h2 className="text-[15px] font-bold text-slate-900 leading-tight">
              {isHuman ? '人工客服' : '智能客服'}
            </h2>
            <p className="text-[11px] text-slate-400 leading-tight">
              {isHuman ? '客服小美 · 在线' : transferring ? '转接中…' : '智能助手 · 随时响应'}
            </p>
          </div>
        </div>

        {mode === 'ai' && (
          <button
            onClick={handleTransfer}
            disabled={transferring}
            className="flex items-center gap-1.5 h-8 px-3 rounded-full bg-slate-100 text-slate-600 text-[12px] font-medium active:bg-slate-200 transition-colors disabled:opacity-50"
          >
            {transferring ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Headphones className="w-3.5 h-3.5" />
            )}
            {transferring ? '转接中…' : '转人工'}
          </button>
        )}
        {isHuman && (
          <div className="flex items-center gap-1.5">
            <div className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            <span className="text-[12px] text-emerald-500 font-medium">在线</span>
          </div>
        )}
      </header>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
        {messages.map(msg => {
          if (msg.role === 'system') {
            return (
              <div key={msg.id} className="flex justify-center">
                <span className="text-[11px] text-slate-400 bg-slate-100 px-3 py-1 rounded-full">{msg.text}</span>
              </div>
            );
          }

          if (msg.role === 'user') {
            return (
              <div key={msg.id} className="flex justify-end gap-2 items-end">
                <div className="max-w-[72%]">
                  {/* Media grid */}
                  {msg.media && msg.media.length > 0 && (
                    <div className={cn('grid gap-1 mb-1', msg.media.length === 1 ? 'grid-cols-1' : 'grid-cols-2')}>
                      {msg.media.map((m, i) => (
                        <div key={i} className="relative rounded-xl overflow-hidden bg-slate-200 aspect-square">
                          {m.type === 'image'
                            ? <img src={m.url} alt="" className="w-full h-full object-cover" />
                            : (
                              <div className="w-full h-full flex items-center justify-center bg-slate-800">
                                <video src={m.url} className="w-full h-full object-cover" />
                                <div className="absolute inset-0 flex items-center justify-center">
                                  <div className="w-10 h-10 rounded-full bg-white/30 backdrop-blur-sm flex items-center justify-center">
                                    <Play className="w-5 h-5 text-white fill-white ml-0.5" />
                                  </div>
                                </div>
                              </div>
                            )
                          }
                        </div>
                      ))}
                    </div>
                  )}
                  {msg.text && (
                    <div className="bg-[#fbbe30] text-slate-900 text-[13px] leading-relaxed px-3.5 py-2.5 rounded-2xl rounded-br-sm">
                      {msg.text}
                    </div>
                  )}
                  <p className="text-[10px] text-slate-300 mt-1 text-right">{msg.time}</p>
                </div>
                <div className="w-8 h-8 rounded-full bg-[#fbbe30]/20 flex items-center justify-center shrink-0 mb-5 text-sm">
                  🙂
                </div>
              </div>
            );
          }

          return (
            <div key={msg.id} className="flex gap-2 items-end">
              <div className="w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center shrink-0 mb-5 text-sm">
                {avatarEmoji}
              </div>
              <div className="max-w-[72%]">
                <div className="bg-white text-slate-800 text-[13px] leading-relaxed px-3.5 py-2.5 rounded-2xl rounded-bl-sm border border-slate-100 shadow-sm">
                  {msg.text}
                </div>
                <p className="text-[10px] text-slate-300 mt-1">{msg.time}</p>
              </div>
            </div>
          );
        })}

        {/* Thinking indicator */}
        {thinking && (
          <div className="flex gap-2 items-end">
            <div className="w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center shrink-0 text-sm">
              {avatarEmoji}
            </div>
            <div className="bg-white px-4 py-3 rounded-2xl rounded-bl-sm border border-slate-100 shadow-sm flex gap-1 items-center">
              {[0, 1, 2].map(i => (
                <div
                  key={i}
                  className="w-1.5 h-1.5 bg-slate-300 rounded-full animate-bounce"
                  style={{ animationDelay: `${i * 0.15}s` }}
                />
              ))}
            </div>
          </div>
        )}

        {/* Transferring spinner */}
        {transferring && (
          <div className="flex justify-center py-2">
            <div className="flex items-center gap-2 text-[12px] text-slate-400">
              <div className="w-4 h-4 border-2 border-slate-200 border-t-[#fbbe30] rounded-full animate-spin" />
              排队中，预计等待 &lt; 1 分钟
            </div>
          </div>
        )}

        <div ref={bottomRef} />
      </div>

      {/* Quick questions — only in ai mode at start */}
      {mode === 'ai' && messages.length <= 2 && (
        <div className="shrink-0 px-4 pb-2">
          <div className="flex flex-wrap gap-2">
            {QUICK_QUESTIONS.map(q => (
              <button
                key={q}
                onClick={() => sendMessage(q)}
                className="h-8 px-3 rounded-full bg-white border border-slate-200 text-[12px] text-slate-600 active:bg-slate-50 transition-colors shrink-0"
              >
                {q}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Pending media preview */}
      {pendingMedia.length > 0 && (
        <div className="shrink-0 bg-white px-4 pb-2 flex gap-2">
          {pendingMedia.map((m, i) => (
            <div key={i} className="relative w-16 h-16 rounded-xl overflow-hidden bg-slate-100 shrink-0">
              {m.type === 'image'
                ? <img src={m.url} alt="" className="w-full h-full object-cover" />
                : (
                  <div className="w-full h-full flex items-center justify-center bg-slate-800">
                    <Play className="w-5 h-5 text-white fill-white" />
                  </div>
                )
              }
              <button
                onClick={() => setPendingMedia(prev => prev.filter((_, idx) => idx !== i))}
                className="absolute top-0.5 right-0.5 w-5 h-5 rounded-full bg-black/50 flex items-center justify-center text-white text-[10px] font-bold"
              >
                ×
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Input bar */}
      <div className="shrink-0 bg-white border-t border-slate-100 px-4 py-3 flex items-center gap-2">
        <button
          onClick={() => fileRef.current?.click()}
          disabled={transferring || pendingMedia.length >= 4}
          className="w-9 h-9 rounded-full bg-[#f8f7f5] flex items-center justify-center shrink-0 active:bg-slate-200 transition-colors disabled:opacity-40"
        >
          <ImagePlus className="w-4.5 h-4.5 text-slate-500" />
        </button>
        <input
          value={input}
          onChange={e => setInput(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && sendMessage(input)}
          placeholder={transferring ? '转接中，请稍候…' : '输入您的问题…'}
          disabled={transferring}
          className="flex-1 h-9 bg-[#f8f7f5] rounded-full px-4 text-[13px] text-slate-800 placeholder-slate-300 outline-none disabled:opacity-50"
        />
        <button
          onClick={() => sendMessage(input)}
          disabled={((!input.trim() && pendingMedia.length === 0)) || transferring}
          className={cn(
            'w-9 h-9 rounded-full flex items-center justify-center shrink-0 transition-all active:scale-90',
            (input.trim() || pendingMedia.length > 0) && !transferring ? 'bg-[#fbbe30] text-slate-900' : 'bg-slate-100 text-slate-300'
          )}
        >
          <Send className="w-4 h-4" />
        </button>
        <input ref={fileRef} type="file" accept="image/*,video/*" multiple className="hidden" onChange={handleFileSelect} />
      </div>

      {toastNode}
    </div>
  );
}
