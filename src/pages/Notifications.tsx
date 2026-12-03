import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Heart, MessageCircle, Bookmark, UserPlus, Check, Archive, ChevronDown, ChevronUp, PawPrint, FileText, Truck, Camera } from 'lucide-react';
import { api, Notification } from '../lib/api';
import { cn } from '../lib/utils';
import { wsClient } from '../lib/wsClient';

function timeAgo(iso: string) {
  const diff = Date.now() - new Date(iso).getTime();
  const m = Math.floor(diff / 60000);
  if (m < 1)  return '刚刚';
  if (m < 60) return `${m}分钟前`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}小时前`;
  const d = Math.floor(h / 24);
  if (d < 30) return `${d}天前`;
  return new Date(iso).toLocaleDateString('zh-CN');
}

const MS_24H = 24 * 60 * 60 * 1000;

function isArchived(n: Notification) {
  return n.isRead && Date.now() - new Date(n.createdAt).getTime() > MS_24H;
}

const TYPE_CONFIG: Record<string, { icon: React.ReactNode; color: string; text: string }> = {
  like_post:     { icon: <Heart className="w-3.5 h-3.5" />,        color: 'bg-rose-100 text-rose-500',          text: '赞了你的帖子' },
  comment_post:  { icon: <MessageCircle className="w-3.5 h-3.5" />, color: 'bg-blue-100 text-blue-500',         text: '评论了你的帖子' },
  favorite_post: { icon: <Bookmark className="w-3.5 h-3.5" />,      color: 'bg-amber-100 text-amber-500',       text: '收藏了你的帖子' },
  follow:        { icon: <UserPlus className="w-3.5 h-3.5" />,      color: 'bg-green-100 text-green-500',       text: '关注了你' },
  feedback_reply:      { icon: <MessageCircle className="w-3.5 h-3.5" />, color: 'bg-[#fbbe30]/20 text-[#b8900a]', text: '您的反馈已收到官方回复' },
  application_received:{ icon: <PawPrint className="w-3.5 h-3.5" />,     color: 'bg-[#fbbe30]/20 text-[#b8900a]', text: '有人申请领养您的宠物' },
  application_approved:{ icon: <PawPrint className="w-3.5 h-3.5" />,     color: 'bg-emerald-100 text-emerald-600', text: '您的领养申请已通过！' },
  application_rejected:{ icon: <PawPrint className="w-3.5 h-3.5" />,     color: 'bg-rose-100 text-rose-500',       text: '您的领养申请未通过' },
  agreement_to_sign:   { icon: <FileText className="w-3.5 h-3.5" />,     color: 'bg-blue-100 text-blue-600',       text: '请签署电子领养协议' },
  agreement_signed:    { icon: <FileText className="w-3.5 h-3.5" />,     color: 'bg-blue-100 text-blue-600',       text: '领养人已签署协议，请确认' },
  agreement_completed: { icon: <FileText className="w-3.5 h-3.5" />,     color: 'bg-emerald-100 text-emerald-600', text: '电子协议已完成签署' },
  handover_sent:       { icon: <Truck className="w-3.5 h-3.5" />,        color: 'bg-[#fbbe30]/20 text-[#b8900a]', text: '宠物已寄出，请注意查收' },
  handover_scheduled:  { icon: <Truck className="w-3.5 h-3.5" />,        color: 'bg-[#fbbe30]/20 text-[#b8900a]', text: '宠主已预约面交时间' },
  handover_completed:  { icon: <Truck className="w-3.5 h-3.5" />,        color: 'bg-emerald-100 text-emerald-600', text: '交接已完成！' },
  followup_received:   { icon: <Camera className="w-3.5 h-3.5" />,       color: 'bg-purple-100 text-purple-500',   text: '收到领养回访照片' },
};

function NotifItem({ n, onClick }: { n: Notification; onClick: (n: Notification) => void }) {
  const cfg = TYPE_CONFIG[n.type] ?? { icon: null, color: 'bg-slate-100 text-slate-400', text: n.type };
  return (
    <button
      onClick={() => onClick(n)}
      className={cn(
        'w-full flex items-center gap-3 px-4 py-3.5 text-left transition-colors active:bg-slate-50',
        !n.isRead && 'bg-[#fbbe30]/5'
      )}
    >
      <div className="relative shrink-0">
        {n.type === 'feedback_reply' ? (
          <div className="w-11 h-11 rounded-full bg-[#fbbe30]/20 flex items-center justify-center text-xl">🐾</div>
        ) : (
          <img
            src={n.fromUser.avatar || `https://api.dicebear.com/7.x/thumbs/svg?seed=${n.fromUser.id}`}
            className="w-11 h-11 rounded-full object-cover bg-slate-100"
          />
        )}
        <span className={cn('absolute -bottom-0.5 -right-0.5 w-5 h-5 rounded-full flex items-center justify-center', cfg.color)}>
          {cfg.icon}
        </span>
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-sm text-slate-800 leading-snug">
          <span className="font-semibold">{n.type === 'feedback_reply' ? '客服通知' : n.fromUser.nickname}</span>{' '}{cfg.text}
        </p>
        <p className="text-xs text-slate-400 mt-0.5">{timeAgo(n.createdAt)}</p>
      </div>
      {!n.isRead
        ? <span className="shrink-0 w-2 h-2 rounded-full bg-red-400" />
        : <Check className="shrink-0 w-4 h-4 text-slate-200" />
      }
    </button>
  );
}

