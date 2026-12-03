import { useState, useRef, useEffect, useCallback } from 'react';
import { Search, X, Pin, Trash2, Bell, Heart, MessageCircle, Bookmark, UserPlus } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { cn } from '../lib/utils';
import { api, Notification } from '../lib/api';
import { wsClient } from '../lib/wsClient';
import { useToast } from '../components/Toast';

const TYPE_ICON: Record<string, { icon: React.ElementType; color: string; bg: string }> = {
  like_post:      { icon: Heart,          color: 'text-rose-500',    bg: 'bg-rose-100' },
  comment_post:   { icon: MessageCircle,  color: 'text-sky-500',     bg: 'bg-sky-100' },
  favorite_post:  { icon: Bookmark,       color: 'text-amber-500',   bg: 'bg-amber-100' },
  follow:         { icon: UserPlus,       color: 'text-green-500',   bg: 'bg-green-100' },
  feedback_reply: { icon: Bell,           color: 'text-[#b8900a]',   bg: 'bg-[#fbbe30]/20' },
};

type Chat = {
  id: string;
  name: string;
  time: string;
  ts: number; // unix ms, for sorting
  preview: string;
  avatar: string | null;
  unread: number;
  online: boolean;
  pinned?: boolean;
};

function formatTime(iso: string): string {
  const d = new Date(iso);
  const now = new Date();
  const diffMs = now.getTime() - d.getTime();
  const diffDays = Math.floor(diffMs / 86400000);

  if (diffDays === 0) {
    return d.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false });
  } else if (diffDays === 1) {
    return '昨天';
  } else if (diffDays < 7) {
    return ['周日','周一','周二','周三','周四','周五','周六'][d.getDay()];
  } else {
    return `${d.getMonth() + 1}/${d.getDate()}`;
  }
}

const DRAWER_WIDTH = 140; // px: two buttons total

