import { useState, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Share, MapPin, X, Link as LinkIcon, MessageSquare, Loader2 } from 'lucide-react';
import { cn } from '../lib/utils';
import { api } from '../lib/api';
import { useAuthStore } from '../stores/auth';
import { Toast } from '../components/Toast';

interface ShareChannel {
  id: string; label: string; iconClassName: string; iconColor: string;
}
const SHARE_CHANNELS: ShareChannel[] = [
  { id: 'qq',       label: 'QQ',       iconClassName: 'iconfont icon-QQ',       iconColor: 'text-[#12B7F5]' },
  { id: 'wechat',   label: '微信',     iconClassName: 'iconfont icon-weixin',    iconColor: 'text-[#07C160]' },
  { id: 'telegram', label: 'Telegram', iconClassName: 'iconfont icon-telegram',  iconColor: 'text-[#0088CC]' },
  { id: 'whatsapp', label: 'WhatsApp', iconClassName: 'iconfont icon-whatsapp', iconColor: 'text-[#25D366]' },
  { id: 'email',    label: '邮箱',     iconClassName: 'iconfont icon-email',     iconColor: 'text-[#FBBE30]' },
];

const STATUS_LABEL: Record<number, string> = { 0: '找家中', 1: '已领养', 2: '已下架' };

type Tab = 'pets' | 'posts';

interface UserPublicProfile {
  id: number;
  nickname: string;
  avatar: string | null;
  bio: string | null;
  locationName: string | null;
  joinedDays: number;
  publishedCount: number;
  adoptedCount: number;
  pets: {
    id: number; name: string; category: string; age: string;
    gender: number; images: string[]; status: number; locationName: string;
  }[];
  posts: {
    id: number; title: string; content: string; images: unknown;
    viewCount: number; createdAt: string; likeCount: number; commentCount: number;
  }[];
}

function timeAgo(dateStr: string): string {
  const diff = Date.now() - new Date(dateStr).getTime();
  const days = Math.floor(diff / 86400000);
  if (days === 0) return '今天';
  if (days === 1) return '1天前';
  if (days < 7)  return `${days}天前`;
  if (days < 30) return `${Math.floor(days / 7)}周前`;
  if (days < 365) return `${Math.floor(days / 30)}个月前`;
  return `${Math.floor(days / 365)}年前`;
}

