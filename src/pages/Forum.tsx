import {
  Search, Heart, MessageCircle, Flame, Clock, Sparkles, Cat, Dog,
  Rabbit, Bird, Fish, Bug, Turtle, MoreHorizontal, Loader2, Grid2x2, X, Check, Plus,
  SlidersHorizontal,
} from 'lucide-react';
import { cn } from '../lib/utils';
import { useState, useEffect, useCallback, useRef } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { api, ForumPost } from '../lib/api';
import { useAuthStore } from '../stores/auth';
import { getLocation } from '../lib/amap';
import { Toast } from '../components/Toast';

// ── 固定分类（不可编辑，与首页同步）────────────────────────────────────────
const FIXED_CATEGORIES = [
  { id: 'all', label: '全部', icon: Sparkles },
  { id: 'cat', label: '猫咪', icon: Cat },
  { id: 'dog', label: '狗狗', icon: Dog },
];

// ── 全部可选分类（与首页同步）────────────────────────────────────────────────
const ALL_OPTIONAL_CATEGORIES = [
  { id: 'hamster', label: '仓鼠', icon: Rabbit },
  { id: 'rabbit', label: '兔子', icon: Rabbit },
  { id: 'bird', label: '鸟类', icon: Bird },
  { id: 'fish', label: '鱼类', icon: Fish },
  { id: 'turtle', label: '龟类', icon: Turtle },
  { id: 'reptile', label: '爬宠', icon: Turtle },
  { id: 'insect', label: '昆虫', icon: Bug },
  { id: 'amphibian', label: '两栖', icon: Fish },
  { id: 'exotic', label: '异宠', icon: Sparkles },
  { id: 'other', label: '其他', icon: MoreHorizontal },
];

// ── Tab ──────────────────────────────────────────────────────────────────────
const TABS = [
  { id: 'featured', label: '精选' },
  { id: 'latest', label: '最新' },
  { id: 'following', label: '关注' },
  { id: 'nearby', label: '同城' },
];

// ── 排序选项 ──────────────────────────────────────────────────────────────────
const SORTS = [
  { id: 'newest', label: '最新', icon: Clock },
  { id: 'hot', label: '最热', icon: Flame },
  { id: 'likes', label: '点赞最多', icon: Heart },
  { id: 'comments', label: '评论最多', icon: MessageCircle },
];