export default function Notifications() {
  const navigate = useNavigate();
  const [list, setList]             = useState<Notification[]>([]);
  const [unreadCount, setUnread]    = useState(0);
  const [loading, setLoading]       = useState(true);
  const [markingAll, setMarkingAll] = useState(false);
  const [showArchive, setShowArchive] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.notifications.list();
      setList(res.list);
      setUnread(res.unreadCount);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  // 实时推送：WS 收到新通知时插入列表顶部
  useEffect(() => {
    return wsClient.onNotification((notif: Notification) => {
      setList(prev => [notif, ...prev]);
      setUnread(c => c + 1);
    });
  }, []);

  const handleRead = async (n: Notification) => {
    if (!n.isRead) {
      await api.notifications.read(n.id);
      setList(prev => prev.map(x => x.id === n.id ? { ...x, isRead: true } : x));
      setUnread(c => Math.max(0, c - 1));
    }
    if (n.type === 'feedback_reply') {
      navigate(`/feedback?tab=history&openId=${n.targetId}`);
    } else if (n.type === 'follow') {
      navigate(`/user/${n.fromUserId}`);
    } else if (['application_received', 'agreement_signed', 'followup_received'].includes(n.type)) {
      // 这些通知发给宠主，跳转到宠主视图
      navigate(`/incoming-application/${n.targetId}`);
    } else if (['application_approved', 'application_rejected', 'agreement_to_sign',
                'agreement_completed', 'handover_sent', 'handover_scheduled', 'handover_completed'].includes(n.type)) {
      // 这些通知发给申请人，跳转到申请人视图
      navigate(`/application/${n.targetId}`);
    } else if (n.targetId) {
      navigate(`/forum/${n.targetId}`);
    }
  };

  const handleReadAll = async () => {
    if (markingAll || unreadCount === 0) return;
    setMarkingAll(true);
    await api.notifications.readAll();
    setList(prev => prev.map(x => ({ ...x, isRead: true })));
    setUnread(0);
    setMarkingAll(false);
  };

  const active   = list.filter(n => !isArchived(n));
  const archived = list.filter(n => isArchived(n));

  return (
    <div className="flex flex-col h-full bg-[#fdfcf9]">
      <header className="shrink-0 flex items-center justify-between px-4 py-3 bg-white border-b border-slate-100">
        <button onClick={() => navigate(-1)} className="flex size-8 items-center justify-center -ml-2">
          <ArrowLeft className="w-5 h-5 text-slate-900" />
        </button>
        <h2 className="text-base font-bold text-slate-900">通知</h2>
        <button
          onClick={handleReadAll}
          disabled={unreadCount === 0 || markingAll}
          className={cn('text-xs font-medium transition-colors', unreadCount > 0 ? 'text-[#fbbe30]' : 'text-slate-300')}
        >
          {markingAll ? '处理中…' : '全部已读'}
        </button>
      </header>

      <main className="flex-1 overflow-y-auto">
        {loading ? (
          <div className="flex justify-center py-16">
            <div className="w-6 h-6 border-2 border-[#fbbe30] border-t-transparent rounded-full animate-spin" />
          </div>
        ) : (
          <>
            {/* 主列表 */}
            {active.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-20 gap-3">
                <span className="text-4xl">🔔</span>
                <p className="text-sm text-slate-400">暂无新通知</p>
              </div>
            ) : (
              <div className="divide-y divide-slate-50">
                {active.map(n => <NotifItem key={n.id} n={n} onClick={handleRead} />)}
              </div>
            )}

            {/* 归档入口 */}
            {archived.length > 0 && (
              <div className="mt-2">
                <button
                  onClick={() => setShowArchive(v => !v)}
                  className="w-full flex items-center justify-between px-4 py-3 text-xs text-slate-400 active:bg-slate-50 transition-colors"
                >
                  <span className="flex items-center gap-1.5">
                    <Archive className="w-3.5 h-3.5" />
                    归档通知（{archived.length} 条）
                  </span>
                  {showArchive
                    ? <ChevronUp className="w-3.5 h-3.5" />
                    : <ChevronDown className="w-3.5 h-3.5" />
                  }
                </button>

                {showArchive && (
                  <div className="divide-y divide-slate-50 opacity-60">
                    {archived.map(n => <NotifItem key={n.id} n={n} onClick={handleRead} />)}
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}