export default function UserProfile() {
  const { id } = useParams<{ id: string }>();
  const navigate   = useNavigate();
  const myId       = useAuthStore(s => s.user?.id);

  const [profile,   setProfile]   = useState<UserPublicProfile | null>(null);
  const [loading,   setLoading]   = useState(true);
  const [error,     setError]     = useState('');
  const [activeTab, setActiveTab] = useState<Tab>('pets');
  const [showShare, setShowShare] = useState(false);
  const [toast,     setToast]     = useState('');

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 1800);
  };

  useEffect(() => {
    if (!id) return;
    setLoading(true);
    setError('');
    api.users.getProfile(Number(id))
      .then(setProfile)
      .catch((e: any) => setError(e?.status === 404 ? '用户不存在' : '加载失败，请重试'))
      .finally(() => setLoading(false));
  }, [id]);

  const handleShare = (channel: ShareChannel) => {
    showToast(`已分享至 ${channel.label}`);
    setShowShare(false);
  };

  const handleCopyLink = () => {
    showToast('链接已复制');
    setShowShare(false);
  };

  const isSelf = myId !== undefined && myId === profile?.id;

  return (
    <div className="flex flex-col h-full bg-[#f8f7f5]">
      <header className="shrink-0 flex items-center justify-between px-4 py-3 bg-white border-b border-slate-100 z-20">
        <div className="flex items-center gap-1">
          <button onClick={() => navigate(-1)} className="flex size-8 items-center justify-center active:scale-95 -ml-2 text-slate-900">
            <ArrowLeft className="w-5 h-5" />
          </button>
          <h2 className="text-lg font-bold text-slate-900">主页</h2>
        </div>
        <button onClick={() => setShowShare(true)} className="flex size-8 items-center justify-center rounded-full hover:bg-slate-100 active:scale-95">
          <Share className="w-5 h-5 text-slate-900" />
        </button>
      </header>

      {loading && (
        <div className="flex-1 flex items-center justify-center">
          <Loader2 className="w-7 h-7 text-slate-300 animate-spin" />
        </div>
      )}

      {error && (
        <div className="flex-1 flex items-center justify-center text-slate-400 text-sm">{error}</div>
      )}

      {profile && !loading && (
        <main className="flex-1 overflow-y-auto">
          {/* Profile card */}
          <div className="bg-white px-5 pt-8 pb-6 flex flex-col items-center text-center">
            <div className="relative mb-4">
              {profile.avatar
                ? <img src={profile.avatar} className="w-24 h-24 rounded-full object-cover border-4 border-white shadow-md" />
                : <div className="w-24 h-24 rounded-full bg-slate-100 border-4 border-white shadow-md flex items-center justify-center text-3xl font-bold text-slate-400">{profile.nickname.charAt(0)}</div>
              }
              <div className="absolute bottom-1 right-1 w-4 h-4 bg-green-500 border-2 border-white rounded-full" />
            </div>

            <h1 className="text-xl font-bold text-slate-900 mb-2">{profile.nickname}</h1>

            {profile.locationName && (
              <div className="flex items-center gap-1 text-slate-500 text-xs mb-3">
                <MapPin className="w-3 h-3" />
                <span>{profile.locationName}</span>
              </div>
            )}

            {profile.bio && (
              <p className="text-slate-500 text-xs leading-relaxed max-w-[260px] mb-5">{profile.bio}</p>
            )}

            {/* Stats */}
            <div className="w-full grid grid-cols-3 divide-x divide-slate-100 border border-slate-100 rounded-2xl overflow-hidden bg-[#fdfcf9]">
              {[
                { label: '发布宠物', value: profile.publishedCount },
                { label: '成功送养', value: profile.adoptedCount },
                { label: '加入天数', value: profile.joinedDays },
              ].map(item => (
                <div key={item.label} className="flex flex-col items-center py-3">
                  <span className="text-lg font-bold text-slate-900">{item.value}</span>
                  <span className="text-[10px] text-slate-400 mt-0.5">{item.label}</span>
                </div>
              ))}
            </div>

            {/* 发私信按钮：自己主页隐藏 */}
            {!isSelf && (
              <button
                onClick={() => navigate(`/chat/${profile.id}`)}
                className="mt-4 w-full h-11 rounded-xl border border-slate-200 text-slate-700 text-sm font-bold flex items-center justify-center gap-2 active:scale-[0.98] transition-all hover:bg-slate-50"
              >
                <MessageSquare className="w-4 h-4" />
                发私信
              </button>
            )}
          </div>

          {/* Tabs */}
          <div className="mt-2 bg-white sticky top-0 z-10 border-b border-slate-100">
            <div className="flex px-5">
              {(['pets', 'posts'] as Tab[]).map(tab => (
                <button
                  key={tab}
                  onClick={() => setActiveTab(tab)}
                  className={cn(
                    'flex-1 py-3.5 text-sm font-bold transition-colors relative',
                    activeTab === tab ? 'text-slate-900' : 'text-slate-400'
                  )}
                >
                  {tab === 'pets' ? `领养 (${profile.pets.length})` : `帖子 (${profile.posts.length})`}
                  {activeTab === tab && (
                    <span className="absolute bottom-0 left-1/2 -translate-x-1/2 w-8 h-0.5 bg-[#fbbe30] rounded-full" />
                  )}
                </button>
              ))}
            </div>
          </div>

          {/* Pet grid */}
          {activeTab === 'pets' && (
            <div className="px-4 py-4 grid grid-cols-2 gap-3">
              {profile.pets.length === 0 && (
                <p className="col-span-2 text-center text-slate-400 text-sm py-10">暂无发布的宠物</p>
              )}
              {profile.pets.map(pet => {
                const imgs = Array.isArray(pet.images) ? pet.images as string[] : [];
                const cover = imgs[0] || '';
                const statusLabel = STATUS_LABEL[pet.status] ?? '找家中';
                const isActive = pet.status === 0;
                return (
                  <button
                    key={pet.id}
                    onClick={() => navigate(`/pet/${pet.id}`)}
                    className="bg-white rounded-2xl overflow-hidden shadow-sm border border-slate-100 text-left active:scale-[0.98] transition-transform"
                  >
                    <div className="aspect-square w-full relative bg-slate-100">
                      {cover
                        ? <img src={cover} alt={pet.name} className="w-full h-full object-cover" />
                        : <div className="w-full h-full flex items-center justify-center text-slate-300 text-3xl">🐾</div>
                      }
                      <span className={cn(
                        'absolute top-2 right-2 text-[10px] font-bold px-2 py-0.5 rounded-full',
                        isActive ? 'bg-[#fbbe30] text-slate-900' : 'bg-slate-100 text-slate-500'
                      )}>
                        {statusLabel}
                      </span>
                    </div>
                    <div className="px-3 py-2.5">
                      <p className="text-sm font-bold text-slate-900">{pet.name}</p>
                      <p className="text-[11px] text-slate-400 mt-0.5">{pet.category} · {pet.age}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {/* Posts list */}
          {activeTab === 'posts' && (
            <div className="px-4 py-4 space-y-3">
              {profile.posts.length === 0 && (
                <p className="text-center text-slate-400 text-sm py-10">暂无发布的帖子</p>
              )}
              {profile.posts.map(post => {
                const imgs = Array.isArray(post.images) ? post.images as string[] : [];
                return (
                  <div
                    key={post.id}
                    onClick={() => navigate(`/post/${post.id}`)}
                    className="bg-white rounded-2xl p-4 shadow-sm border border-slate-100 active:scale-[0.99] transition-transform cursor-pointer"
                  >
                    <div className="flex gap-3">
                      <div className="flex-1 min-w-0">
                        <h3 className="text-sm font-bold text-slate-900 leading-snug mb-1.5 line-clamp-2">{post.title}</h3>
                        <p className="text-xs text-slate-400 leading-relaxed line-clamp-2">{post.content}</p>
                      </div>
                      {imgs[0] && (
                        <img src={imgs[0]} alt="" className="w-16 h-16 rounded-xl object-cover shrink-0" />
                      )}
                    </div>
                    <div className="flex items-center justify-between mt-3 pt-3 border-t border-slate-50">
                      <span className="text-[10px] text-slate-400">{timeAgo(post.createdAt)}</span>
                      <div className="flex items-center gap-3 text-[10px] text-slate-400">
                        <span>❤️ {post.likeCount}</span>
                        <span>💬 {post.commentCount}</span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <div className="h-6" />
        </main>
      )}

      {/* Share sheet */}
      {showShare && (
        <div className="fixed inset-0 z-50 flex items-end justify-center" onClick={() => setShowShare(false)}>
          <div className="absolute inset-0 bg-black/40" />
          <div onClick={e => e.stopPropagation()} className="relative w-full bg-white rounded-t-3xl px-5 pt-3 pb-6 shadow-2xl">
            <div className="flex justify-center mb-2"><div className="w-10 h-1 rounded-full bg-slate-200" /></div>
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-bold text-slate-900">分享到</h3>
              <button onClick={() => setShowShare(false)} className="size-7 rounded-full bg-slate-100 flex items-center justify-center active:scale-95">
                <X className="w-4 h-4 text-slate-500" />
              </button>
            </div>
            <div className="grid grid-cols-5 gap-3 mb-5">
              {SHARE_CHANNELS.map(channel => (
                <button key={channel.id} onClick={() => handleShare(channel)} className="flex flex-col items-center gap-2 active:scale-95 transition-transform">
                  <i className={cn(channel.iconClassName, channel.iconColor)} style={{ fontSize: '36px', lineHeight: 1 }} />
                  <span className="text-[11px] text-slate-700">{channel.label}</span>
                </button>
              ))}
            </div>
            <button onClick={handleCopyLink} className="w-full h-12 rounded-xl bg-slate-100 text-slate-700 text-sm font-medium flex items-center justify-center gap-2 active:scale-[0.98] transition-all">
              <LinkIcon className="w-4 h-4" />
              复制链接
            </button>
          </div>
        </div>
      )}

      {toast && <Toast message={toast} />}

      <style>{`
        @keyframes fadeIn  { from { opacity: 0; } to { opacity: 1; } }
        @keyframes slideUp { from { transform: translateY(100%); } to { transform: translateY(0); } }
      `}</style>
    </div>
  );
}
