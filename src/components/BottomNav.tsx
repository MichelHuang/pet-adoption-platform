import { Home, MessageSquare, Plus, MessageCircle, User, PawPrint, BookOpen, X } from 'lucide-react';
import { useLocation, Link, useNavigate } from 'react-router-dom';
import { useState, useEffect, useRef } from 'react';
import { cn } from '../lib/utils';
import { api } from '../lib/api';
import { useAuthStore } from '../stores/auth';
import { wsClient } from '../lib/wsClient';

export default function BottomNav() {
  const location  = useLocation();
  const navigate  = useNavigate();
  const path      = location.pathname;
  const [open, setOpen]           = useState(false);
  const [unread, setUnread]       = useState(0);   // 私信未读
  const [notifUnread, setNotifUnread] = useState(0); // 通知未读
  const isLoggedIn = useAuthStore(s => s.isLoggedIn);
  const timerRef  = useRef<ReturnType<typeof setInterval> | null>(null);

  // 初始拉取 + 30s 兜底轮询（私信 + 通知）
  useEffect(() => {
    if (!isLoggedIn) { setUnread(0); setNotifUnread(0); return; }
    const fetchAll = () => {
      api.messages.unreadCount().then(r => setUnread(r.count)).catch(() => {});
      api.notifications.unreadCount().then(r => setNotifUnread(r.count)).catch(() => {});
    };
    fetchAll();
    timerRef.current = setInterval(fetchAll, 30000);
    return () => { if (timerRef.current) clearInterval(timerRef.current); };
  }, [isLoggedIn]);

  // WS 实时：收到新消息立即 +1（不在聊天页时）
  useEffect(() => {
    if (!isLoggedIn) return;
    return wsClient.onMessage(() => {
      if (!location.pathname.startsWith('/chat/')) {
        setUnread(c => c + 1);
      }
    });
  }, [isLoggedIn, location.pathname]);

  // WS 实时：收到新通知立即 +1
  useEffect(() => {
    if (!isLoggedIn) return;
    return wsClient.onNotification(() => {
      setNotifUnread(c => c + 1);
    });
  }, [isLoggedIn]);

  // 路由切换时关闭发布菜单
  useEffect(() => { setOpen(false); }, [path]);

  // 路由切换时重新拉准确数（离开具体聊天页后同步最新未读数）
  useEffect(() => {
    if (!isLoggedIn) return;
    api.messages.unreadCount().then(r => setUnread(r.count)).catch(() => {});
    api.notifications.unreadCount().then(r => setNotifUnread(r.count)).catch(() => {});
  }, [path, isLoggedIn]);

  const navItems = [
    { name: '首页', icon: Home, path: '/home' },
    { name: '论坛', icon: MessageSquare, path: '/forum' },
    { name: '', icon: Plus, path: '', isSpecial: true },
    { name: '聊天', icon: MessageCircle, path: '/chat', badge: unread + notifUnread },
    { name: '我的', icon: User, path: '/profile' },
  ];

  const handlePublish = (route: string) => {
    setOpen(false);
    setTimeout(() => navigate(route), 180);
  };

  return (
    <>
      {/* Backdrop */}
      <div
        className={cn(
          'fixed inset-0 z-40 transition-all duration-300',
          open ? 'pointer-events-auto' : 'pointer-events-none'
        )}
        style={{ background: open ? 'rgba(0,0,0,0.45)' : 'rgba(0,0,0,0)', backdropFilter: open ? 'blur(4px)' : 'blur(0px)' }}
        onClick={() => setOpen(false)}
      />

      {/* Publish option cards */}
      <div className="fixed bottom-24 left-0 right-0 z-50 flex justify-center gap-4 px-8 pointer-events-none">
        <button
          onClick={() => handlePublish('/publish')}
          className={cn(
            'pointer-events-auto flex-1 max-w-[160px] bg-white rounded-3xl p-5 flex flex-col items-center gap-3 shadow-2xl active:scale-95 transition-all duration-300',
            open ? 'opacity-100 translate-y-0 scale-100' : 'opacity-0 translate-y-8 scale-90 pointer-events-none'
          )}
          style={{ transitionDelay: open ? '60ms' : '0ms' }}
        >
          <div className="w-14 h-14 rounded-2xl bg-[#fbbe30]/15 flex items-center justify-center">
            <PawPrint className="w-7 h-7 text-[#fbbe30]" strokeWidth={1.8} />
          </div>
          <div className="text-center">
            <p className="text-sm font-bold text-slate-900">发布领养</p>
            <p className="text-[10px] text-slate-400 mt-0.5">为宠物寻找新家</p>
          </div>
        </button>

        <button
          onClick={() => handlePublish('/publish-post')}
          className={cn(
            'pointer-events-auto flex-1 max-w-[160px] bg-white rounded-3xl p-5 flex flex-col items-center gap-3 shadow-2xl active:scale-95 transition-all duration-300',
            open ? 'opacity-100 translate-y-0 scale-100' : 'opacity-0 translate-y-8 scale-90 pointer-events-none'
          )}
          style={{ transitionDelay: open ? '120ms' : '0ms' }}
        >
          <div className="w-14 h-14 rounded-2xl bg-teal-50 flex items-center justify-center">
            <BookOpen className="w-7 h-7 text-teal-500" strokeWidth={1.8} />
          </div>
          <div className="text-center">
            <p className="text-sm font-bold text-slate-900">发布帖子</p>
            <p className="text-[10px] text-slate-400 mt-0.5">分享你的故事</p>
          </div>
        </button>
      </div>

      {/* Bottom nav bar */}
      <nav className="shrink-0 bg-white border-t border-slate-100 px-2 pb-6 pt-2 grid grid-cols-5 items-center z-50 relative">
        {navItems.map((item) => {
          if (item.isSpecial) {
            return (
              <div key="publish" className="flex justify-center -mt-6 z-50">
                <button
                  onClick={() => setOpen(v => !v)}
                  className={cn(
                    'flex items-center justify-center w-14 h-14 rounded-full shadow-lg shadow-[#fbbe30]/30 transition-all duration-300',
                    open ? 'bg-slate-700 rotate-45 scale-110' : 'bg-[#fbbe30] rotate-0 scale-100'
                  )}
                >
                  {open
                    ? <X className="w-7 h-7 text-white" strokeWidth={2.5} />
                    : <Plus className="w-8 h-8 text-white stroke-[3px]" />
                  }
                </button>
              </div>
            );
          }

          const isActive = path.startsWith(item.path);
          const badge    = (item as any).badge as number | undefined;

          return (
            <Link
              key={item.name}
              to={item.path}
              className={cn(
                'flex flex-col items-center gap-1 transition-colors relative',
                isActive ? 'text-[#fbbe30]' : 'text-slate-400'
              )}
            >
              <div className="relative">
                <item.icon className={cn('w-6 h-6', isActive && 'fill-current')} />
                {badge != null && badge > 0 && (
                  <span className="absolute -top-1 -right-1.5 min-w-[16px] h-4 bg-red-500 text-white text-[9px] font-bold rounded-full flex items-center justify-center px-1 leading-none">
                    {badge > 99 ? '99+' : badge}
                  </span>
                )}
              </div>
              <p className={cn('text-xs font-medium scale-90', isActive && 'font-bold')}>
                {item.name}
              </p>
            </Link>
          );
        })}
      </nav>
    </>
  );
}
