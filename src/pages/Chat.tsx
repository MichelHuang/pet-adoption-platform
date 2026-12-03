import { useState, useRef, useEffect, useCallback } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, ImagePlus, Loader2 } from 'lucide-react';
import { PhotoProvider, PhotoView } from 'react-photo-view';
import 'react-photo-view/dist/react-photo-view.css';
import { cn } from '../lib/utils';
import { api, ChatMessage } from '../lib/api';
import { useAuthStore } from '../stores/auth';
import { wsClient } from '../lib/wsClient';

function formatTime(dateStr: string) {
  const d = new Date(dateStr);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function formatTimestamp(dateStr: string) {
  const d = new Date(dateStr);
  const now = new Date();
  const isToday = d.toDateString() === now.toDateString();
  const hhmm = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  if (isToday) return hhmm;
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${mm}-${dd} ${hhmm}`;
}

// 是否需要显示时间戳（距上一条超过5分钟）
function shouldShowTime(prev: ChatMessage | undefined, cur: ChatMessage) {
  if (!prev) return true;
  return new Date(cur.createdAt).getTime() - new Date(prev.createdAt).getTime() > 5 * 60 * 1000;
}

interface OtherUser { id: number; nickname: string; avatar: string | null; isOnline?: boolean }

export default function Chat() {
  const { id } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();
  const targetId = Number(id);
  const sessionId = Number(searchParams.get('sessionId')) || null;
  const allSupportHistory = searchParams.get('supportHistory') === 'all';
  const isHistoryView = !!sessionId || allSupportHistory;
  const navigate = useNavigate();
  const myId     = useAuthStore(s => s.user?.id)!;

  const [otherUser,  setOtherUser]  = useState<OtherUser | null>(null);
  const [messages,   setMessages]   = useState<ChatMessage[]>([]);
  const [loading,    setLoading]    = useState(true);
  const [input,      setInput]      = useState('');
  const [sending,    setSending]    = useState(false);

  const bottomRef   = useRef<HTMLDivElement>(null);
  const fileRef     = useRef<HTMLInputElement>(null);

  // ── 加载对方用户信息 ────────────────────────────────────────────────
  useEffect(() => {
    api.users.getProfile(targetId)
      .then((p: any) => setOtherUser({ id: p.id, nickname: p.nickname, avatar: p.avatar, isOnline: p.isOnline }))
      .catch(() => {});
  }, [targetId]);

  // ── 加载历史消息 ────────────────────────────────────────────────────
  useEffect(() => {
    setLoading(true);
    const request = allSupportHistory
      ? api.humanSessions.allMessages()
      : sessionId
        ? api.humanSessions.messages(sessionId)
        : api.messages.history(targetId, 1, 50);
    request
      .then(res => setMessages(res.list))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [allSupportHistory, sessionId, targetId]);

  // ── 滚到底部 ────────────────────────────────────────────────────────
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: messages.length > 1 ? 'smooth' : 'auto' });
  }, [messages]);

  // ── 订阅全局 WS，只处理本对话消息；收到对方消息立即标已读 ──────
  useEffect(() => {
    if (isHistoryView) return;
    return wsClient.onMessage((m: ChatMessage) => {
      if (
        (m.fromUserId === targetId && m.toUserId === myId) ||
        (m.fromUserId === myId    && m.toUserId === targetId)
      ) {
        setMessages(prev => prev.some(p => p.id === m.id) ? prev : [...prev, m]);
        // 对方发来的消息，立即标已读，避免 ChatList 误报未读
        if (m.fromUserId === targetId) {
          api.messages.markRead(targetId).catch(() => {});
        }
      }
    });
  }, [isHistoryView, targetId, myId]);

  // ── 发送消息 ────────────────────────────────────────────────────────
  const sendMsg = useCallback((type: 'text' | 'image', content: string) => {
    if (!wsClient.ready) return;
    setSending(true);
    wsClient.send({ toUserId: targetId, msgType: type, content });
    setSending(false);
  }, [targetId]);

  const handleSend = () => {
    const text = input.trim();
    if (!text || sending) return;
    sendMsg('text', text);
    setInput('');
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSend(); }
  };

  const handleImage = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const base64 = reader.result as string;
      sendMsg('image', base64);
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  return (
    <>
      <div className="flex h-full flex-col bg-[#f5f5f7] overflow-hidden">
        {/* Header */}
        <header className="flex items-center px-4 py-3 bg-white border-b border-slate-100 shrink-0 z-20">
          <button onClick={() => navigate(-1)} className="flex size-9 items-center justify-center active:scale-95 -ml-1">
            <ArrowLeft className="w-5 h-5 text-slate-900" />
          </button>
          <div className="flex-1 text-center">
            <h2 className="text-base font-bold text-slate-900 leading-tight">
              {otherUser?.nickname ?? '加载中…'}
            </h2>
            <p className={cn('text-[10px] font-medium flex items-center justify-center gap-1 mt-0.5', otherUser?.isOnline ? 'text-green-500' : 'text-slate-400')}>
              {isHistoryView ? (
                '人工客服聊天记录'
              ) : (
                <>
                  <span className={cn('size-1.5 rounded-full inline-block', otherUser?.isOnline ? 'bg-green-500' : 'bg-slate-300')} />
                  {otherUser?.isOnline ? '在线' : '离线'}
                </>
              )}
            </p>
          </div>
          <div className="size-9" />
        </header>

        {/* Messages */}
        <main className="flex-1 overflow-y-auto px-4 py-4">
          {loading && (
            <div className="flex justify-center py-10">
              <Loader2 className="w-5 h-5 text-slate-300 animate-spin" />
            </div>
          )}

          {!loading && messages.length === 0 && (
            <p className="text-center text-slate-400 text-xs py-10">
              {isHistoryView ? '暂无人工客服聊天记录' : '发送第一条消息吧~'}
            </p>
          )}

          <PhotoProvider>
            {messages.map((msg, idx) => {
              const isMe   = msg.fromUserId === myId;
              const prev   = messages[idx - 1];
              const showTs = shouldShowTime(prev, msg);
              const prevSameSide = prev && (Number(prev.fromUserId) === Number(msg.fromUserId));
              // 新时间段（showTs=true）时重新显示头像，哪怕是同一人连续发消息
              const showAvatar   = !isMe && (!prevSameSide || showTs);

              return (
                <div key={msg.id}>
                  {showTs && (
                    <div className="flex justify-center my-3">
                      <span className="text-[10px] text-slate-400 bg-slate-200/70 px-2.5 py-1 rounded-full">
                        {formatTimestamp(msg.createdAt)}
                      </span>
                    </div>
                  )}

                  <div className={cn('flex gap-2.5 mb-1', isMe ? 'flex-row-reverse' : 'flex-row', !showAvatar && !isMe && 'pl-[44px]')}>
                    {/* 头像 */}
                    {!isMe && showAvatar && (
                      <div className="shrink-0 w-9 h-9 rounded-full overflow-hidden bg-slate-200 mt-0.5">
                        {otherUser?.avatar
                          ? <img src={otherUser.avatar} className="w-full h-full object-cover" />
                          : <div className="w-full h-full flex items-center justify-center text-slate-500 font-bold text-sm">{otherUser?.nickname?.charAt(0)}</div>
                        }
                      </div>
                    )}

                    {/* 气泡 */}
                    <div className="max-w-[72%]">
                      {msg.type === 'image' ? (
                        <PhotoView src={msg.content}>
                          <img
                            src={msg.content}
                            alt="图片"
                            className={cn(
                              'rounded-2xl object-cover max-w-[220px] max-h-[220px] cursor-zoom-in active:scale-95 transition-transform',
                              isMe ? 'rounded-tr-sm' : 'rounded-tl-sm'
                            )}
                          />
                        </PhotoView>
                      ) : (
                        <div className={cn(
                          'px-3.5 py-2.5 text-sm leading-relaxed break-words',
                          isMe
                            ? 'bg-[#fbbe30] text-slate-900 font-medium rounded-2xl rounded-tr-sm'
                            : 'bg-[#e8f0fe] text-slate-800 rounded-2xl rounded-tl-sm'
                        )}>
                          {msg.content}
                        </div>
                      )}
                      {/* 时间（仅最后一条同方向显示） */}
                      {(idx === messages.length - 1 || messages[idx + 1]?.fromUserId !== msg.fromUserId) && (
                        <p className={cn('text-[10px] text-slate-400 mt-0.5', isMe ? 'text-right' : 'text-left')}>
                          {formatTime(msg.createdAt)}
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </PhotoProvider>
          <div ref={bottomRef} className="h-1" />
        </main>

        {/* Input bar */}
        {isHistoryView ? (
          <footer
            className="bg-white px-4 pt-3 border-t border-slate-100 shrink-0 text-center"
            style={{ paddingBottom: 'max(12px, env(safe-area-inset-bottom))' }}
          >
            <p className="text-xs text-slate-400">人工客服历史记录，仅支持查看</p>
          </footer>
        ) : (
        <footer className="bg-white px-4 pt-3 pb-safe border-t border-slate-100 shrink-0" style={{ paddingBottom: 'max(12px, env(safe-area-inset-bottom))' }}>
          <div className="flex items-center gap-2.5">
            <button
              onClick={() => fileRef.current?.click()}
              className="shrink-0 flex size-9 items-center justify-center rounded-full text-slate-400 hover:bg-slate-100 active:scale-95"
            >
              <ImagePlus className="w-5 h-5" />
            </button>
            <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={handleImage} />

            <div className="flex-1 bg-slate-100 rounded-full px-4 h-10 flex items-center">
              <input
                value={input}
                onChange={e => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                className="bg-transparent text-sm w-full outline-none placeholder:text-slate-400"
                placeholder="输入消息…"
              />
            </div>

            <button
              onClick={handleSend}
              disabled={!input.trim() || sending}
              className={cn(
                'shrink-0 px-4 py-2 rounded-full text-sm font-bold transition-all active:scale-95',
                input.trim() && !sending
                  ? 'bg-[#fbbe30] text-slate-900 shadow-sm'
                  : 'bg-slate-200 text-slate-400'
              )}
            >
              发送
            </button>
          </div>
        </footer>
        )}
      </div>

    </>
  );
}