function SwipeRow({
  chat,
  query,
  onNavigate,
  onPin,
  onDelete,
  openId,
  setOpenId,
}: {
  chat: Chat;
  query: string;
  onNavigate: (id: string) => void;
  onPin: (id: string) => void;
  onDelete: (id: string) => void;
  openId: string | null;
  setOpenId: (id: string | null) => void;
}) {
  const startXRef = useRef(0);
  const startTimeRef = useRef(0);
  const isDraggingRef = useRef(false);
  const rowRef = useRef<HTMLDivElement>(null);
  const isOpen = openId === chat.id;

  const translateX = isOpen ? -DRAWER_WIDTH : 0;

  const handleTouchStart = (e: React.TouchEvent) => {
    startXRef.current = e.touches[0].clientX;
    startTimeRef.current = Date.now();
    isDraggingRef.current = false;
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    const dx = e.touches[0].clientX - startXRef.current;
    if (Math.abs(dx) > 5) isDraggingRef.current = true;

    if (!rowRef.current) return;
    // Only allow left swipe (negative dx) or right swipe to close
    const base = isOpen ? -DRAWER_WIDTH : 0;
    const clamped = Math.max(-DRAWER_WIDTH, Math.min(0, base + dx));
    rowRef.current.style.transition = 'none';
    rowRef.current.style.transform = `translateX(${clamped}px)`;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    const dx = e.changedTouches[0].clientX - startXRef.current;
    const dt = Date.now() - startTimeRef.current;
    const isFastSwipe = Math.abs(dx) > 30 && dt < 300;

    if (!rowRef.current) return;
    rowRef.current.style.transition = 'transform 0.25s ease';

    if (dx < -30 || (isFastSwipe && dx < 0)) {
      // open drawer
      rowRef.current.style.transform = `translateX(${-DRAWER_WIDTH}px)`;
      setOpenId(chat.id);
    } else if (dx > 10 || (isFastSwipe && dx > 0)) {
      // close drawer
      rowRef.current.style.transform = 'translateX(0)';
      setOpenId(null);
    } else {
      // snap back to current state
      rowRef.current.style.transform = `translateX(${translateX}px)`;
      if (!isDraggingRef.current) {
        onNavigate(chat.id);
      }
    }
  };

  const handleClick = () => {
    if (!isDraggingRef.current) {
      if (isOpen) {
        setOpenId(null);
      } else {
        onNavigate(chat.id);
      }
    }
    isDraggingRef.current = false;
  };

  return (
    <div className="relative overflow-hidden border-b border-slate-50 last:border-none">
      {/* Action buttons behind the row */}
      <div
        className="absolute inset-y-0 right-0 flex"
        style={{ width: DRAWER_WIDTH }}
      >
        <button
          onClick={() => { onPin(chat.id); setOpenId(null); }}
          className="flex-1 flex flex-col items-center justify-center gap-1 bg-[#fbbe30] active:brightness-95 transition-all"
        >
          <Pin className="w-4 h-4 text-white" />
          <span className="text-[11px] text-white font-medium">{chat.pinned ? '取消置顶' : '置顶'}</span>
        </button>
        <button
          onClick={() => onDelete(chat.id)}
          className="flex-1 flex flex-col items-center justify-center gap-1 bg-rose-500 active:brightness-95 transition-all"
        >
          <Trash2 className="w-4 h-4 text-white" />
          <span className="text-[11px] text-white font-medium">删除</span>
        </button>
      </div>

      {/* Swipeable row */}
      <div
        ref={rowRef}
        style={{ transform: `translateX(${translateX}px)`, transition: 'transform 0.25s ease', willChange: 'transform' }}
        className={cn("relative flex items-center gap-3 px-4 py-3.5 active:bg-slate-50", chat.pinned ? "bg-slate-50" : "bg-white")}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onClick={handleClick}
      >
        <div className="relative shrink-0">
          {chat.avatar ? (
            <img src={chat.avatar} alt={chat.name} className="size-12 rounded-full object-cover" />
          ) : (
            <div className="size-12 rounded-full bg-slate-200 flex items-center justify-center text-slate-500 text-lg font-bold">
              {chat.name.charAt(0)}
            </div>
          )}
          {chat.online && (
            <div className="absolute bottom-0 right-0 size-3 bg-green-500 border-2 border-white rounded-full" />
          )}
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex justify-between items-baseline mb-0.5">
            <div className="flex items-center gap-1.5 min-w-0">
              {chat.pinned && <Pin className="w-3 h-3 text-[#fbbe30] shrink-0" />}
              <h3 className={cn(
                'text-[13px] truncate',
                chat.unread > 0 ? 'font-bold text-slate-900' : 'font-medium text-slate-800'
              )}>
                {query ? highlightMatch(chat.name, query) : chat.name}
              </h3>
            </div>
            <span className="text-[11px] text-slate-400 shrink-0 ml-2">{chat.time}</span>
          </div>
          <p className="text-xs text-slate-400 truncate">
            {query ? highlightMatch(chat.preview, query) : chat.preview}
          </p>
        </div>
        {chat.unread > 0 && (
          <div className="shrink-0 bg-[#fbbe30] text-white text-[10px] font-bold h-4 min-w-[16px] px-1 rounded-full flex items-center justify-center ml-1">
            {chat.unread}
          </div>
        )}
      </div>
    </div>
  );
}

const PIN_KEY = 'chat_pinned_ids';
function loadPinnedIds(): Set<string> {
  try { return new Set(JSON.parse(localStorage.getItem(PIN_KEY) ?? '[]')); } catch { return new Set(); }
}
function savePinnedIds(ids: Set<string>) {
  localStorage.setItem(PIN_KEY, JSON.stringify([...ids]));
}

