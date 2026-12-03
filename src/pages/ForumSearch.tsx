import { ArrowLeft, Search, X, Heart, MessageCircle, Loader2 } from 'lucide-react';
import { cn } from '../lib/utils';
import { useState, useRef, useCallback, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, ForumPost } from '../lib/api';

const CATEGORY_TAGS = [
  { id: 'all',       label: '全部' },
  { id: 'cat',       label: '猫咪' },
  { id: 'dog',       label: '狗狗' },
  { id: 'hamster',   label: '仓鼠' },
  { id: 'rabbit',    label: '兔子' },
  { id: 'bird',      label: '鸟类' },
  { id: 'fish',      label: '鱼类' },
  { id: 'reptile',   label: '爬宠' },
  { id: 'insect',    label: '昆虫' },
  { id: 'amphibian', label: '两栖' },
  { id: 'exotic',    label: '异宠' },
  { id: 'other',     label: '其他' },
];

// 热门搜索词
const HOT_KEYWORDS = ['柯基', '哈士奇', '布偶猫', '金毛', '银渐层', '仓鼠', '兔子', '鹦鹉', '领养', '新手养猫'];

function timeAgo(dateStr: string) {
  const diff = Date.now() - new Date(dateStr).getTime();
  const m = Math.floor(diff / 60000);
  if (m < 1)  return '刚刚';
  if (m < 60) return `${m}分钟前`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}小时前`;
  const d = Math.floor(h / 24);
  return d < 30 ? `${d}天前` : new Date(dateStr).toLocaleDateString('zh-CN', { month: 'numeric', day: 'numeric' });
}

export default function ForumSearch() {
  const navigate  = useNavigate();
  const inputRef  = useRef<HTMLInputElement>(null);

  const [query,    setQuery]    = useState('');
  const [category, setCategory] = useState('all');
  const [results,  setResults]  = useState<ForumPost[]>([]);
  const [loading,  setLoading]  = useState(false);
  const [searched, setSearched] = useState(false);

  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const doSearch = useCallback(async (q: string, cat: string) => {
    if (!q.trim() && cat === 'all') { setResults([]); setSearched(false); return; }
    setLoading(true);
    setSearched(true);
    try {
      const res = await api.posts.search(q, cat === 'all' ? undefined : cat);
      setResults(res.list);
    } catch {
      setResults([]);
    } finally {
      setLoading(false);
    }
  }, []);

  // 输入防抖
  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => doSearch(query, category), 400);
    return () => { if (debounceRef.current) clearTimeout(debounceRef.current); };
  }, [query, category, doSearch]);

  useEffect(() => { inputRef.current?.focus(); }, []);

  const handleKeyword = (kw: string) => { setQuery(kw); };
  const clearQuery    = () => { setQuery(''); setResults([]); setSearched(false); inputRef.current?.focus(); };

  return (
    <div className="flex flex-col h-full bg-[#fdfcf9]">
      {/* Header */}
      <header className="shrink-0 bg-white border-b border-slate-100 px-4 py-3 flex items-center gap-3">
        <button onClick={() => navigate(-1)} className="shrink-0 flex size-9 items-center justify-center rounded-full active:scale-95 -ml-1">
          <ArrowLeft className="w-5 h-5 text-slate-900" />
        </button>
        <div className="flex-1 flex items-center bg-slate-100 rounded-full px-3 h-10 gap-2 ring-2 ring-[#fbbe30]">
          <Search className="w-4 h-4 text-slate-400 shrink-0" />
          <input
            ref={inputRef}
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="搜索帖子、品种…"
            className="flex-1 bg-transparent text-sm outline-none placeholder:text-slate-400"
          />
          {query && (
            <button onClick={clearQuery} className="shrink-0 active:scale-95">
              <X className="w-4 h-4 text-slate-400" />
            </button>
          )}
        </div>
      </header>

      <main className="flex-1 overflow-y-auto px-4 py-4">
        {/* 分类 Tag 行 */}
        <div className="flex gap-2 overflow-x-auto mb-4" style={{ scrollbarWidth: 'none' }}>
          {CATEGORY_TAGS.map(tag => (
            <button
              key={tag.id}
              onClick={() => setCategory(tag.id)}
              className={cn(
                'flex items-center h-7 shrink-0 px-3.5 rounded-full text-[11px] font-medium transition-all active:scale-95',
                category === tag.id
                  ? 'bg-[#fbbe30] text-slate-900 font-bold'
                  : 'bg-slate-100 text-slate-600'
              )}
            >
              {tag.label}
            </button>
          ))}
        </div>

        {/* 未搜索：热门关键词 */}
        {!searched && !loading && (
          <div>
            <p className="text-xs font-bold text-slate-500 mb-3">热门搜索</p>
            <div className="flex flex-wrap gap-2">
              {HOT_KEYWORDS.map(kw => (
                <button
                  key={kw}
                  onClick={() => handleKeyword(kw)}
                  className="h-8 px-4 rounded-full bg-slate-100 text-slate-700 text-xs font-medium active:scale-95 transition-all active:bg-[#fbbe30]"
                >
                  {kw}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* 加载中 */}
        {loading && (
          <div className="flex justify-center py-12">
            <Loader2 className="w-5 h-5 text-[#fbbe30] animate-spin" />
          </div>
        )}

        {/* 结果 */}
        {!loading && searched && (
          results.length === 0 ? (
            <div className="py-12 text-center text-slate-400 text-sm">
              没有找到相关帖子，换个关键词试试
            </div>
          ) : (
            <div className="space-y-3">
              <p className="text-xs text-slate-400">共 {results.length} 条结果</p>
              {results.map(post => (
                <SearchResultCard
                  key={post.id}
                  post={post}
                  keyword={query}
                  onClick={() => navigate(`/forum/${post.id}`)}
                />
              ))}
            </div>
          )
        )}
      </main>
    </div>
  );
}

// 搜索结果卡片（横向列表样式）
function SearchResultCard({ post, keyword, onClick }: { post: ForumPost; keyword: string; onClick: () => void }) {
  const images = Array.isArray(post.images) ? post.images : [];
  const cover  = images[0];

  // 高亮关键词
  const highlight = (text: string) => {
    if (!keyword.trim()) return text;
    const parts = text.split(new RegExp(`(${keyword})`, 'gi'));
    return parts.map((part, i) =>
      part.toLowerCase() === keyword.toLowerCase()
        ? <mark key={i} className="bg-[#fbbe30]/40 text-slate-900 rounded px-0.5">{part}</mark>
        : part
    );
  };

  return (
    <div
      onClick={onClick}
      className="flex gap-3 bg-white rounded-2xl p-3 shadow-sm border border-slate-100 cursor-pointer active:scale-[0.99] transition-transform"
    >
      {cover && (
        <img src={cover} alt="" className="w-20 h-20 rounded-xl object-cover shrink-0" />
      )}
      <div className="flex-1 min-w-0 flex flex-col justify-between">
        <div>
          <p className="text-sm font-bold text-slate-800 line-clamp-2 leading-snug mb-1">
            {highlight(post.title)}
          </p>
          <p className="text-[11px] text-slate-500 line-clamp-1 leading-relaxed">
            {highlight(post.content)}
          </p>
        </div>
        <div className="flex items-center justify-between mt-2">
          <div className="flex items-center gap-1.5">
            {post.user.avatar ? (
              <img src={post.user.avatar} className="w-4 h-4 rounded-full object-cover" />
            ) : (
              <div className="w-4 h-4 rounded-full bg-slate-200 flex items-center justify-center">
                <span className="text-[8px] text-slate-500 font-bold">{post.user.nickname[0]}</span>
              </div>
            )}
            <span className="text-[10px] text-slate-500">{post.user.nickname}</span>
            <span className="text-[10px] text-slate-300">· {timeAgo(post.createdAt)}</span>
          </div>
          <div className="flex items-center gap-2">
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
      </div>
    </div>
  );
}
