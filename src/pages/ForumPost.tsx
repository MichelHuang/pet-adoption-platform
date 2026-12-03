import { useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft, Heart, MessageCircle, Bookmark, Trash2,
  Loader2, Send, X, Trash, ChevronUp, MapPin,
} from 'lucide-react';
import { PhotoProvider, PhotoView } from 'react-photo-view';
import 'react-photo-view/dist/react-photo-view.css';
import { useState, useEffect, useRef, useCallback } from 'react';
import { api, ForumPost as ForumPostType, ForumComment } from '../lib/api';
import { useAuthStore } from '../stores/auth';
import { Toast } from '../components/Toast';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { cn } from '../lib/utils';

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

const CATEGORY_LABEL: Record<string, string> = {
  cat: '猫咪', dog: '狗狗', hamster: '仓鼠', rabbit: '兔子',
  bird: '鸟类', fish: '鱼类', turtle: '龟类', reptile: '爬宠',
  insect: '昆虫', amphibian: '两栖', exotic: '异宠', other: '其他',
};

// ── 头像组件 ─────────────────────────────────────────────────────────────────
function Avatar({ user, size = 8, onClick }: {
  user: { nickname: string; avatar: string | null };
  size?: number;
  onClick?: () => void;
}) {
  const cls = `w-${size} h-${size} rounded-full flex-shrink-0`;
  return user.avatar
    ? <img src={user.avatar} className={`${cls} object-cover`} onClick={onClick} />
    : <div className={`${cls} bg-gray-100 flex items-center justify-center text-xs text-gray-500 cursor-pointer`} onClick={onClick}>{user.nickname[0]}</div>;
}

