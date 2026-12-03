import { useState, useEffect } from 'react';
import { ArrowLeft, Eye, Heart, Plus, MoreHorizontal, X, Edit3, ArrowDownCircle, Trash2, BookOpen } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { cn } from '../lib/utils';
import { api } from '../lib/api';
import { useAuthStore } from '../stores/auth';
import { useToast } from '../components/Toast';

type ContentType = 'pet' | 'post';

type PetItem = {
  id: number;
  name: string;
  category: string;
  age: string;
  gender: number;
  images: string[];
  status: number;   // 0=领养中 1=已找家
  locationName: string;
};

type PostItem = {
  id: number;
  title: string;
  content: string;
  images: unknown;
  viewCount: number;
  createdAt: string;
  likeCount: number;
  commentCount: number;
};

type ActionSheet = { id: number; type: ContentType; title: string } | null;
type Dialog = { type: 'delete'; id: number; contentType: ContentType } | null;

export default function MyPublish() {
  const navigate   = useNavigate();
  const user       = useAuthStore(s => s.user);
  const [contentType, setContentType] = useState<ContentType>('pet');
  const [pets,  setPets]  = useState<PetItem[]>([]);
  const [posts, setPosts] = useState<PostItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionSheet, setActionSheet] = useState<ActionSheet>(null);
  const [dialog, setDialog] = useState<Dialog>(null);
  const { show: showToast, node: toastNode } = useToast();

  useEffect(() => {
    if (!user?.id) return;
    setLoading(true);
    api.users.getProfile(user.id)
      .then(p => {
        setPets((p as any).pets ?? []);
        setPosts((p as any).posts ?? []);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [user?.id]);

  const confirmDelete = async () => {
    if (!dialog) return;
    try {
      if (dialog.contentType === 'pet') {
        await api.pets.delete(dialog.id);
        setPets(prev => prev.filter(p => p.id !== dialog.id));
      } else {
        await api.posts.delete(dialog.id);
        setPosts(prev => prev.filter(p => p.id !== dialog.id));
      }
      showToast('已删除', 'success');
    } catch {
      showToast('删除失败，请重试', 'error');
    }
    setDialog(null);
    setActionSheet(null);
  };

  const items = contentType === 'pet' ? pets : posts;

  return (
    <div className="flex flex-col h-full bg-[#f8f7f5]">
      {/* Header */}
      <header className="shrink-0 flex items-center justify-between px-4 py-3 bg-white border-b border-slate-100 z-20">
        <div className="flex items-center gap-1">
          <button onClick={() => navigate(-1)} className="flex size-8 items-center justify-center active:scale-95 transition-transform -ml-2">
            <ArrowLeft className="w-5 h-5" />
          </button>
          <h2 className="text-lg font-bold text-slate-900">我的发布</h2>
        </div>
        <div className="size-8" />
      </header>

      {/* Type tabs */}
      <div className="shrink-0 flex bg-white border-b border-slate-100 px-4">
        {([{ value: 'pet', label: '领养宠物' }, { value: 'post', label: '帖子' }] as { value: ContentType; label: string }[]).map(t => (
          <button key={t.value} onClick={() => setContentType(t.value)} className="relative py-3 mr-6">
            <span className={cn('text-sm font-medium transition-colors', contentType === t.value ? 'text-slate-900 font-bold' : 'text-slate-400')}>
              {t.label}
            </span>
            {contentType === t.value && <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-[#fbbe30] rounded-full" />}
          </button>
        ))}
      </div>

      {/* List */}
      <main className="flex-1 overflow-y-auto px-4 py-4 pb-24 space-y-3">
        {loading ? (
          <div className="flex justify-center py-20">
            <div className="w-6 h-6 border-2 border-[#fbbe30] border-t-transparent rounded-full animate-spin" />
          </div>
        ) : items.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 gap-3 text-slate-300">
            <Plus className="w-12 h-12" />
            <p className="text-sm">暂无发布内容</p>
          </div>
        ) : contentType === 'pet' ? pets.map(pet => {
          const imgs = Array.isArray(pet.images) ? pet.images : [];
          const cover = imgs[0] ?? '';
          const adopted = pet.status === 1;
          return (
            <div
              key={pet.id}
              onClick={() => navigate(`/pet/${pet.id}`)}
              className={cn('bg-white rounded-2xl p-3 shadow-sm border border-slate-100/80 flex gap-3 active:scale-[0.99] transition-transform cursor-pointer', adopted && 'opacity-60')}
            >
              <div className="relative w-20 h-20 rounded-xl overflow-hidden shrink-0 bg-slate-100">
                {cover
                  ? <img src={cover} alt={pet.name} className="w-full h-full object-cover" />
                  : <div className="w-full h-full flex items-center justify-center text-2xl">🐾</div>
                }
                <div className="absolute bottom-0 left-0 right-0 py-0.5 flex items-center justify-center text-white text-[9px] font-bold bg-[#fbbe30]">领养</div>
              </div>
              <div className="flex-1 min-w-0 flex flex-col justify-between py-0.5">
                <div>
                  <div className="flex items-start justify-between gap-2 mb-1">
                    <h3 className="text-[13px] font-bold text-slate-900 leading-snug line-clamp-2 flex-1">{pet.name}</h3>
                    <span className={cn('shrink-0 text-[10px] px-2 py-0.5 rounded-full font-medium', adopted ? 'bg-slate-100 text-slate-400' : 'bg-emerald-50 text-emerald-600')}>
                      {adopted ? '已找家' : '领养中'}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-400">{pet.category} · {pet.age} · {pet.gender === 1 ? '公' : '母'}</p>
                </div>
                <div className="flex items-center justify-end mt-1.5">
                  <button
                    onClick={e => { e.stopPropagation(); setActionSheet({ id: pet.id, type: 'pet', title: pet.name }); }}
                    className="flex items-center gap-0.5 text-[11px] font-bold px-2.5 py-1 rounded-full border text-[#fbbe30] border-[#fbbe30]/30 active:bg-[#fbbe30]/10 active:scale-95 transition-all"
                  >
                    <MoreHorizontal className="w-3.5 h-3.5" />管理
                  </button>
                </div>
              </div>
            </div>
          );
        }) : posts.map(post => {
          const imgs = Array.isArray(post.images) ? post.images as string[] : [];
          const cover = imgs[0] ?? '';
          return (
            <div
              key={post.id}
              onClick={() => navigate(`/forum/${post.id}`)}
              className="bg-white rounded-2xl p-3 shadow-sm border border-slate-100/80 flex gap-3 active:scale-[0.99] transition-transform cursor-pointer"
            >
              <div className="relative w-20 h-20 rounded-xl overflow-hidden shrink-0 bg-slate-100">
                {cover
                  ? <img src={cover} alt={post.title} className="w-full h-full object-cover" />
                  : <div className="w-full h-full flex items-center justify-center text-2xl">📝</div>
                }
                <div className="absolute bottom-0 left-0 right-0 py-0.5 flex items-center justify-center gap-0.5 text-white text-[9px] font-bold bg-sky-500">
                  <BookOpen className="w-2.5 h-2.5" />帖子
                </div>
              </div>
              <div className="flex-1 min-w-0 flex flex-col justify-between py-0.5">
                <div>
                  <div className="flex items-start justify-between gap-2 mb-1.5">
                    <h3 className="text-[13px] font-bold text-slate-900 leading-snug line-clamp-2 flex-1">{post.title}</h3>
                    <span className="shrink-0 text-[10px] px-2 py-0.5 rounded-full font-medium bg-emerald-50 text-emerald-600">已发布</span>
                  </div>
                </div>
                <div className="flex items-center justify-between mt-1.5">
                  <div className="flex items-center gap-2.5 text-slate-400">
                    <p className="text-[10px]">{new Date(post.createdAt).toLocaleDateString('zh-CN')}</p>
                    <div className="flex items-center gap-0.5"><Eye className="w-3 h-3" /><span className="text-[10px]">{post.viewCount}</span></div>
                    <div className="flex items-center gap-0.5"><Heart className="w-3 h-3" /><span className="text-[10px]">{post.likeCount}</span></div>
                  </div>
                  <button
                    onClick={e => { e.stopPropagation(); setActionSheet({ id: post.id, type: 'post', title: post.title }); }}
                    className="flex items-center gap-0.5 text-[11px] font-bold px-2.5 py-1 rounded-full border text-[#fbbe30] border-[#fbbe30]/30 active:bg-[#fbbe30]/10 active:scale-95 transition-all"
                  >
                    <MoreHorizontal className="w-3.5 h-3.5" />管理
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </main>

      {/* Floating publish button */}
      <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-20">
        <button
          onClick={() => navigate(contentType === 'pet' ? '/publish' : '/publish-post')}
          className="flex items-center gap-2 h-11 px-6 bg-[#fbbe30] text-slate-900 font-bold rounded-full shadow-lg shadow-[#fbbe30]/40 active:scale-95 transition-all text-sm"
        >
          <Plus className="w-4 h-4" />
          {contentType === 'pet' ? '发布新领养' : '发布新帖子'}
        </button>
      </div>

      {/* Action sheet */}
      {actionSheet && (
        <>
          <div className="fixed inset-0 z-40 bg-black/40" onClick={() => setActionSheet(null)} />
          <div className="fixed bottom-0 left-0 right-0 z-50 bg-white rounded-t-3xl overflow-hidden shadow-xl">
            <div className="px-4 pt-4 pb-2 border-b border-slate-100 flex items-start justify-between">
              <p className="text-sm font-bold text-slate-900 line-clamp-1 flex-1 pr-4">{actionSheet.title}</p>
              <button onClick={() => setActionSheet(null)} className="text-slate-400 active:scale-90 transition-transform"><X className="w-5 h-5" /></button>
            </div>
            <div className="py-2">
              <ActionItem icon={Edit3} label="编辑内容" onClick={() => { setActionSheet(null); navigate(actionSheet.type === 'pet' ? '/publish' : '/publish-post'); }} />
              <ActionItem icon={ArrowDownCircle} label="删除内容" sub="删除后无法恢复" onClick={() => { setDialog({ type: 'delete', id: actionSheet.id, contentType: actionSheet.type }); setActionSheet(null); }} danger />
            </div>
            <div className="h-safe-bottom pb-4" />
          </div>
        </>
      )}

      {/* Delete confirm dialog */}
      {dialog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center px-8">
          <div className="absolute inset-0 bg-black/40" onClick={() => setDialog(null)} />
          <div className="relative bg-white rounded-2xl w-full max-w-xs overflow-hidden shadow-xl">
            <div className="px-6 pt-6 pb-4 text-center">
              <div className="w-12 h-12 rounded-full bg-rose-50 flex items-center justify-center mx-auto mb-3">
                <Trash2 className="w-5 h-5 text-rose-500" />
              </div>
              <h3 className="text-base font-bold text-slate-900 mb-1">删除内容</h3>
              <p className="text-sm text-slate-500 leading-relaxed">删除后无法恢复，确认要永久删除这条发布吗？</p>
            </div>
            <div className="flex border-t border-slate-100">
              <button onClick={() => setDialog(null)} className="flex-1 py-3.5 text-sm text-slate-500 font-medium border-r border-slate-100 active:bg-slate-50">取消</button>
              <button onClick={confirmDelete} className="flex-1 py-3.5 text-sm text-rose-500 font-bold active:bg-slate-50">确认删除</button>
            </div>
          </div>
        </div>
      )}

      {toastNode}
    </div>
  );
}

function ActionItem({ icon: Icon, label, sub, onClick, danger }: { icon: React.ElementType; label: string; sub?: string; onClick: () => void; danger?: boolean }) {
  return (
    <button onClick={onClick} className="w-full flex items-center gap-3 px-5 py-3.5 active:bg-slate-50 transition-colors text-left">
      <Icon className={cn('w-5 h-5 shrink-0', danger ? 'text-rose-500' : 'text-slate-600')} />
      <div>
        <p className={cn('text-sm font-medium', danger ? 'text-rose-500' : 'text-slate-800')}>{label}</p>
        {sub && <p className="text-xs text-slate-400 mt-0.5">{sub}</p>}
      </div>
    </button>
  );
}