function timeAgo(dateStr: string) {
  const diff = Date.now() - new Date(dateStr).getTime();
  const m = Math.floor(diff / 60000);
  if (m < 1) return '刚刚';
  if (m < 60) return `${m}分钟前`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}小时前`;
  const d = Math.floor(h / 24);
  if (d < 30) return `${d}天前`;
  return new Date(dateStr).toLocaleDateString('zh-CN', { month: 'numeric', day: 'numeric' });
}

const SCROLL_KEY = 'forum-list-scroll';

export default function Forum() {
  const navigate = useNavigate();
  const location = useLocation();
  const isLoggedIn = useAuthStore(s => s.isLoggedIn);

  const scrollRef = useRef<HTMLElement>(null);
  const [returnToast, setReturnToast] = useState(false);

  // ── Tab / 排序 / 分类 ──────────────────────────────────────────────────────
  const [tab, setTab] = useState('featured');
  const [sort, setSort] = useState('newest');
  const [showSortMenu, setShowSortMenu] = useState(false);
  const [category, setCategory] = useState('all');

  // ── 自定义分类标签（复用首页 API）────────────────────────────────────────
  const [customCategories, setCustomCategories] = useState<string[]>([]);
  const [showMoreSheet, setShowMoreSheet] = useState(false);

  useEffect(() => {
    if (!isLoggedIn) return;
    api.tags.get()
      .then(({ tags }) => setCustomCategories(tags))
      .catch(() => { });
  }, [isLoggedIn]);

  const addCategory = async (id: string) => {
    if (customCategories.includes(id)) return;
    const next = [...customCategories, id];
    setCustomCategories(next);
    if (isLoggedIn) {
      try { await api.tags.save(next); } catch { setCustomCategories(customCategories); }
    }
  };

  const removeCategory = async (id: string) => {
    const next = customCategories.filter(c => c !== id);
    setCustomCategories(next);
    if (category === id) setCategory('all');
    if (isLoggedIn) {
      try { await api.tags.save(next); } catch { setCustomCategories(customCategories); }
    }
  };

  // ── 帖子数据 ──────────────────────────────────────────────────────────────
  const [posts, setPosts] = useState<ForumPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);

  const adcodeRef = useRef('');
  useEffect(() => {
    const loc = getLocation();
    if (loc?.adcode) adcodeRef.current = loc.adcode;
  }, []);

  const fetchPosts = useCallback(async (reset = false) => {
    const p = reset ? 1 : page;
    reset ? setLoading(true) : setLoadingMore(true);
    try {
      const res = await api.posts.list({
        tab: tab === 'featured' ? 'latest' : tab,
        sort: tab === 'featured' ? 'hot' : sort,
        category: category === 'all' ? undefined : category,
        adcode: tab === 'nearby' ? adcodeRef.current : undefined,
        page: p,
        pageSize: 20,
      });
      setPosts(prev => reset ? res.list : [...prev, ...res.list]);
      setHasMore(p * 20 < res.total);
      if (!reset) setPage(p + 1);
    } catch {
      // ignore
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  }, [tab, sort, category, page]);

  useEffect(() => {
    setPage(1);
    setHasMore(false);
    fetchPosts(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, sort, category]);

  // 滚动位置保存
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const onScroll = () => sessionStorage.setItem(SCROLL_KEY, String(el.scrollTop));
    el.addEventListener('scroll', onScroll, { passive: true });
    return () => el.removeEventListener('scroll', onScroll);
  }, []);

  // 帖子加载完成后，仅从帖子详情返回时恢复滚动位置并提示
  const scrollRestored = useRef(false);
  useEffect(() => {
    if (loading) return;
    if (scrollRestored.current) return;
    scrollRestored.current = true;
    const fromPost = sessionStorage.getItem('forum-from-post');
    if (!fromPost) return;
    sessionStorage.removeItem('forum-from-post');
    const el = scrollRef.current;
    if (!el) return;
    const saved = sessionStorage.getItem(SCROLL_KEY);
    if (saved && Number(saved) > 100) {
      requestAnimationFrame(() => {
        el.scrollTop = Number(saved);
        setReturnToast(true);
        setTimeout(() => setReturnToast(false), 2500);
      });
    }
  }, [loading]);

  return (
    <div className="flex flex-col h-full bg-[#fdfcf9]">

      {/* ── Header ─────────────────────────────────────────────────────────── */}
      <header className="shrink-0 bg-white border-b border-slate-100 z-20">

        {/* 标题行 */}
        <div className="flex items-center justify-between px-4 pt-3 pb-0">
          <h1 className="text-lg font-bold text-slate-900">论坛</h1>
          <button
            onClick={() => navigate('/forum-search')}
            className="flex size-9 items-center justify-center rounded-full bg-slate-100 active:scale-95 transition-transform"
          >
            <Search className="w-4 h-4 text-slate-600" />
          </button>
        </div>

        {/* Tabs —— 加粗下划线 */}
        <div className="flex px-4 gap-6 mt-2">
          {TABS.map(t => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={cn(
                'pb-2.5 text-sm transition-colors relative',
                tab === t.id ? 'text-slate-900 font-bold' : 'text-slate-400 font-medium'
              )}
            >
              {t.label}
              {tab === t.id && (
                <span className="absolute bottom-0 left-0 right-0 h-[3px] rounded-full bg-[#fbbe30]" />
              )}
            </button>
          ))}
        </div>
      </header>

      {/* 分类 Tag 行（固定 + 自定义 + 更多 + 排序图标，同一行）*/}
        <div className="flex items-center bg-white border-b border-slate-50 py-2 relative">
          <div
            className="flex items-center gap-2 overflow-x-auto pl-4 flex-1 min-w-0"
            style={{ scrollbarWidth: 'none' }}
          >
            {FIXED_CATEGORIES.map(cat => {
              const Icon = cat.icon;
              const isActive = category === cat.id;
              return (
                <button
                  key={cat.id}
                  onClick={() => setCategory(cat.id)}
                  className={cn(
                    'flex items-center gap-1.5 px-3 py-1.5 rounded-full transition-all active:scale-95 shrink-0',
                    isActive ? 'bg-[#fbbe30] text-slate-900' : 'bg-slate-100 text-slate-600'
                  )}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span className={cn('text-xs font-medium', isActive && 'font-bold')}>{cat.label}</span>
                </button>
              );
            })}

            {customCategories.map(catId => {
              const cat = ALL_OPTIONAL_CATEGORIES.find(c => c.id === catId);
              if (!cat) return null;
              const Icon = cat.icon;
              const isActive = category === cat.id;
              return (
                <button
                  key={cat.id}
                  onClick={() => setCategory(cat.id)}
                  className={cn(
                    'flex items-center gap-1 px-3 py-1.5 rounded-full whitespace-nowrap transition-all active:scale-95 shrink-0',
                    isActive ? 'bg-[#fbbe30] text-slate-900' : 'bg-slate-50 text-slate-500'
                  )}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span className={cn('text-xs font-medium', isActive && 'font-bold')}>{cat.label}</span>
                </button>
              );
            })}
            <span className="shrink-0 w-2" />
          </div>

          {/* 更多 + 排序 */}
          <div className="flex items-center shrink-0 gap-1.5 pr-3"
            style={{ background: 'linear-gradient(to right, transparent 0%, white 25%)' }}
          >
            {/* 更多分类 */}
            <div className="pl-3">
              <button
                onClick={() => setShowMoreSheet(true)}
                className={cn(
                  'flex items-center gap-1 px-2.5 py-1.5 rounded-full transition-all active:scale-95 border',
                  customCategories.some(id => id === category && !FIXED_CATEGORIES.find(c => c.id === category))
                    ? 'bg-[#fbbe30] border-[#fbbe30] text-slate-900'
                    : 'bg-white border-slate-200 text-slate-500'
                )}
              >
                <Grid2x2 className="w-3.5 h-3.5" />
                <span className="text-xs font-medium">更多</span>
              </button>
            </div>

            {/* 排序图标按钮（精选 tab 隐藏，因为固定 hot 排序）*/}
            {tab !== 'featured' && (
              <div className="relative">
                <button
                  onClick={() => setShowSortMenu(v => !v)}
                  className={cn(
                    'flex items-center justify-center size-8 rounded-full border transition-all active:scale-95',
                    showSortMenu || sort !== 'newest'
                      ? 'bg-[#fbbe30] border-[#fbbe30] text-slate-900'
                      : 'bg-white border-slate-200 text-slate-500'
                  )}
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                </button>

                {/* 下拉菜单 */}
                {showSortMenu && (
                  <>
                    <div className="fixed inset-0 z-30" onClick={() => setShowSortMenu(false)} />
                    <div className="absolute right-0 top-full mt-2 z-40 bg-white rounded-2xl shadow-xl border border-slate-100 py-1.5 min-w-[130px] overflow-hidden">
                      {SORTS.map(s => {
                        const Icon = s.icon;
                        const isActive = sort === s.id;
                        return (
                          <button
                            key={s.id}
                            onClick={() => { setSort(s.id); setShowSortMenu(false); }}
                            className={cn(
                              'w-full flex items-center gap-2.5 px-3.5 py-2.5 text-xs transition-colors',
                              isActive ? 'text-slate-900 font-bold bg-[#fbbe30]/10' : 'text-slate-600 hover:bg-slate-50'
                            )}
                          >
                            <Icon className={cn('w-3.5 h-3.5', isActive ? 'text-[#c9960b]' : 'text-slate-400')} />
                            <span className="flex-1 text-left">{s.label}</span>
                            {isActive && <Check className="w-3.5 h-3.5 text-[#c9960b]" />}
                          </button>
                        );
                      })}
                    </div>
                  </>
                )}
              </div>
            )}
          </div>
        </div>

      <main ref={scrollRef} className="flex-1 overflow-y-auto" >
        {/* 帖子列表 */}
        {loading ? (
          <div className="flex justify-center py-16">
            <Loader2 className="w-6 h-6 text-[#fbbe30] animate-spin" />
          </div>
        ) : posts.length === 0 ? (
          <div className="py-16 text-center text-slate-400 text-sm">
            {tab === 'following' ? '还没有关注任何人，去逛逛吧～' : '暂无帖子'}
          </div>
        ) : (
          <>
            <div className="columns-2 gap-2 px-3 pt-2 pb-4 space-y-2">
              {posts.map(post => (
                <PostCard key={post.id} post={post} onClick={() => { sessionStorage.setItem('forum-from-post', '1'); navigate(`/forum/${post.id}`); }} />
              ))}
            </div>
            {hasMore && (
              <div className="flex justify-center pb-6">
                <button
                  onClick={() => { setPage(p => p + 1); fetchPosts(false); }}
                  disabled={loadingMore}
                  className="flex items-center gap-2 px-6 h-9 rounded-full bg-slate-100 text-slate-600 text-xs font-medium active:scale-95 transition-all disabled:opacity-60"
                >
                  {loadingMore ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
                  加载更多
                </button>
              </div>
            )}
          </>
        )}
      </main>

      {/* ── 更多分类底部浮层（与首页完全一致）──────────────────────────── */}
      {showMoreSheet && (
        <div className="fixed inset-0 z-40 flex flex-col justify-end">
          <div className="absolute inset-0 bg-black/40" onClick={() => setShowMoreSheet(false)} />
          <div className="relative bg-white rounded-t-2xl px-4 pt-4 pb-24 max-h-[75vh] flex flex-col">
            <div className="w-10 h-1 bg-slate-200 rounded-full mx-auto mb-4" />
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-bold text-slate-900">全部分类</h3>
              <button onClick={() => setShowMoreSheet(false)} className="p-1 text-slate-400">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="overflow-y-auto flex-1 space-y-5">
              {/* 基础 */}
              <div>
                <p className="text-xs text-slate-400 font-medium mb-2">基础</p>
                <div className="flex flex-wrap gap-2">
                  {FIXED_CATEGORIES.map(cat => {
                    const Icon = cat.icon;
                    const isActive = category === cat.id;
                    return (
                      <button
                        key={cat.id}
                        onClick={() => { setCategory(cat.id); setShowMoreSheet(false); }}
                        className={cn(
                          'flex items-center gap-1.5 px-3 py-2 rounded-full transition-all active:scale-95',
                          isActive ? 'bg-[#fbbe30] text-slate-900 font-bold' : 'bg-slate-100 text-slate-600'
                        )}
                      >
                        <Icon className="w-4 h-4" />
                        <span className="text-sm">{cat.label}</span>
                        {isActive && <Check className="w-3.5 h-3.5 ml-0.5" />}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 我的标签 */}
              <div>
                <p className="text-xs text-slate-400 font-medium mb-2">
                  我的标签
                  <span className="text-slate-300 ml-1 font-normal">点击筛选，× 移除</span>
                </p>
                {customCategories.length === 0 ? (
                  <p className="text-xs text-slate-300 py-1">还没有添加标签，从下方探索分类添加</p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {customCategories.map(catId => {
                      const cat = ALL_OPTIONAL_CATEGORIES.find(c => c.id === catId);
                      if (!cat) return null;
                      const Icon = cat.icon;
                      const isActive = category === cat.id;
                      return (
                        <div
                          key={cat.id}
                          className={cn(
                            'flex items-center gap-1.5 pl-3 pr-1.5 py-2 rounded-full transition-all',
                            isActive ? 'bg-[#fbbe30] text-slate-900' : 'bg-slate-100 text-slate-600'
                          )}
                        >
                          <button
                            className="flex items-center gap-1.5 active:scale-95"
                            onClick={() => { setCategory(cat.id); setShowMoreSheet(false); }}
                          >
                            <Icon className="w-4 h-4" />
                            <span className={cn('text-sm', isActive && 'font-bold')}>{cat.label}</span>
                          </button>
                          <button
                            onClick={e => { e.stopPropagation(); removeCategory(cat.id); }}
                            className={cn('ml-0.5 rounded-full p-0.5 transition-colors', isActive ? 'hover:bg-black/10' : 'hover:bg-slate-200')}
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* 探索分类 */}
              {(() => {
                const remaining = ALL_OPTIONAL_CATEGORIES.filter(c => !customCategories.includes(c.id));
                if (remaining.length === 0) return null;
                return (
                  <div>
                    <p className="text-xs text-slate-400 font-medium mb-2">
                      探索分类
                      <span className="text-slate-300 ml-1 font-normal">点击添加到我的标签</span>
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {remaining.map(cat => {
                        const Icon = cat.icon;
                        return (
                          <button
                            key={cat.id}
                            onClick={() => addCategory(cat.id)}
                            className="flex items-center gap-1.5 px-3 py-2 rounded-full bg-slate-50 text-slate-500 border border-dashed border-slate-200 transition-all active:scale-95 hover:border-slate-300"
                          >
                            <Icon className="w-4 h-4" />
                            <span className="text-sm">{cat.label}</span>
                            <Plus className="w-3 h-3 text-slate-400" />
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })()}
            </div>
          </div>
        </div>
      )}

      {returnToast && (
        <Toast message="已定位到上次浏览位置" type="success" />
      )}
    </div>
  );
}

// ── 帖子卡片 ──────────────────────────────────────────────────────────────────
function PostCard({ post, onClick }: { post: ForumPost; onClick: () => void }) {
  const images = Array.isArray(post.images) ? post.images : [];
  const cover = images[0];

  return (
    <div
      onClick={onClick}
      className="break-inside-avoid bg-white rounded-2xl overflow-hidden shadow-sm border border-slate-100/80 cursor-pointer active:scale-[0.98] transition-transform mb-2"
    >
      {cover && (
        <img
          src={cover}
          alt={post.title}
          className="w-full object-cover"
          style={{ aspectRatio: images.length > 1 ? '4/3' : '3/4' }}
        />
      )}
      <div className="p-2.5">
        <p className="text-xs font-bold text-slate-800 line-clamp-2 leading-snug mb-2">
          {post.title}
        </p>
        {!cover && (
          <p className="text-[11px] text-slate-500 line-clamp-2 leading-relaxed mb-2">
            {post.content}
          </p>
        )}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5 min-w-0">
            {post.user.avatar ? (
              <img src={post.user.avatar} className="w-4 h-4 rounded-full object-cover shrink-0" />
            ) : (
              <div className="w-4 h-4 rounded-full bg-slate-200 flex items-center justify-center shrink-0">
                <span className="text-[8px] text-slate-500 font-bold">{post.user.nickname[0]}</span>
              </div>
            )}
            <span className="text-[10px] text-slate-500 truncate">{post.user.nickname}</span>
          </div>
          <div className="flex items-center gap-2 shrink-0 ml-1">
            <span className="flex items-center gap-0.5 text-[10px] text-slate-400">
              <Heart className={cn('w-3 h-3', post.isLiked ? 'text-rose-500 fill-rose-500' : 'text-slate-300')} />
              {post.likeCount}
            </span>
            <span className="flex items-center gap-0.5 text-[10px] text-slate-400">
              <MessageCircle className="w-3 h-3 text-slate-300" />
              {post.commentCount}
            </span>
          </div>
        </div>
        <p className="text-[9px] text-slate-300 mt-1.5">{timeAgo(post.createdAt)}</p>
      </div>
    </div>
  );
}