// ── 评论列表弹窗 ──────────────────────────────────────────────────────────────
function CommentsSheet({
  comments,
  totalCount,
  postUserId,
  onClose,
  onNavigateUser,
  onSubmit,
  onDelete,
}: {
  comments: ForumComment[];
  totalCount: number;
  postUserId: number;
  onClose: () => void;
  onNavigateUser: (id: number) => void;
  onSubmit: (text: string, parentId?: number) => Promise<void>;
  onDelete: (commentId: number, parentId: number | null) => Promise<void>;
}) {
  const myId = useAuthStore(s => s.user?.id);
  const [text, setText] = useState('');
  const [replyTo, setReplyTo] = useState<{ id: number; nickname: string } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<ForumComment | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const focusReply = (comment: ForumComment) => {
    setReplyTo({ id: comment.id, nickname: comment.user.nickname });
    setTimeout(() => inputRef.current?.focus(), 50);
  };

  const clearReply = () => setReplyTo(null);

  const canDelete = (c: ForumComment) =>
    myId && (Number(myId) === c.userId || Number(myId) === postUserId);

  const handleDelete = async () => {
    if (!confirmDelete) return;
    setDeletingId(confirmDelete.id);
    try {
      await onDelete(confirmDelete.id, confirmDelete.parentId ?? null);
      setConfirmDelete(null);
    } finally {
      setDeletingId(null);
    }
  };

  const handleSend = async () => {
    const content = text.trim();
    if (!content || submitting) return;
    setSubmitting(true);
    try {
      await onSubmit(content, replyTo?.id);
      setText('');
      setReplyTo(null);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex flex-col justify-end">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div className="relative bg-white rounded-t-2xl max-h-[82vh] flex flex-col">

        {/* 顶部标题 */}
        <div className="flex items-center justify-between px-4 pt-4 pb-3 border-b border-gray-100 flex-shrink-0">
          <span className="text-[15px] font-semibold text-gray-800">全部评论 ({totalCount})</span>
          <button onClick={onClose} className="p-1 text-gray-400"><X className="w-5 h-5" /></button>
        </div>

        {/* 评论列表 */}
        <div className="overflow-y-auto flex-1 px-4 py-3 space-y-5">
          {comments.length === 0 && (
            <p className="text-sm text-gray-400 text-center py-8">暂无评论，快来抢沙发吧~</p>
          )}
          {comments.map((c, idx) => (
            <div key={c.id}>
              {/* 顶层评论 */}
              <div className="flex gap-3">
                <Avatar user={c.user} onClick={() => onNavigateUser(c.user.id)} />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-medium text-gray-700">{c.user.nickname}</span>
                    <span className="text-[10px] text-gray-300">#{idx + 1}</span>
                    <span className="text-[10px] text-gray-400 ml-auto">{timeAgo(c.createdAt)}</span>
                  </div>
                  <p className="text-sm text-gray-700 mt-1 leading-relaxed">{c.content}</p>
                  <div className="flex items-center gap-3 mt-1.5">
                    <button onClick={() => focusReply(c)} className="text-[11px] text-gray-400 active:text-[#fbbe30]">回复</button>
                    {canDelete(c) && (
                      <button onClick={() => setConfirmDelete(c)} disabled={deletingId === c.id} className="text-[11px] text-red-400 active:text-red-600 flex items-center gap-0.5">
                        {deletingId === c.id ? <Loader2 className="w-3 h-3 animate-spin" /> : <Trash className="w-3 h-3" />}
                        删除
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* 子评论（回复） */}
              {(c.children ?? []).length > 0 && (
                <div className="ml-11 mt-3 space-y-3 pl-3 border-l-2 border-gray-100">
                  {(c.children ?? []).map(child => (
                    <div key={child.id} className="flex gap-2">
                      <Avatar user={child.user} size={7} onClick={() => onNavigateUser(child.user.id)} />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-medium text-gray-700">{child.user.nickname}</span>
                          <span className="text-[10px] text-gray-400 ml-auto">{timeAgo(child.createdAt)}</span>
                        </div>
                        <p className="text-sm text-gray-700 mt-0.5 leading-relaxed">{child.content}</p>
                        <div className="flex items-center gap-3 mt-1">
                          <button onClick={() => focusReply(c)} className="text-[11px] text-gray-400 active:text-[#fbbe30]">回复</button>
                          {canDelete(child) && (
                            <button onClick={() => setConfirmDelete(child)} disabled={deletingId === child.id} className="text-[11px] text-red-400 active:text-red-600 flex items-center gap-0.5">
                              {deletingId === child.id ? <Loader2 className="w-3 h-3 animate-spin" /> : <Trash className="w-3 h-3" />}
                              删除
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
          <div className="h-2" />
        </div>

        {/* 底部输入区 */}
        <div className="flex-shrink-0 border-t border-gray-100 px-4 pt-2 pb-4">
          {replyTo && (
            <div className="flex items-center gap-2 mb-2 text-xs text-gray-400">
              <span>回复 <span className="text-[#fbbe30] font-medium">@{replyTo.nickname}</span></span>
              <button onClick={clearReply} className="ml-auto"><X className="w-3.5 h-3.5" /></button>
            </div>
          )}
          <div className="flex items-center gap-2">
            <input
              ref={inputRef}
              value={text}
              onChange={e => setText(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter') handleSend(); }}
              placeholder={replyTo ? `回复 @${replyTo.nickname}…` : '说点什么…'}
              className="flex-1 bg-gray-100 rounded-full px-4 py-2.5 text-sm outline-none"
            />
            <button
              onClick={handleSend}
              disabled={!text.trim() || submitting}
              className={cn(
                'w-9 h-9 rounded-full flex items-center justify-center flex-shrink-0 transition-colors',
                text.trim() ? 'bg-[#fbbe30] text-white' : 'bg-gray-100 text-gray-400'
              )}
            >
              {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </div>

      {confirmDelete && (
        <ConfirmDialog
          title="删除这条评论？"
          desc="删除后无法恢复"
          icon={<Trash2 className="w-5 h-5" />}
          confirmText="删除"
          loading={deletingId === confirmDelete.id}
          onConfirm={handleDelete}
          onCancel={() => setConfirmDelete(null)}
        />
      )}
    </div>
  );
}

export default function ForumPost() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const myId = useAuthStore(s => s.user?.id);
  const isLoggedIn = useAuthStore(s => s.isLoggedIn);

  const [post, setPost] = useState<ForumPostType | null>(null);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState('');
  const [toastType, setToastType] = useState<'success' | 'error'>('success');

  // 图片轮播
  const [imgIndex, setImgIndex] = useState(0);
  const touchStartX = useRef(0);

  // 点赞 / 收藏
  const [liked, setLiked] = useState(false);
  const [likeCount, setLikeCount] = useState(0);
  const [favorited, setFavorited] = useState(false);
  const [favoriteCount, setFavoriteCount] = useState(0);
  const [actionLoading, setActionLoading] = useState<'like' | 'fav' | null>(null);

  // 评论
  const [comments, setComments] = useState<ForumComment[]>([]);
  const [showCommentsSheet, setShowCommentsSheet] = useState(false);
  // 底部独立输入框（未点查看全部时使用）
  const [showCommentInput, setShowCommentInput] = useState(false);
  const [commentText, setCommentText] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  // 关注
  const [followed, setFollowed] = useState(false);
  const [followLoading, setFollowLoading] = useState(false);

  // 滚动 / 回顶部
  const scrollRef = useRef<HTMLDivElement>(null);
  const [showBackTop, setShowBackTop] = useState(false);

  // 删除帖子
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleting, setDeleting] = useState(false);

  // 内联评论删除
  const [inlineDeleteTarget, setInlineDeleteTarget] = useState<ForumComment | null>(null);
  const [inlineDeleting, setInlineDeleting] = useState(false);

  const showToast = useCallback((msg: string, type: 'success' | 'error' = 'success') => {
    setToast(msg);
    setToastType(type);
    setTimeout(() => setToast(''), 2200);
  }, []);

  useEffect(() => {
    if (!id) return;
    setLoading(true);
    api.posts.get(Number(id))
      .then(data => {
        setPost(data);
        setLiked(data.isLiked);
        setLikeCount(data.likeCount);
        setFavorited(data.isFavorited ?? false);
        setFavoriteCount(data.favoriteCount ?? 0);
        setComments(data.comments ?? []);
        // 加载关注状态（非本人）
        if (isLoggedIn && myId && Number(myId) !== data.userId) {
          api.follows.status(data.userId)
            .then(r => setFollowed(r.followed))
            .catch(() => {});
        }
      })
      .catch(() => showToast('加载失败', 'error'))
      .finally(() => setLoading(false));
  }, [id]);

  // 保存滚动位置供列表页恢复
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const saved = sessionStorage.getItem(`forum-post-scroll-${id}`);
    if (saved) el.scrollTop = Number(saved);
    const onScroll = () => {
      sessionStorage.setItem(`forum-post-scroll-${id}`, String(el.scrollTop));
      setShowBackTop(el.scrollTop > 300);
    };
    el.addEventListener('scroll', onScroll, { passive: true });
    return () => el.removeEventListener('scroll', onScroll);
  }, [id]);

  const handleFollow = async () => {
    if (!isLoggedIn) { navigate('/login'); return; }
    if (followLoading || !post) return;
    setFollowLoading(true);
    const prev = followed;
    setFollowed(f => !f);
    try {
      await api.follows.toggle(post.userId);
    } catch {
      setFollowed(prev);
      showToast('操作失败', 'error');
    } finally {
      setFollowLoading(false);
    }
  };

  const handleLike = async () => {
    if (!isLoggedIn) { navigate('/login'); return; }
    if (actionLoading) return;
    setActionLoading('like');
    const prev = { liked, likeCount };
    setLiked(l => !l);
    setLikeCount(c => liked ? c - 1 : c + 1);
    try {
      await api.posts.like(Number(id));
    } catch {
      setLiked(prev.liked);
      setLikeCount(prev.likeCount);
      showToast('操作失败', 'error');
    } finally {
      setActionLoading(null);
    }
  };

  const handleFavorite = async () => {
    if (!isLoggedIn) { navigate('/login'); return; }
    if (actionLoading) return;
    setActionLoading('fav');
    const prev = { favorited, favoriteCount };
    const nextFav = !favorited;
    setFavorited(nextFav);
    setFavoriteCount(c => favorited ? c - 1 : c + 1);
    try {
      await api.posts.favorite(Number(id));
      showToast(nextFav ? '收藏成功' : '已取消收藏', 'success');
    } catch {
      setFavorited(prev.favorited);
      setFavoriteCount(prev.favoriteCount);
      showToast('操作失败', 'error');
    } finally {
      setActionLoading(null);
    }
  };

  // 供弹窗和底部输入框共用的提交逻辑（抛出异常由调用方处理 toast）
  const handleComment = async (text: string, parentId?: number) => {
    if (!isLoggedIn) { navigate('/login'); return; }
    const newComment = await api.posts.comment(Number(id), text, parentId);
    if (parentId) {
      // 把子评论插到对应父评论的 children 里
      setComments(prev => prev.map(c =>
        c.id === parentId
          ? { ...c, children: [...(c.children ?? []), newComment] }
          : c
      ));
    } else {
      setComments(prev => [...prev, { ...newComment, children: [] }]);
    }
    showToast('评论成功', 'success');
  };

  // 底部"说点什么"独立输入框
  const handleInlineComment = async () => {
    if (!commentText.trim() || submitting) return;
    setSubmitting(true);
    try {
      await handleComment(commentText.trim());
      setCommentText('');
      setShowCommentInput(false);
    } catch (err: any) {
      const reason = err?.response?.data?.error;
      showToast(reason ? `您的评论${reason}，请修改后重试` : '发送失败，请稍后再试', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const openCommentInput = () => {
    if (!isLoggedIn) { navigate('/login'); return; }
    setShowCommentInput(true);
    setTimeout(() => inputRef.current?.focus(), 50);
  };

  const handleDelete = async () => {
    setDeleting(true);
    try {
      await api.posts.delete(Number(id));
      showToast('删除成功', 'success');
      setTimeout(() => navigate(-1), 800);
    } catch {
      showToast('删除失败', 'error');
      setDeleting(false);
    }
  };

  const images = post?.images ?? [];
  const isOwner = !!(myId && post && Number(myId) === Number(post.userId));

  if (loading) {
    return (
      <div className="flex items-center justify-center h-screen">
        <Loader2 className="w-8 h-8 animate-spin text-[#fbbe30]" />
      </div>
    );
  }

  if (!post) {
    return (
      <div className="flex flex-col items-center justify-center h-screen text-gray-400">
        <p>帖子不存在或已被删除</p>
        <button onClick={() => navigate(-1)} className="mt-4 text-[#fbbe30]">返回</button>
      </div>
    );
  }

  return (
    <div ref={scrollRef} className="flex flex-col min-h-screen bg-white pb-[80px] overflow-y-auto h-screen">
      {/* 顶部导航 */}
      <div className="sticky top-0 z-30 flex-shrink-0 bg-white/90 backdrop-blur-sm flex items-center h-12 px-4 border-b border-gray-100">
        <button onClick={() => navigate(-1)} className="p-1 -ml-1">
          <ArrowLeft className="w-5 h-5 text-gray-700" />
        </button>
        <span className="flex-1 text-center text-sm font-medium text-gray-800 truncate px-4">
          帖子详情
        </span>
        {isOwner && (
          <button onClick={() => setShowDeleteConfirm(true)} className="p-1 -mr-1 text-red-400">
            <Trash2 className="w-5 h-5" />
          </button>
        )}
      </div>

      {/* 作者信息 */}
      <div className="px-4 pt-4 pb-2 flex items-center gap-3">
        <button onClick={() => navigate(`/user/${post.user.id}`)}>
          {post.user.avatar ? (
            <img src={post.user.avatar} className="w-10 h-10 rounded-full object-cover" />
          ) : (
            <div className="w-10 h-10 rounded-full bg-[#fbbe30]/30 flex items-center justify-center text-[#fbbe30] font-bold text-sm">
              {post.user.nickname[0]}
            </div>
          )}
        </button>
        <div className="flex-1 min-w-0">
          <button onClick={() => navigate(`/user/${post.user.id}`)} className="text-sm font-medium text-gray-800">
            {post.user.nickname}
          </button>
          <div className="text-xs text-gray-400 mt-0.5 flex items-center gap-2 flex-wrap">
            <span>{timeAgo(post.createdAt)}</span>
            {post.locationName && (
              <span className="flex items-center gap-0.5">
                <MapPin className="w-3 h-3" />
                {post.locationName}
              </span>
            )}
          </div>
        </div>
        {!isOwner && (
          <button
            onClick={handleFollow}
            disabled={followLoading}
            className={cn(
              'text-xs font-medium px-3.5 py-1.5 rounded-full border transition-colors flex-shrink-0',
              followed
                ? 'border-gray-200 text-gray-400 bg-gray-50'
                : 'border-[#fbbe30] text-[#fbbe30] bg-[#fbbe30]/5 active:bg-[#fbbe30]/10'
            )}
          >
            {followed ? '已关注' : '+ 关注'}
          </button>
        )}
      </div>

      {/* 标题 */}
      <h1 className="px-4 mt-3 text-lg font-bold text-gray-900 leading-snug">{post.title}</h1>

      {/* 正文 */}
      <p className="px-4 mt-2 text-[15px] text-gray-700 leading-relaxed whitespace-pre-wrap">
        {post.content}
      </p>

      {/* 标签 */}
      {Array.isArray((post as any).tags) && (post as any).tags.length > 0 && (
        <div className="px-4 mt-3 flex flex-wrap gap-1.5">
          {((post as any).tags as string[]).map(t => (
            <span key={t} className="text-[11px] text-[#c9960b] bg-[#fbbe30]/10 px-2.5 py-0.5 rounded-full">#{t}</span>
          ))}
        </div>
      )}

      {/* 图片轮播 */}
      {images.length > 0 && (
        <div className="mt-3 relative overflow-hidden">
          <PhotoProvider>
            <div
              className="flex transition-transform duration-300"
              style={{ transform: `translateX(-${imgIndex * 100}%)` }}
              onTouchStart={e => { touchStartX.current = e.touches[0].clientX; }}
              onTouchEnd={e => {
                const dx = touchStartX.current - e.changedTouches[0].clientX;
                if (dx > 40 && imgIndex < images.length - 1) setImgIndex(i => i + 1);
                if (dx < -40 && imgIndex > 0) setImgIndex(i => i - 1);
              }}
            >
              {images.map((src, i) => (
                <PhotoView key={i} src={src}>
                  <img src={src} alt="" className="flex-shrink-0 object-cover max-h-[420px] w-full cursor-zoom-in" style={{ minWidth: '100%' }} />
                </PhotoView>
              ))}
            </div>
          </PhotoProvider>
          {images.length > 1 && (
            <div className="absolute bottom-2 left-0 right-0 flex justify-center gap-1">
              {images.map((_, i) => (
                <span key={i} className={cn('h-1.5 rounded-full transition-all duration-300', i === imgIndex ? 'bg-white w-4' : 'bg-white/50 w-1.5')} />
              ))}
            </div>
          )}
        </div>
      )}

      {/* 数据统计栏 */}
      <div className="px-4 mt-4 flex items-center gap-5 text-xs text-gray-400 border-b border-gray-100 pb-4">
        <span>{post.viewCount} 浏览</span>
        <span>{comments.reduce((n, c) => n + 1 + (c.children?.length ?? 0), 0)} 评论</span>
        <span>{favoriteCount} 收藏</span>
      </div>

      {/* 评论区预览（前3条） */}
      <div className="px-4 mt-4">
        <h3 className="text-sm font-semibold text-gray-800 mb-3">
          全部评论 ({comments.length})
        </h3>

        {comments.length === 0 && (
          <p className="text-sm text-gray-400 text-center py-6">暂无评论，快来抢沙发吧~</p>
        )}

        <div className="space-y-5">
          {comments.filter(c => !c.children?.length).slice(0, 3).map((c, idx) => (
            <div key={c.id}>
              {/* 顶层评论 */}
              <div className="flex gap-3">
                <button onClick={() => navigate(`/user/${c.user.id}`)}>
                  {c.user.avatar ? (
                    <img src={c.user.avatar} className="w-8 h-8 rounded-full object-cover flex-shrink-0" />
                  ) : (
                    <div className="w-8 h-8 rounded-full bg-gray-100 flex items-center justify-center text-xs text-gray-500 flex-shrink-0">
                      {c.user.nickname[0]}
                    </div>
                  )}
                </button>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-medium text-gray-700">{c.user.nickname}</span>
                    <span className="text-[10px] text-gray-300">#{idx + 1}</span>
                    <span className="text-[10px] text-gray-400 ml-auto">{timeAgo(c.createdAt)}</span>
                  </div>
                  <p className="text-sm text-gray-700 mt-1 leading-relaxed">{c.content}</p>
                  <div className="flex items-center gap-3 mt-1.5">
                    <button onClick={() => setShowCommentsSheet(true)} className="text-[11px] text-gray-400 active:text-[#fbbe30]">回复</button>
                    {myId && (Number(myId) === c.userId || Number(myId) === post?.userId) && (
                      <button onClick={() => setInlineDeleteTarget(c)} className="text-[11px] text-red-400 active:text-red-600 flex items-center gap-0.5">
                        <Trash className="w-3 h-3" />删除
                      </button>
                    )}
                  </div>
                </div>
              </div>

            </div>
          ))}
        </div>

        {(() => {
          const total = comments.reduce((n, c) => n + 1 + (c.children?.length ?? 0), 0);
          return total > 3 ? (
            <button
              onClick={() => setShowCommentsSheet(true)}
              className="mt-4 w-full flex items-center justify-center gap-1.5 text-sm text-gray-500 py-2.5 border border-gray-100 rounded-xl bg-gray-50 active:bg-gray-100"
            >
              <MessageCircle className="w-4 h-4" />
              查看全部 {total} 条评论
            </button>
          ) : null;
        })()}
      </div>

      {/* 底部操作栏 */}
      <div className="fixed bottom-0 left-0 right-0 bg-white border-t border-gray-100 px-4 py-3 flex items-center gap-3 z-20">
        {post.allowComment ? (
          <button
            onClick={openCommentInput}
            className="flex-1 flex items-center gap-2 bg-gray-100 rounded-full px-4 py-2.5 text-sm text-gray-400 text-left"
          >
            <MessageCircle className="w-4 h-4 flex-shrink-0" />
            说点什么...
          </button>
        ) : (
          <div className="flex-1 flex items-center gap-2 bg-gray-50 rounded-full px-4 py-2.5 text-sm text-gray-300">
            <MessageCircle className="w-4 h-4 flex-shrink-0" />
            作者已关闭评论
          </div>
        )}

        <button
          onClick={handleLike}
          className={cn('flex flex-col items-center gap-0.5 min-w-[40px]', liked ? 'text-red-500' : 'text-gray-400')}
        >
          <Heart className={cn('w-5 h-5', liked && 'fill-red-500')} />
          <span className="text-[10px]">{likeCount}</span>
        </button>

        <button
          onClick={handleFavorite}
          className={cn('flex flex-col items-center gap-0.5 min-w-[40px]', favorited ? 'text-[#fbbe30]' : 'text-gray-400')}
        >
          <Bookmark className={cn('w-5 h-5', favorited && 'fill-[#fbbe30]')} />
          <span className="text-[10px]">{favoriteCount}</span>
        </button>
      </div>

      {/* 底部独立评论输入浮层（未点"查看全部"时使用） */}
      {showCommentInput && (
        <div
          className="fixed inset-0 z-40"
          onClick={e => { if (e.target === e.currentTarget) { setShowCommentInput(false); setCommentText(''); } }}
        >
          <div className="absolute bottom-0 left-0 right-0 bg-white border-t border-gray-200 px-4 py-3 flex items-center gap-3">
            <input
              ref={inputRef}
              value={commentText}
              onChange={e => setCommentText(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter') handleInlineComment(); }}
              placeholder="说点什么..."
              className="flex-1 bg-gray-100 rounded-full px-4 py-2.5 text-sm outline-none"
              autoFocus
            />
            <button
              onClick={handleInlineComment}
              disabled={!commentText.trim() || submitting}
              className={cn(
                'w-9 h-9 rounded-full flex items-center justify-center flex-shrink-0 transition-colors',
                commentText.trim() ? 'bg-[#fbbe30] text-white' : 'bg-gray-100 text-gray-400'
              )}
            >
              {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            </button>
          </div>
        </div>
      )}

      {/* 评论弹窗（发评论 + 查看全部 + 回复） */}
      {showCommentsSheet && (
        <CommentsSheet
          comments={comments}
          totalCount={comments.reduce((n, c) => n + 1 + (c.children?.length ?? 0), 0)}
          postUserId={post.userId}
          onClose={() => setShowCommentsSheet(false)}
          onNavigateUser={uid => { setShowCommentsSheet(false); navigate(`/user/${uid}`); }}
          onSubmit={async (text, parentId) => {
            try {
              await handleComment(text, parentId);
            } catch (err: any) {
              const reason = err?.response?.data?.error;
              showToast(reason ? `您的评论${reason}，请修改后重试` : '发送失败，请稍后再试', 'error');
              throw err;
            }
          }}
          onDelete={async (commentId, parentId) => {
            try {
              await api.posts.deleteComment(Number(id), commentId);
              setComments(prev => parentId
                ? prev.map(c => c.id === parentId
                    ? { ...c, children: (c.children ?? []).filter(ch => ch.id !== commentId) }
                    : c)
                : prev.filter(c => c.id !== commentId)
              );
              showToast('已删除', 'success');
            } catch {
              showToast('删除失败', 'error');
            }
          }}
        />
      )}

      {inlineDeleteTarget && (
        <ConfirmDialog
          title="删除这条评论？"
          desc="删除后无法恢复"
          icon={<Trash2 className="w-5 h-5" />}
          confirmText="删除"
          loading={inlineDeleting}
          onConfirm={async () => {
            if (!inlineDeleteTarget) return;
            setInlineDeleting(true);
            try {
              await api.posts.deleteComment(Number(id), inlineDeleteTarget.id);
              setComments(prev => prev.filter(c => c.id !== inlineDeleteTarget.id));
              setInlineDeleteTarget(null);
              showToast('已删除', 'success');
            } catch {
              showToast('删除失败', 'error');
            } finally {
              setInlineDeleting(false);
            }
          }}
          onCancel={() => setInlineDeleteTarget(null)}
        />
      )}

      {showDeleteConfirm && (
        <ConfirmDialog
          title="确认删除帖子？"
          desc="删除后无法恢复"
          icon={<Trash2 className="w-5 h-5" />}
          confirmText="删除"
          loading={deleting}
          onConfirm={handleDelete}
          onCancel={() => setShowDeleteConfirm(false)}
        />
      )}

      {/* 回到顶部 */}
      {showBackTop && (
        <button
          onClick={() => scrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' })}
          className="fixed bottom-24 right-4 z-30 w-10 h-10 rounded-full bg-white shadow-md border border-gray-100 flex items-center justify-center text-gray-500 active:scale-95 transition-transform"
        >
          <ChevronUp className="w-5 h-5" />
        </button>
      )}

      {toast && <Toast message={toast} type={toastType} />}
    </div>
  );
}
