import { useNavigate, useParams } from 'react-router-dom';
import { Heart, MapPin, Share, CheckCircle, Info, MessagesSquare, ArrowLeft, X, Link as LinkIcon, Loader2, Syringe, Pencil, Trash2 } from 'lucide-react';
import { Toast } from '../components/Toast';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { cn } from '../lib/utils';
import { useState, useEffect, useRef, useCallback } from 'react';
import { api, Pet } from '../lib/api';
import { useAuthStore } from '../stores/auth';

interface ShareChannel {
  id: string;
  label: string;
  iconClassName: string;
  iconColor: string;
}

const SHARE_CHANNELS: ShareChannel[] = [
  { id: 'qq', label: 'QQ', iconClassName: 'iconfont icon-QQ', iconColor: 'text-[#12B7F5]' },
  { id: 'wechat', label: '微信', iconClassName: 'iconfont icon-weixin', iconColor: 'text-[#07C160]' },
  { id: 'telegram', label: 'Telegram', iconClassName: 'iconfont icon-telegram', iconColor: 'text-[#0088CC]' },
  { id: 'whatsapp', label: 'WhatsApp', iconClassName: 'iconfont icon-whatsapp', iconColor: 'text-[#25D366]' },
  { id: 'email', label: '邮箱', iconClassName: 'iconfont icon-email', iconColor: 'text-[#FBBE30]' },
];

const GENDER_LABEL: Record<number, string> = { 0: '女孩', 1: '男孩' };
const STATUS_LABEL: Record<number, string> = { 0: '领养中', 1: '已领养', 2: '已下架' };

