import { useState, useEffect, useRef } from 'react';
import { ArrowLeft, Send, Users, ImagePlus, X, PhoneOff } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { PhotoProvider, PhotoView } from 'react-photo-view';
import 'react-photo-view/dist/react-photo-view.css';
import { cn } from '../lib/utils';
import { api, AiChatMsg } from '../lib/api';
import { useAuthStore } from '../stores/auth';
import { wsClient } from '../lib/wsClient';
import { useToast } from '../components/Toast';
import { checkImageSafe, checkTextSafe } from '../lib/moderation';

const BOT_AVATAR = `https://api.dicebear.com/7.x/bottts/svg?seed=xiaoxiao-bot&backgroundColor=fbbe30`;

type DayGroup = { date: string; messages: AiChatMsg[] };
type HumanStatus = 'none' | 'waiting' | 'active';
interface HumanMsg { id: number; role: 'user' | 'admin'; content: string; imgUrl?: string; createdAt: string }

function formatTime(iso: string) {
  return new Date(iso).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' });
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload  = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

const HUMAN_KEYWORDS = ['人工', '转人工', '真人', '真人客服', '人工客服', '人工服务'];

export default function AiChat() {
  const navigate  = useNavigate();
  const myId      = useAuthStore(s => s.user?.id)!;
  const { show: showToast, node: toastNode } = useToast();

  // AI 对话
  const [groups,   setGroups]   = useState<DayGroup[]>([]);
  const [loading,  setLoading]  = useState(true);

  // 人工模式
  const [humanStatus,   setHumanStatus]   = useState<HumanStatus>('none');
  const [sessionId,     setSessionId]     = useState<number | null>(null);
  const [adminId,       setAdminId]       = useState<number | null>(null);
  const [adminAvatar,   setAdminAvatar]   = useState<string | null>(null);
  const [adminNickname, setAdminNickname] = useState<string>('人工客服');
  const [humanMsgs,     setHumanMsgs]     = useState<HumanMsg[]>([]);

  // 输入
  const [input,    setInput]    = useState('');
  const [image,    setImage]    = useState<string | null>(null);
  const [sending,  setSending]  = useState(false);

  const bottomRef = useRef<HTMLDivElement>(null);
  const fileRef   = useRef<HTMLInputElement>(null);

  // 进入时检查是否有进行中的会话
  useEffect(() => {
    api.humanSessions.mine().then(session => {
      if (!session) return;
      if (session.status === 'active') {
        // 有活跃会话，直接恢复人工模式
        const aid = 2; // admin id from env — 后端已知
        activateHuman(session.id, aid);
      } else if (session.status === 'waiting') {
        setSessionId(session.id);
        setHumanStatus('waiting');
      }
    }).catch(() => {});

    api.feedback.aiHistory()
      .then(setGroups).catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  // 滚到底
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [groups, humanMsgs, humanStatus, sending]);

  // 激活人工模式：拉 admin 信息 + 历史聊天记录
  const activateHuman = async (sid: number, aid: number) => {
    setSessionId(sid);
    setAdminId(aid);
    setHumanStatus('active');
    try {
      const profile: any = await api.users.getProfile(aid);
      setAdminAvatar(profile.avatar ?? null);
      setAdminNickname(profile.nickname ?? '人工客服');
      const res = await api.messages.history(aid, 1, 50);
      const hist: HumanMsg[] = res.list.map((m: any) => ({
        id: m.id,
        role: m.fromUserId === myId ? 'user' : 'admin',
        content: m.type === 'image' ? '' : m.content,
        imgUrl:  m.type === 'image' ? m.content : undefined,
        createdAt: m.createdAt,
      }));
      setHumanMsgs(hist.length > 0 ? hist : [{
        id: Date.now(), role: 'admin',
        content: '您好！我是人工客服，很高兴为您服务 🙋',
        createdAt: new Date().toISOString(),
      }]);
    } catch {
      setHumanMsgs([{ id: Date.now(), role: 'admin', content: '您好！我是人工客服 🙋', createdAt: new Date().toISOString() }]);
    }
  };

  // 监听 human WS 事件
  useEffect(() => {
    return wsClient.onHumanEvent((ev: any) => {
      if (ev.type === 'human_accepted' && ev.sessionId === sessionId) {
        activateHuman(ev.sessionId, ev.adminId);
      }
      if (ev.type === 'human_closed') {
        setHumanStatus('none');
        setSessionId(null);
        setAdminId(null);
        pushBotBubble('人工客服会话已结束。如有其他问题，随时继续问我 😊');
      }
    });
  }, [sessionId]);

  // 监听 admin 发来的私信
  useEffect(() => {
    if (humanStatus !== 'active' || !adminId) return;
    return wsClient.onMessage((msg: any) => {
      if (msg.fromUserId !== adminId) return;
      setHumanMsgs(prev => [...prev, {
        id: msg.id, role: 'admin',
        content: msg.type === 'image' ? '' : msg.content,
        imgUrl:  msg.type === 'image' ? msg.content : undefined,
        createdAt: msg.createdAt,
      }]);
    });
  }, [humanStatus, adminId]);

  // ── AI 辅助 ──────────────────────────────────────────────
  const appendAiMsg = (msg: AiChatMsg) => {
    const day = new Date(msg.createdAt).toLocaleDateString('zh-CN', { year: 'numeric', month: '2-digit', day: '2-digit' });
    setGroups(prev => {
      const last = prev[prev.length - 1];
      if (last?.date === day) return [...prev.slice(0, -1), { date: day, messages: [...last.messages, msg] }];
      return [...prev, { date: day, messages: [msg] }];
    });
  };

  const pushBotBubble = (content: string) => appendAiMsg({
    id: Date.now(), userId: 0, role: 'assistant', content, createdAt: new Date().toISOString(),
  });

  // ── 呼叫人工 ─────────────────────────────────────────────
  const requestHuman = async () => {
    if (humanStatus !== 'none') return;
    appendAiMsg({ id: Date.now(), userId: myId, role: 'user', content: '转人工', createdAt: new Date().toISOString() });
    try {
      const { online } = await api.humanSessions.adminOnline();
      if (online) {
        pushBotBubble('好的，正在为您呼叫人工客服，请稍候… ⏳\n\n客服接受后即可开始对话。');
        const session = await api.humanSessions.create();
        setSessionId(session.id);
        setHumanStatus('waiting');
      } else {
        pushBotBubble('很抱歉，人工客服目前暂时不在线 😔\n\n您可以：\n• 继续和我交流，我会尽力解答\n• 在「意见反馈」提交问题，客服上线后会及时回复');
      }
    } catch {
      pushBotBubble('呼叫人工客服时出现异常，请稍后再试 🙏');
    }
  };

  // ── 选图（含安全审核）────────────────────────────────────
  const handleImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    if (file.size > 4 * 1024 * 1024) { showToast('图片不能超过 4MB', 'error'); return; }
    const b64 = await fileToBase64(file);
    const { safe, reason } = await checkImageSafe(b64);
    if (!safe) { showToast(reason ?? '图片内容违规，无法发送', 'error'); return; }
    setImage(b64);
  };

  // ── 结束人工会话 ─────────────────────────────────────────
  const closeHumanSession = async () => {
    if (!sessionId) return;
    await api.humanSessions.close(sessionId).catch(() => {});
    setHumanStatus('none');
    setSessionId(null);
    setAdminId(null);
    pushBotBubble('人工客服会话已结束。如有其他问题，随时继续问我 😊');
  };

  // ── 发送 ─────────────────────────────────────────────────
  const sendMessage = async () => {
    const text = input.trim();
    if ((!text && !image) || sending) return;

    // 文字敏感词检测
    if (text) {
      const { safe, word } = checkTextSafe(text);
      if (!safe) { showToast(`消息含有违规内容，请修改后发送`, 'error'); return; }
    }

    setInput('');
    const sentImg = image;
    setImage(null);
    setSending(true);

    // ── 人工模式 ──────────────────────────────────────────
    if (humanStatus === 'active' && adminId) {
      const tmpMsg: HumanMsg = {
        id: Date.now(), role: 'user',
        content: sentImg ? '' : text,
        imgUrl: sentImg ?? undefined,
        createdAt: new Date().toISOString(),
      };
      setHumanMsgs(prev => [...prev, tmpMsg]);
      if (sentImg) wsClient.send({ type: 'message', toUserId: adminId, content: sentImg, msgType: 'image' });
      if (text)    wsClient.send({ type: 'message', toUserId: adminId, content: text });
      setSending(false);
      return;
    }

    // ── 人工关键词拦截 ────────────────────────────────────
    if (!sentImg && HUMAN_KEYWORDS.some(kw => text.includes(kw))) {
      appendAiMsg({ id: Date.now(), userId: myId, role: 'user', content: text, createdAt: new Date().toISOString() });
      setSending(false);
      await requestHuman();
      return;
    }

    // ── 普通 AI ───────────────────────────────────────────
    const tmpUser: AiChatMsg = {
      id: Date.now(), userId: myId, role: 'user',
      content: text || '[图片]', createdAt: new Date().toISOString(),
    };
    (tmpUser as any).__imgPreview = sentImg;
    appendAiMsg(tmpUser);

    try {
      const res = await api.feedback.aiChat(text, sentImg ?? undefined);
      appendAiMsg({ id: res.id, userId: 0, role: 'assistant', content: res.content, createdAt: res.createdAt });
    } catch {
      showToast('发送失败，请重试', 'error');
    } finally {
      setSending(false);
    }
  };

  const isHuman   = humanStatus === 'active';
  const isWaiting = humanStatus === 'waiting';

  const adminAvatarEl = (cls = 'w-8 h-8') =>
    adminAvatar
      ? <img src={adminAvatar} className={cn(cls, 'rounded-full object-cover shrink-0')} />
      : <div className={cn(cls, 'rounded-full bg-emerald-100 flex items-center justify-center shrink-0 text-base')}>👨‍💼</div>;

  return (
    <div className="flex flex-col h-full bg-[#f8f7f5]">
      {/* Header */}
      <header className="shrink-0 flex items-center px-4 py-3 bg-white border-b border-slate-100">
        <button onClick={() => navigate(-1)} className="flex size-8 items-center justify-center active:scale-95 -ml-2 mr-2">
          <ArrowLeft className="w-5 h-5" />
        </button>
        {isHuman ? adminAvatarEl('w-8 h-8 mr-2.5') : <img src={BOT_AVATAR} className="w-8 h-8 rounded-full bg-[#fbbe30]/20 mr-2.5 shrink-0" />}
        <div className="flex-1">
          <p className="text-[14px] font-bold text-slate-900 leading-none">
            {isHuman ? adminNickname : '晓晓智能客服'}
          </p>
          <p className={cn('text-[11px] mt-0.5', isHuman ? 'text-emerald-500' : isWaiting ? 'text-amber-500' : 'text-emerald-500')}>
            {isHuman ? '真人客服接入中' : isWaiting ? '等待客服接受…' : 'AI 驱动 · 支持图文'}
          </p>
        </div>
        {isHuman ? (
          <button onClick={closeHumanSession} className="flex items-center gap-1.5 h-8 px-3 rounded-full bg-rose-50 text-rose-500 text-[12px] font-bold active:scale-95">
            <PhoneOff className="w-3.5 h-3.5" /> 结束会话
          </button>
        ) : !isWaiting ? (
          <button onClick={requestHuman} className="flex items-center gap-1.5 h-8 px-3 rounded-full bg-[#fbbe30]/15 text-[#b8900a] text-[12px] font-bold active:scale-95">
            <Users className="w-3.5 h-3.5" /> 转人工
          </button>
        ) : null}
      </header>

      {/* Messages */}
      <PhotoProvider>
        <main className="flex-1 overflow-y-auto px-4 py-3">
          {loading && (
            <div className="flex justify-center py-16">
              <div className="w-6 h-6 border-2 border-[#fbbe30] border-t-transparent rounded-full animate-spin" />
            </div>
          )}

          {/* Welcome */}
          {!loading && !isHuman && (
            <div className="flex gap-2.5 items-end mb-3">
              <img src={BOT_AVATAR} className="w-8 h-8 rounded-full bg-[#fbbe30]/20 shrink-0" />
              <div className="bg-white rounded-2xl rounded-bl-sm px-4 py-3 shadow-sm max-w-[78%]">
                <p className="text-[13px] text-slate-700 leading-relaxed whitespace-pre-wrap">
                  {'您好！我是晓晓智能客服 🐾\n\n有什么可以帮您的？支持发送图片。\n输入「人工」可呼叫真人客服。'}
                </p>
              </div>
            </div>
          )}

          {/* AI 历史 */}
          {!isHuman && groups.map(group => (
            <div key={group.date}>
              <div className="flex justify-center my-3">
                <span className="text-[11px] text-slate-400 bg-slate-100/80 px-2.5 py-0.5 rounded-full">{group.date}</span>
              </div>
              {group.messages.map(msg => (
                <div key={msg.id} className={cn('flex gap-2.5 items-end mb-2.5', msg.role === 'user' ? 'flex-row-reverse' : 'flex-row')}>
                  {msg.role === 'assistant' && <img src={BOT_AVATAR} className="w-8 h-8 rounded-full bg-[#fbbe30]/20 shrink-0" />}
                  <div className={cn('max-w-[78%] flex flex-col', msg.role === 'user' ? 'items-end' : 'items-start')}>
                    {(msg as any).__imgPreview && (
                      <PhotoView src={(msg as any).__imgPreview}>
                        <img src={(msg as any).__imgPreview} className="max-w-[200px] rounded-xl mb-1 object-cover cursor-zoom-in" />
                      </PhotoView>
                    )}
                    {msg.content && msg.content !== '[图片]' && (
                      <div className={cn('px-4 py-2.5 shadow-sm', msg.role === 'user'
                        ? 'bg-[#fbbe30] text-slate-900 rounded-2xl rounded-br-sm'
                        : 'bg-white text-slate-700 rounded-2xl rounded-bl-sm')}>
                        <p className="text-[13px] leading-relaxed whitespace-pre-wrap">{msg.content}</p>
                      </div>
                    )}
                    <p className="text-[10px] text-slate-300 mt-1 px-1">{formatTime(msg.createdAt)}</p>
                  </div>
                </div>
              ))}
            </div>
          ))}

          {/* 等待接受 */}
          {isWaiting && (
            <div className="flex flex-col items-center py-8 gap-2">
              <div className="w-8 h-8 border-2 border-[#fbbe30] border-t-transparent rounded-full animate-spin" />
              <p className="text-[12px] text-slate-400">等待人工客服接受请求…</p>
            </div>
          )}

          {/* 人工模式 */}
          {isHuman && humanMsgs.map(msg => (
            <div key={msg.id} className={cn('flex gap-2.5 items-end mb-2.5', msg.role === 'user' ? 'flex-row-reverse' : 'flex-row')}>
              {msg.role === 'admin' && adminAvatarEl()}
              <div className={cn('max-w-[78%] flex flex-col', msg.role === 'user' ? 'items-end' : 'items-start')}>
                {msg.imgUrl && (
                  <PhotoView src={msg.imgUrl}>
                    <img src={msg.imgUrl} className="max-w-[200px] rounded-xl mb-1 object-cover cursor-zoom-in" />
                  </PhotoView>
                )}
                {msg.content && (
                  <div className={cn('px-4 py-2.5 shadow-sm', msg.role === 'user'
                    ? 'bg-[#fbbe30] text-slate-900 rounded-2xl rounded-br-sm'
                    : 'bg-white text-slate-700 rounded-2xl rounded-bl-sm')}>
                    <p className="text-[13px] leading-relaxed whitespace-pre-wrap">{msg.content}</p>
                  </div>
                )}
                <p className="text-[10px] text-slate-300 mt-1 px-1">{formatTime(msg.createdAt)}</p>
              </div>
            </div>
          ))}

          {/* AI typing */}
          {sending && !isHuman && (
            <div className="flex gap-2.5 items-end mb-2">
              <img src={BOT_AVATAR} className="w-8 h-8 rounded-full bg-[#fbbe30]/20 shrink-0" />
              <div className="bg-white rounded-2xl rounded-bl-sm px-4 py-3 shadow-sm">
                <div className="flex items-center gap-1">
                  {[0,1,2].map(i => (
                    <div key={i} className="w-1.5 h-1.5 rounded-full bg-slate-300 animate-bounce" style={{ animationDelay: `${i*0.15}s` }} />
                  ))}
                </div>
              </div>
            </div>
          )}

          <div ref={bottomRef} />
        </main>
      </PhotoProvider>

      {/* 图片预览条 */}
      {image && (
        <div className="shrink-0 px-4 pb-2 bg-white border-t border-slate-50">
          <div className="relative inline-block mt-2">
            <img src={image} className="h-16 w-16 rounded-xl object-cover border border-slate-100" />
            <button onClick={() => setImage(null)} className="absolute -top-1.5 -right-1.5 w-5 h-5 bg-slate-600 rounded-full flex items-center justify-center">
              <X className="w-3 h-3 text-white" />
            </button>
          </div>
        </div>
      )}

      {/* Input */}
      {!isWaiting && (
        <div className="shrink-0 flex items-center gap-2 px-4 py-3 bg-white border-t border-slate-100">
          <button onClick={() => fileRef.current?.click()} className="w-9 h-9 rounded-full bg-[#f8f7f5] flex items-center justify-center shrink-0 active:scale-90">
            <ImagePlus className="w-4 h-4 text-slate-400" />
          </button>
          <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={handleImage} />
          <div className="flex-1 flex items-center bg-[#f8f7f5] rounded-full px-4 py-2.5">
            <input
              value={input}
              onChange={e => setInput(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendMessage(); } }}
              placeholder={isHuman ? '发送消息给客服…' : '输入问题，或发送图片…'}
              className="flex-1 bg-transparent text-[13px] text-slate-800 placeholder-slate-300 outline-none"
            />
          </div>
          <button
            onClick={sendMessage}
            disabled={(!input.trim() && !image) || sending}
            className={cn('w-10 h-10 rounded-full flex items-center justify-center transition-all active:scale-90 shrink-0',
              (input.trim() || image) && !sending ? 'bg-[#fbbe30]' : 'bg-slate-100')}
          >
            <Send className={cn('w-4 h-4', (input.trim() || image) && !sending ? 'text-slate-800' : 'text-slate-300')} />
          </button>
        </div>
      )}

      {toastNode}
    </div>
  );
}
