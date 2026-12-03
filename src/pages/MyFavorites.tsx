import { useState, useEffect } from 'react';
import { ArrowLeft, Heart, MapPin } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { cn } from '../lib/utils';
import { api, Pet, ForumPost } from '../lib/api';
import { useToast } from '../components/Toast';

type Tab = 'pet' | 'post';

export default function MyFavorites() {
  const navigate = useNavigate();
  const { show: showToast, node: toastNode } = useToast();
  const [tab, setTab] = useState<Tab>('pet');
  const [pets, setPets] = useState<Pet[]>([]);
  const [posts, setPosts] = useState<ForumPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [removeTarget, setRemoveTarget] = useState<{ id: number; type: Tab } | null>(null);
  const [removing, setRemoving] = useState(false);

  useEffect(() => {
    setLoading(true);
    Promise.allSettled([
      api.pets.favorites(),
      api.posts.myFavorites(),
    ]).then(([pRes, poRes]) => {
      if (pRes.status === 'fulfilled') setPets(pRes.value);
      if (poRes.status === 'fulfilled') setPosts(poRes.value);
    }).finally(() => setLoading(false));
  }, []);

  const handleRemove = async () => {
    if (!removeTarget || removing) return;
    setRemoving(true);
    try {
      if (removeTarget.type === 'pet') {
        await api.pets.toggleFavorite(removeTarget.id);
        setPets(prev => prev.filter(p => p.id !== removeTarget.id));
      } else {
        await api.posts.favorite(removeTarget.id);
        setPosts(prev => prev.filter(p => p.id !== removeTarget.id));
      }
      setRemoveTarget(null);
      showToast('已取消收藏', 'success');
    } finally {
      setRemoving(false);
    }
  };

  const targetName = removeTarget?.type === 'pet'
    ? pets.find(p => p.id === removeTarget.id)?.name
    : posts.find(p => p.id === removeTarget?.id)?.title.slice(0, 12) + '…';

  const count = tab === 'pet' ? pets.length : posts.length;

  return (
    <div className="flex flex-col h-full bg-[#f8f7f5]">
      <header className="shrink-0 flex items-center justify-between px-4 py-3 bg-white border-b border-slate-100 z-20">
        <div className="flex items-center gap-1">
          <button onClick={() => navigate(-1)} className="flex size-8 items-center justify-center active:scale-95 transition-transform -ml-2">
            <ArrowLeft className="w-5 h-5" />
          </button>
          <h2 className="text-lg font-bold text-slate-900">我的收藏</h2>
        </div>
        <span className="text-xs text-slate-400">{count} 个{tab === 'pet' ? '宠物' : '帖子'}</span>
      </header>

      {/* Tab bar */}
      <div className="shrink-0 flex bg-white border-b border-slate-100 px-4">
        {([{ value: 'pet', label: '领养宠物' }, { value: 'post', label: '帖子' }] as { value: Tab; label: string }[]).map(t => (
          <button key={t.value} onClick={() => setTab(t.value)} className="relative py-3 mr-6">
            <span className={cn('text-sm font-medium transition-colors', tab === t.value ? 'text-slate-900 font-bold' : 'text-slate-400')}>
              {t.label}
            </span>
            {tab === t.value && <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-[#fbbe30] rounded-full" />}
          </button>
        ))}
      </div>

      <main className="flex-1 overflow-y-auto p-3">
        {loading ? (
          <div className="flex justify-center py-20">
            <div className="w-6 h-6 border-2 border-[#fbbe30] border-t-transparent rounded-full animate-spin" />
          </div>
        ) : tab === 'pet' ? (
          pets.length === 0 ? <Empty label="还没有收藏的宠物" /> : (
            <div className="columns-2 gap-3">
              {pets.map(pet => {
                const imgs = Array.isArray(pet.images) ? pet.images : [];
                const cover = imgs[0] ?? '';
                return (
                  <div
                    key={pet.id}
                    className="break-inside-avoid mb-3 bg-white rounded-2xl overflow-hidden shadow-sm border border-slate-100/80 cursor-pointer active:scale-[0.98] transition-transform"
                    onClick={() => navigate(`/pet/${pet.id}`)}
                  >
                    <div className="relative w-full aspect-[4/5] bg-slate-100">
                      {cover && <img src={cover} alt={pet.name} className="w-full h-full object-cover" />}
                      <div className="absolute top-2 left-2 bg-[#fbbe30] text-slate-900 text-[9px] font-bold px-2 py-0.5 rounded-full">领养</div>
                      {pet.status === 1 && (
                        <div className="absolute inset-0 bg-black/40 flex items-center justify-center">
                          <span className="text-white text-xs font-bold bg-black/50 px-3 py-1 rounded-full">已找到家 🏠</span>
                        </div>
                      )}
                      <button
                        onClick={e => { e.stopPropagation(); setRemoveTarget({ id: pet.id, type: 'pet' }); }}
                        className="absolute top-2 right-2 size-7 rounded-full bg-white/80 backdrop-blur-sm flex items-center justify-center active:scale-90 transition-transform shadow-sm"
                      >
                        <Heart className="w-3.5 h-3.5 text-rose-500 fill-rose-500" />
                      </button>
                    </div>
                    <div className="px-2.5 pt-2 pb-2.5">
                      <div className="flex items-center justify-between mb-0.5">
                        <h3 className="text-[13px] font-bold text-slate-900">{pet.name}</h3>
                        <span className={cn('text-[10px] px-1.5 py-0.5 rounded-full font-medium', pet.gender === 1 ? 'bg-sky-50 text-sky-500' : 'bg-rose-50 text-rose-400')}>
                          {pet.gender === 1 ? '公' : '母'}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-400 mb-1.5">{pet.breed ?? pet.category} · {pet.age}</p>
                      <div className="flex items-center gap-0.5 text-slate-400">
                        <MapPin className="w-2.5 h-2.5 shrink-0" />
                        <span className="text-[10px] truncate">{pet.locationName}</span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )
        ) : (
          posts.length === 0 ? <Empty label="还没有收藏的帖子" /> : (
            <div className="columns-2 gap-3">
              {posts.map(post => {
                const imgs = Array.isArray(post.images) ? post.images as string[] : [];
                const cover = imgs[0] ?? '';
                return (
                  <div
                    key={post.id}
                    className="break-inside-avoid mb-3 bg-white rounded-xl overflow-hidden shadow-sm border border-[#fbbe30]/5 cursor-pointer active:scale-[0.98] transition-transform"
                    onClick={() => navigate(`/forum/${post.id}`)}
                  >
                    {cover && <img src={cover} alt={post.title} className="w-full object-cover" />}
                    <button
                      onClick={e => { e.stopPropagation(); setRemoveTarget({ id: post.id, type: 'post' }); }}
                      className="absolute top-1.5 right-1.5 size-6 rounded-full bg-white/80 backdrop-blur-sm flex items-center justify-center active:scale-90 transition-transform shadow-sm"
                    >
                      <Heart className="w-3 h-3 text-rose-500 fill-rose-500" />
                    </button>
                    <div className="p-2">
                      <p className="text-xs font-bold text-slate-800 line-clamp-2 mb-2 leading-snug">{post.title}</p>
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-1.5">
                          <img
                            src={post.user.avatar || `https://api.dicebear.com/7.x/thumbs/svg?seed=${post.user.id}`}
                            className="w-4 h-4 rounded-full object-cover bg-slate-100"
                          />
                          <span className="text-[10px] text-slate-500 font-medium">{post.user.nickname}</span>
                        </div>
                        <div className="flex items-center gap-0.5 text-slate-400">
                          <Heart className="w-3 h-3 text-rose-500 fill-rose-500" />
                          <span className="text-[10px] font-medium">{post.likeCount >= 1000 ? (post.likeCount / 1000).toFixed(1) + 'k' : post.likeCount}</span>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )
        )}
      </main>

      {/* Remove confirmation */}
      {removeTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center px-8">
          <div className="absolute inset-0 bg-black/40" onClick={() => setRemoveTarget(null)} />
          <div className="relative bg-white rounded-2xl w-full max-w-xs overflow-hidden shadow-xl">
            <div className="px-6 pt-6 pb-4 text-center">
              <div className="w-12 h-12 rounded-full bg-rose-50 flex items-center justify-center mx-auto mb-3">
                <Heart className="w-5 h-5 text-rose-400" />
              </div>
              <h3 className="text-base font-bold text-slate-900 mb-1">取消收藏</h3>
              <p className="text-sm text-slate-500 leading-relaxed">确定要取消收藏<span className="font-medium text-slate-700">「{targetName}」</span>吗？</p>
            </div>
            <div className="flex border-t border-slate-100">
              <button onClick={() => setRemoveTarget(null)} className="flex-1 py-3.5 text-sm text-slate-500 font-medium border-r border-slate-100 active:bg-slate-50">取消</button>
              <button onClick={handleRemove} disabled={removing} className="flex-1 py-3.5 text-sm text-rose-500 font-bold active:bg-rose-50 disabled:opacity-50">
                {removing ? '取消中…' : '确认取消'}
              </button>
            </div>
          </div>
        </div>
      )}

      {toastNode}
    </div>
  );
}

function Empty({ label }: { label: string }) {
  return (
    <div className="flex flex-col items-center justify-center py-20 gap-3">
      <Heart className="w-12 h-12 text-slate-200" />
      <p className="text-sm text-slate-400">{label}</p>
    </div>
  );
}