export default function PetDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const isLoggedIn = useAuthStore(s => s.isLoggedIn);
  const myId = useAuthStore(s => s.user?.id);

  const [pet, setPet] = useState<Pet | null>(null);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [loading, setLoading] = useState(true);
  const [favorited, setFavorited] = useState(false);
  const [favLoading, setFavLoading] = useState(false);

  const [currentImage, setCurrentImage] = useState(0);
  const [showShare, setShowShare] = useState(false);
  const [toast, setToast] = useState('');
  const [applyStatus, setApplyStatus] = useState<{
    status: string; applicationId?: number; canReapply?: boolean;
    cooldownUntil?: string; daysLeft?: number;
  } | null>(null);
  const [applyCount, setApplyCount] = useState<number | null>(null);

  // 触摸轮播
  const touchStartX = useRef(0);
  const touchEndX = useRef(0);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 1800);
  }, []);

  useEffect(() => {
    if (!id) return;
    setLoading(true);
    api.pets.applyCount(Number(id))
      .then(r => setApplyCount(r.count))
      .catch(() => {});
    api.pets.get(Number(id))
      .then(data => {
        setPet(data);
        setFavorited(data.isFavorited ?? false);
      })
      .catch(() => showToast('加载失败'))
      .finally(() => setLoading(false));

    if (isLoggedIn) {
      api.pets.applyStatus(Number(id))
        .then(s => setApplyStatus(s))
        .catch(() => setApplyStatus({ status: 'none' }));
    } else {
      setApplyStatus({ status: 'none' });
    }
  }, [id, showToast]);

  const handleFavorite = async () => {
    if (!isLoggedIn) { navigate('/login'); return; }
    if (!pet || favLoading) return;
    const next = !favorited;
    setFavorited(next);
    setFavLoading(true);
    try {
      await api.pets.toggleFavorite(pet.id);
      showToast(next ? '收藏成功 ❤️' : '已取消收藏');
    } catch {
      setFavorited(!next);
      showToast('操作失败，请重试');
    } finally {
      setFavLoading(false);
    }
  };

  const handleShare = (channel: ShareChannel) => {
    showToast(`已分享至 ${channel.label}`);
    setShowShare(false);
  };

  const handleCopyLink = () => {
    showToast('链接已复制');
    setShowShare(false);
  };

  const handleDelete = async () => {
    if (!pet || deleting) return;
    setDeleting(true);
    try {
      await api.pets.delete(pet.id);
      showToast('已删除');
      setTimeout(() => navigate(-1), 800);
    } catch {
      showToast('删除失败，请重试');
    } finally {
      setDeleting(false);
      setShowDeleteConfirm(false);
    }
  };

  const isOwner = !!(myId && pet && Number(myId) === Number(pet.user.id));

  const prevImage = () => pet && setCurrentImage(i => (i - 1 + pet.images.length) % pet.images.length);
  const nextImage = () => pet && setCurrentImage(i => (i + 1) % pet.images.length);

  const onTouchStart = (e: React.TouchEvent) => { touchStartX.current = e.touches[0].clientX; };
  const onTouchEnd = (e: React.TouchEvent) => {
    touchEndX.current = e.changedTouches[0].clientX;
    const delta = touchStartX.current - touchEndX.current;
    if (Math.abs(delta) > 40) delta > 0 ? nextImage() : prevImage();
  };

  if (loading) {
    return (
      <div className="flex flex-col h-full bg-[#f8f7f5] items-center justify-center">
        <Loader2 className="w-8 h-8 text-[#fbbe30] animate-spin" />
      </div>
    );
  }

  if (!pet) {
    return (
      <div className="flex flex-col h-full bg-[#f8f7f5] items-center justify-center gap-3">
        <p className="text-slate-500 text-sm">宠物不存在或已下架</p>
        <button onClick={() => navigate(-1)} className="text-[#fbbe30] text-sm font-medium">返回</button>
      </div>
    );
  }

  const images = pet.images?.length ? pet.images : ['https://images.unsplash.com/photo-1543852786-1cf6624b9987?auto=format&fit=crop&q=80&w=600&h=600'];

  return (
    <div className="flex flex-col h-full bg-[#f8f7f5]">
      <header className="shrink-0 flex items-center justify-between px-4 py-3 bg-white border-b border-slate-100 z-20">
        <div className="flex items-center gap-1">
          <button onClick={() => navigate(-1)} className="flex size-8 items-center justify-center transition-colors active:scale-95 -ml-2 text-slate-900">
            <ArrowLeft className="w-5 h-5" />
          </button>
          <h2 className="text-lg font-bold text-slate-900">宠物详情</h2>
        </div>
        <button onClick={() => setShowShare(true)} className="flex size-8 items-center justify-center rounded-full hover:bg-slate-100 transition-colors active:scale-95">
          <Share className="w-5 h-5 text-slate-900" />
        </button>
      </header>

      <main className="flex-1 overflow-y-auto">
        {/* 图片轮播 */}
        <div
          className="relative aspect-square w-full bg-slate-100 shrink-0 overflow-hidden"
          onTouchStart={onTouchStart}
          onTouchEnd={onTouchEnd}
        >
          <div
            className="flex h-full transition-transform duration-300 ease-out"
            style={{ transform: `translateX(-${currentImage * 100}%)` }}
          >
            {images.map((src, idx) => (
              <img
                key={idx}
                src={src}
                alt={`${pet.name}-${idx + 1}`}
                className="w-full h-full object-cover shrink-0"
                draggable={false}
              />
            ))}
          </div>

          {/* 小点指示器 */}
          {images.length > 1 && (
            <div className="absolute bottom-4 left-0 right-0 flex justify-center gap-1.5">
              {images.map((_, idx) => (
                <button
                  key={idx}
                  onClick={() => setCurrentImage(idx)}
                  className={cn(
                    'h-1.5 rounded-full transition-all duration-300',
                    idx === currentImage ? 'w-4 bg-white' : 'w-1.5 bg-white/50'
                  )}
                />
              ))}
            </div>
          )}

          {/* 图片计数 */}
          {images.length > 1 && (
            <div className="absolute top-3 right-3 bg-black/40 text-white text-[11px] px-2 py-0.5 rounded-full">
              {currentImage + 1}/{images.length}
            </div>
          )}
        </div>

        <div className="px-5 py-5 bg-white -mt-4 relative rounded-t-3xl shadow-[0_-4px_16px_rgba(0,0,0,0.05)]">
          <div className="flex justify-between items-start mb-2">
            <div className="flex items-baseline gap-1.5 flex-wrap">
              <h1 className="text-slate-900 text-2xl font-bold leading-tight tracking-tight">{pet.name}</h1>
              {pet.locationName && (
                <span className="flex items-center gap-0.5 text-slate-400 text-[11px] ml-1">
                  <MapPin className="w-2.5 h-2.5 shrink-0" />{pet.locationName}
                </span>
              )}
            </div>
            <button
              onClick={handleFavorite}
              disabled={favLoading}
              className={cn(
                'h-8 w-8 rounded-full flex items-center justify-center active:scale-95 transition-all',
                favorited ? 'bg-rose-50' : 'bg-slate-50'
              )}
            >
              <Heart className={cn('w-4 h-4 transition-colors', favorited ? 'text-rose-500 fill-rose-500' : 'text-[#fbbe30]')} />
            </button>
          </div>

          <div className="flex gap-2 flex-wrap mb-4">
            <span className="text-[10px] font-bold text-[#fbbe30] bg-[#fbbe30]/10 px-2 py-0.5 rounded uppercase tracking-wider">
              {STATUS_LABEL[pet.status] ?? '领养中'}
            </span>
          </div>

          <div className="flex gap-3 overflow-x-auto pb-4" style={{ scrollbarWidth: 'none' }}>
            {[
              { label: '品种', value: (pet as any).breed || pet.category },
              { label: '年龄', value: /^\d+$/.test(pet.age) ? `${pet.age}岁` : pet.age },
              { label: '性别', value: GENDER_LABEL[pet.gender] ?? '未知' },
              { label: '体重', value: (pet as any).weight ?? '无资料' },
            ].map(item => (
              <div key={item.label} className="flex-1 min-w-[70px] bg-[#fdfcf9] rounded-xl p-2.5 border border-[#fbbe30]/20 flex flex-col items-center justify-center text-center">
                <span className="text-[10px] text-slate-500 mb-0.5">{item.label}</span>
                <span className="text-xs font-bold text-slate-900 line-clamp-1">{item.value || '—'}</span>
              </div>
            ))}
          </div>
        </div>

        {/* 疫苗 + 特征标签 */}
        {(pet.vaccinated !== 0 || pet.traits?.length > 0) && (
          <div className="mt-2 bg-white px-5 py-5">
            {pet.vaccinated !== 0 && (
              <div className={cn(
                'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium mb-3',
                pet.vaccinated === 1 ? 'bg-green-50 text-green-600' : 'bg-slate-100 text-slate-500'
              )}>
                <Syringe className="w-3.5 h-3.5" />
                {pet.vaccinated === 1 ? '已完成疫苗接种' : '未接种疫苗'}
              </div>
            )}
            {pet.traits?.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {pet.traits.map(t => (
                  <span key={t} className="px-3 py-1 bg-teal-50 text-teal-600 text-[11px] font-medium rounded-full">{t}</span>
                ))}
              </div>
            )}
          </div>
        )}

        {pet.desc && (
          <div className="mt-2 bg-white px-5 py-5">
            <div className="flex items-center gap-3 mb-4">
              <Info className="w-4 h-4 text-[#fbbe30]" />
              <h3 className="text-[15px] font-bold text-slate-900">宠物故事</h3>
            </div>
            <p className="text-slate-600 text-xs leading-relaxed whitespace-pre-line">{pet.desc}</p>
          </div>
        )}

        {/* 领养要求 */}
        {pet.requirements?.length > 0 && (
          <div className="mt-2 bg-white px-5 py-5">
            <div className="flex items-center gap-3 mb-4">
              <CheckCircle className="w-4 h-4 text-[#fbbe30]" />
              <h3 className="text-[15px] font-bold text-slate-900">领养要求</h3>
            </div>
            <ul className="space-y-2">
              {pet.requirements.map(req => (
                <li key={req} className="flex gap-2">
                  <CheckCircle className="w-3.5 h-3.5 text-[#fbbe30] mt-0.5 shrink-0" />
                  <span className="text-slate-600 text-xs leading-snug">{req}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* 发布者信息 */}
        <div className="mt-2 bg-white px-5 py-5 pb-8">
          <div className="flex items-center justify-between pb-4 border-b border-slate-100">
            <div className="flex gap-3 items-center">
              <div className="relative">
                {pet.user.avatar ? (
                  <img src={pet.user.avatar} className="w-12 h-12 rounded-full object-cover" />
                ) : (
                  <div className="w-12 h-12 rounded-full bg-slate-200 flex items-center justify-center text-slate-400 text-lg font-bold">
                    {pet.user.nickname?.[0] ?? '?'}
                  </div>
                )}
              </div>
              <div className="flex flex-col">
                <span className="font-bold text-sm text-slate-900">{pet.user.nickname}</span>
                <span className="flex items-center gap-0.5 text-slate-400 text-[11px] mt-0.5">
                  <MapPin className="w-3 h-3" />{pet.locationName}
                </span>
              </div>
            </div>
            <button
              onClick={() => navigate(`/user/${pet.user.id}`)}
              className="px-4 py-1.5 rounded-full border border-slate-200 text-slate-700 text-xs font-bold shrink-0 active:scale-95 transition-transform"
            >
              主页
            </button>
          </div>
        </div>
      </main>

      {/* 申请热度提示 */}
      {!isOwner && applyCount !== null && applyCount > 0 && (
        <div className="shrink-0 px-4 py-2 bg-[#fbbe30]/8 border-t border-[#fbbe30]/20 flex items-center gap-1.5">
          <span className="text-sm">🔥</span>
          <p className="text-[11px] text-[#b8900a] font-medium">
            已有 <span className="font-bold">{applyCount}</span> 人申请领养，赶快行动吧！
          </p>
        </div>
      )}
      <div className="shrink-0 p-3 bg-white border-t border-slate-100 flex gap-3 items-center relative z-20">
        {isOwner ? (
          <>
            <button
              onClick={() => setShowDeleteConfirm(true)}
              className="flex flex-col items-center justify-center w-12 h-12 shrink-0 rounded-xl bg-red-50 text-red-500"
            >
              <Trash2 className="w-5 h-5 mb-0.5" />
              <span className="text-[9px] font-medium">删除</span>
            </button>
            <button
              onClick={() => navigate('/publish', { state: { editPet: pet } })}
              className="flex-1 h-12 bg-[#fbbe30] text-slate-900 font-bold text-[15px] rounded-xl shadow-sm active:scale-[0.98] transition-all flex items-center justify-center gap-2"
            >
              <Pencil className="w-4 h-4" />
              编辑信息
            </button>
          </>
        ) : (
          <>
            <button
              onClick={() => navigate(`/chat/${pet.user.id}`)}
              className="flex flex-col items-center justify-center w-12 h-12 shrink-0 rounded-xl bg-slate-50 text-slate-600"
            >
              <MessagesSquare className="w-5 h-5 mb-0.5" />
              <span className="text-[9px] font-medium">私信</span>
            </button>
            {applyStatus && ['pending', 'approved', 'completed'].includes(applyStatus.status) ? (
              <button
                onClick={() => navigate(`/application/${applyStatus.applicationId}`)}
                className="flex-1 h-12 bg-emerald-50 text-emerald-600 font-bold text-[15px] rounded-xl shadow-sm active:scale-[0.98] transition-all flex items-center justify-center gap-2 border border-emerald-200"
              >
                已申请，查看进度
              </button>
            ) : applyStatus?.status === 'rejected' && applyStatus.canReapply === false ? (
              <div className="flex-1 h-12 bg-slate-50 rounded-xl border border-slate-200 flex flex-col items-center justify-center">
                <p className="text-[12px] font-bold text-slate-500">申请冷却中</p>
                <p className="text-[10px] text-slate-400">还需等待 {applyStatus.daysLeft} 天可重新申请</p>
              </div>
            ) : (
              <button
                onClick={() => navigate(`/apply/${pet.id}`)}
                className="flex-1 h-12 bg-[#fbbe30] text-slate-900 font-bold text-[15px] rounded-xl shadow-sm active:scale-[0.98] transition-all flex items-center justify-center gap-2"
              >
                申请领养
              </button>
            )}
          </>
        )}
      </div>

      {/* 删除确认弹窗 */}
      {showDeleteConfirm && (
        <ConfirmDialog
          title="确认删除发布？"
          desc="删除后无法撤销，领养信息将永久移除"
          icon={<Trash2 className="w-5 h-5" />}
          confirmText="确认删除"
          loading={deleting}
          onConfirm={handleDelete}
          onCancel={() => setShowDeleteConfirm(false)}
        />
      )}

      {/* 分享弹窗 */}
      {showShare && (
        <div className="fixed inset-0 z-50 flex items-end justify-center" onClick={() => setShowShare(false)}>
          <div className="absolute inset-0 bg-black/40 animate-[fadeIn_0.2s_ease-out]" />
          <div onClick={e => e.stopPropagation()} className="relative w-full bg-white rounded-t-3xl px-5 pt-3 pb-6 shadow-2xl animate-[slideUp_0.25s_ease-out]">
            <div className="flex justify-center mb-2">
              <div className="w-10 h-1 rounded-full bg-slate-200" />
            </div>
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