export default function ChatList() {
  const navigate = useNavigate();
  const { show: showToast, node: toastNode } = useToast();
  const [query, setQuery] = useState('');
  const [chats, setChats] = useState<Chat[]>([]);
  const [loading, setLoading] = useState(true);
  const [openId, setOpenId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [notifUnread, setNotifUnread] = useState(0);
  const [recentNotifs, setRecentNotifs] = useState<Notification[]>([]);

  useEffect(() => {
    api.notifications.list(1).then(res => {
      setNotifUnread(res.unreadCount);
      setRecentNotifs(res.list.slice(0, 3));
    }).catch(() => {});
  }, []);

  // WS 实时通知：角标 +1，最新通知插到 recentNotifs 顶部
  useEffect(() => {
    return wsClient.onNotification((notif: Notification) => {
      setNotifUnread(c => c + 1);
      setRecentNotifs(prev => [notif, ...prev].slice(0, 3));
    });
  }, []);

  const applyOrder = (list: Chat[]) => {
    const pinnedIds = loadPinnedIds();
    const withPinned = list.map(c => ({ ...c, pinned: pinnedIds.has(c.id) }));
    const pinned   = withPinned.filter(c => c.pinned).sort((a, b) => b.ts - a.ts);
    const unpinned = withPinned.filter(c => !c.pinned).sort((a, b) => b.ts - a.ts);
    return [...pinned, ...unpinned];
  };

  const loadConversations = useCallback(async () => {
    try {
      const data = await api.messages.conversations() as any[];
      const mapped: Chat[] = data.map((item: any) => ({
        id: String(item.otherId),
        name: item.otherNickname,
        avatar: item.otherAvatar ?? null,
        time: formatTime(item.lastMessage.createdAt),
        ts: new Date(item.lastMessage.createdAt).getTime(),
        preview: item.lastMessage.type === 'image' ? '[图片]' : item.lastMessage.content,
        unread: item.unread,
        online: item.isOnline ?? false,
      }));
      setChats(applyOrder(mapped));
    } catch {
      // keep whatever was there
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadConversations(); }, [loadConversations]);

  // 收到新消息时刷新会话列表
  useEffect(() => {
    return wsClient.onMessage(() => { loadConversations(); });
  }, [loadConversations]);

  const handlePin = (id: string) => {
    const pinnedIds = loadPinnedIds();
    if (pinnedIds.has(id)) pinnedIds.delete(id); else pinnedIds.add(id);
    savePinnedIds(pinnedIds);
    setChats(prev => applyOrder(prev));
  };

  const handleDeleteConfirm = async () => {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    try {
      await api.messages.deleteConversation(Number(deleteTarget));
      const pinnedIds = loadPinnedIds();
      pinnedIds.delete(deleteTarget);
      savePinnedIds(pinnedIds);
      setChats(prev => prev.filter(c => c.id !== deleteTarget));
      setDeleteTarget(null);
      setOpenId(null);
      showToast('已删除对话', 'success');
    } catch {
      showToast('删除失败，请重试', 'error');
    } finally {
      setDeleting(false);
    }
  };

  const handleDelete = (id: string) => {
    setDeleteTarget(id);
  };

  // Close open drawer when tapping outside
  const handleContainerClick = () => {
    if (openId) setOpenId(null);
  };

  const filtered = query.trim()
    ? chats.filter(c => c.name.includes(query) || c.preview.includes(query))
    : chats;

  const deleteTargetChat = chats.find(c => c.id === deleteTarget);

  return (
    <div className="flex flex-col h-full bg-white" onClick={handleContainerClick}>
      <header className="shrink-0 bg-white border-b border-slate-100 z-20">
        <div className="px-4 pt-3 pb-1">
          <h1 className="text-lg font-bold text-slate-900">消息</h1>
        </div>
        <div className="px-4 pb-3 pt-2">
          <div className="relative flex items-center">
            <Search className="absolute left-3 text-slate-400 w-4 h-4 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={e => setQuery(e.target.value)}
              placeholder="搜索联系人或内容..."
              className="w-full h-9 bg-slate-100 border-none rounded-xl pl-9 pr-9 text-xs focus:ring-2 focus:ring-[#fbbe30]/50 transition-all placeholder:text-slate-400 outline-none"
            />
            {query.length > 0 && (
              <button
                onClick={() => setQuery('')}
                className="absolute right-3 text-slate-400 hover:text-slate-600"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1 overflow-y-auto">
        {/* Notification entry card */}
        {!query && (
          <button
            onClick={() => navigate('/notifications')}
            className="w-full flex items-center gap-3 px-4 py-3.5 bg-white border-b border-slate-100 active:bg-slate-50 transition-colors text-left"
          >
            <div className="relative shrink-0">
              <div className="size-12 rounded-full bg-[#fbbe30]/15 flex items-center justify-center">
                <Bell className="w-5 h-5 text-[#fbbe30]" />
              </div>
              {notifUnread > 0 && (
                <div className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 bg-rose-500 text-white text-[10px] font-bold rounded-full flex items-center justify-center">
                  {notifUnread > 99 ? '99+' : notifUnread}
                </div>
              )}
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-baseline justify-between mb-1">
                <span className="text-[13px] font-bold text-slate-900">通知</span>
                {recentNotifs.length > 0 && (
                  <span className="text-[11px] text-slate-400 shrink-0 ml-2">
                    {(() => {
                      const ts = new Date(recentNotifs[0].createdAt).getTime();
                      if (isNaN(ts)) return '';
                      const m = Math.floor((Date.now() - ts) / 60000);
                      if (m < 1) return '刚刚';
                      if (m < 60) return `${m}分钟前`;
                      return `${Math.floor(m / 60)}小时前`;
                    })()}
                  </span>
                )}
              </div>
              {recentNotifs.length > 0 ? (
                <div className="flex items-center gap-1.5">
                  {recentNotifs[0].type !== 'feedback_reply' && recentNotifs.map(n => {
                    const cfg = TYPE_ICON[n.type];
                    if (!cfg || n.type === 'feedback_reply') return null;
                    const Icon = cfg.icon;
                    return (
                      <div key={n.id} className={cn('size-4 rounded-full flex items-center justify-center shrink-0', cfg.bg)}>
                        <Icon className={cn('w-2.5 h-2.5', cfg.color)} />
                      </div>
                    );
                  })}
                  <span className="text-xs text-slate-400 truncate ml-0.5">
                    {recentNotifs[0].type === 'feedback_reply'
                      ? '您的反馈已收到官方回复'
                      : (() => {
                          const map: Record<string, string> = {
                            like_post: '赞了你的帖子',
                            comment_post: '评论了你的帖子',
                            favorite_post: '收藏了你的帖子',
                            follow: '关注了你',
                          };
                          return `${recentNotifs[0].fromUser.nickname} ${map[recentNotifs[0].type] ?? ''}`;
                        })()
                    }
                  </span>
                </div>
              ) : (
                <p className="text-xs text-slate-400">暂无通知</p>
              )}
            </div>
          </button>
        )}

        {loading ? (
          <div className="flex items-center justify-center h-48">
            <div className="w-6 h-6 border-2 border-[#fbbe30] border-t-transparent rounded-full animate-spin" />
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-48 gap-2">
            {query ? (
              <>
                <Search className="w-8 h-8 text-slate-200" />
                <p className="text-sm text-slate-400">没有找到"{query}"相关的对话</p>
              </>
            ) : (
              <>
                <MessageCircle className="w-10 h-10 text-slate-200" />
                <p className="text-sm text-slate-400">还没有消息，去和别人聊聊吧</p>
              </>
            )}
          </div>
        ) : (
          <div>
            {filtered.map((chat) => (
              <SwipeRow
                key={chat.id}
                chat={chat}
                query={query}
                onNavigate={(id) => navigate(`/chat/${id}`)}
                onPin={handlePin}
                onDelete={handleDelete}
                openId={openId}
                setOpenId={(id) => {
                  // close others when opening a new one
                  setOpenId(id);
                }}
              />
            ))}
          </div>
        )}
      </main>

      {/* Delete confirmation dialog */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center px-8" onClick={e => { e.stopPropagation(); setDeleteTarget(null); }}>
          <div className="absolute inset-0 bg-black/40" />
          <div className="relative bg-white rounded-2xl w-full max-w-xs overflow-hidden shadow-xl" onClick={e => e.stopPropagation()}>
            <div className="px-6 pt-6 pb-4 text-center">
              <div className="w-12 h-12 rounded-full bg-rose-50 flex items-center justify-center mx-auto mb-3">
                <Trash2 className="w-5 h-5 text-rose-500" />
              </div>
              <h3 className="text-base font-bold text-slate-900 mb-1">删除对话</h3>
              <p className="text-sm text-slate-500 leading-relaxed">
                删除后将清空与
                <span className="font-medium text-slate-700">「{deleteTargetChat?.name}」</span>
                的全部聊天记录，且无法恢复。
              </p>
            </div>
            <div className="flex border-t border-slate-100">
              <button
                onClick={() => setDeleteTarget(null)}
                className="flex-1 py-3.5 text-sm text-slate-500 font-medium active:bg-slate-50 transition-colors border-r border-slate-100"
              >
                取消
              </button>
              <button
                onClick={handleDeleteConfirm}
                disabled={deleting}
                className="flex-1 py-3.5 text-sm text-rose-500 font-bold active:bg-rose-50 transition-colors disabled:opacity-50"
              >
                {deleting ? '删除中…' : '确认删除'}
              </button>
            </div>
          </div>
        </div>
      )}
      {toastNode}
    </div>
  );
}

function highlightMatch(text: string, query: string) {
  if (!query) return text;
  const idx = text.indexOf(query);
  if (idx === -1) return text;
  return (
    <>
      {text.slice(0, idx)}
      <mark className="bg-[#fbbe30]/30 text-slate-900 rounded">{text.slice(idx, idx + query.length)}</mark>
      {text.slice(idx + query.length)}
    </>
  );
}
