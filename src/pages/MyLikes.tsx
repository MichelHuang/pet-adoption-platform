import { useState, useEffect } from 'react';
import { ArrowLeft, Heart, TrendingUp, ArrowUpDown } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { api } from '../lib/api';
import { useAuthStore } from '../stores/auth';

type PostItem = {
  id: number;
  title: string;
  images: unknown;
  createdAt: string;
  likeCount: number;
};

type SortKey = 'likes' | 'date';

export default function MyLikes() {
  const navigate = useNavigate();
  const user     = useAuthStore(s => s.user);
  const [posts,    setPosts]    = useState<PostItem[]>([]);
  const [total,    setTotal]    = useState(0);
  const [loading,  setLoading]  = useState(true);
  const [sort, setSort] = useState<SortKey>('likes');

  useEffect(() => {
    if (!user?.id) return;
    setLoading(true);
    api.users.getProfile(user.id)
      .then(p => {
        const pr = p as any;
        setPosts(pr.posts ?? []);
        setTotal(pr.totalLikesReceived ?? 0);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [user?.id]);

  const sorted = [...posts]
    .sort((a, b) => sort === 'likes' ? b.likeCount - a.likeCount : b.createdAt.localeCompare(a.createdAt))
    .slice(0, 5);

  return (
    <div className="flex flex-col h-full bg-[#f8f7f5]">
      {/* Header */}
      <header className="shrink-0 flex items-center px-4 py-3 bg-white border-b border-slate-100">
        <button onClick={() => navigate(-1)} className="flex size-8 items-center justify-center active:scale-95 transition-transform -ml-2 mr-1">
          <ArrowLeft className="w-5 h-5" />
        </button>
        <h2 className="text-lg font-bold text-slate-900">获赞</h2>
      </header>

      <main className="flex-1 overflow-y-auto">
        {/* Hero */}
        <div className="bg-white px-6 py-8 flex flex-col items-center border-b border-slate-100">
          <div className="w-16 h-16 rounded-full bg-rose-50 flex items-center justify-center mb-4">
            <Heart className="w-8 h-8 text-rose-500 fill-rose-500" />
          </div>
          <p className="text-[13px] text-slate-400 mb-1">累计获得点赞</p>
          <p className="text-5xl font-bold text-slate-900 tracking-tight">{total.toLocaleString()}</p>
          {total > 0 && (
            <p className="mt-3 text-xs text-[#b8900a] bg-[#fbbe30]/10 px-4 py-1.5 rounded-full font-medium">
              感谢大家的认可 ✨
            </p>
          )}
        </div>

        {/* Sort bar */}
        <div className="flex items-center justify-between px-4 bg-white border-b border-slate-100">
          <span className="py-3 text-sm font-bold text-slate-900">我的帖子获赞</span>
          <button
            onClick={() => setSort(s => s === 'likes' ? 'date' : 'likes')}
            className="flex items-center gap-1 text-[11px] text-slate-400 font-medium active:text-slate-600 transition-colors"
          >
            <ArrowUpDown className="w-3 h-3" />
            {sort === 'likes' ? '按点赞' : '按时间'}
          </button>
        </div>

        {/* List */}
        <div className="px-4 py-3 space-y-2.5">
          {loading ? (
            <div className="flex justify-center py-10">
              <div className="w-6 h-6 border-2 border-[#fbbe30] border-t-transparent rounded-full animate-spin" />
            </div>
          ) : sorted.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 gap-3">
              <Heart className="w-12 h-12 text-slate-200" />
              <p className="text-sm text-slate-400">还没有发布过帖子</p>
            </div>
          ) : (
            <>
              {sorted.map((post, idx) => {
                const imgs = Array.isArray(post.images) ? post.images as string[] : [];
                const cover = imgs[0] ?? '';
                return (
                  <div
                    key={post.id}
                    onClick={() => navigate(`/forum/${post.id}`)}
                    className="bg-white rounded-2xl p-3 border border-slate-100 flex gap-3 items-center cursor-pointer active:scale-[0.99] transition-transform"
                  >
                    {/* Rank */}
                    <div className={`shrink-0 w-5 text-center text-sm font-bold ${idx === 0 ? 'text-[#fbbe30]' : 'text-slate-300'}`}>
                      {idx + 1}
                    </div>
                    {/* Thumbnail */}
                    <div className="w-14 h-14 rounded-xl overflow-hidden shrink-0 bg-slate-100 flex items-center justify-center text-2xl">
                      {cover
                        ? <img src={cover} alt={post.title} className="w-full h-full object-cover" />
                        : '📝'
                      }
                    </div>
                    {/* Info */}
                    <div className="flex-1 min-w-0">
                      <h4 className="text-[13px] font-semibold text-slate-900 line-clamp-2 leading-snug mb-1">{post.title}</h4>
                      <p className="text-[11px] text-slate-400">{new Date(post.createdAt).toLocaleDateString('zh-CN')}</p>
                    </div>
                    {/* Likes */}
                    <div className="shrink-0 flex flex-col items-center gap-0.5">
                      <div className="flex items-center gap-1">
                        <Heart className="w-3.5 h-3.5 text-rose-500 fill-rose-500" />
                        <span className="text-sm font-bold text-slate-700">{post.likeCount}</span>
                      </div>
                      {sort === 'likes' && idx < sorted.length - 1 && post.likeCount > 0 && (
                        <div className="flex items-center gap-0.5 text-emerald-500">
                          <TrendingUp className="w-2.5 h-2.5" />
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </>
          )}
        </div>
      </main>
    </div>
  );
}
