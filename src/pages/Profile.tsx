import { useRef, useState, useEffect } from 'react';
import { Camera, ClipboardList, Crown, MessageSquarePlus, HeartHandshake, FileText, ChevronRight, PawPrint, Pen, Truck, MapPin, Image } from 'lucide-react';
import { PendingTask } from '../lib/api';
import { useNavigate } from 'react-router-dom';
import { useAuthStore } from '../stores/auth';
import { api } from '../lib/api';
import { checkImageSafe } from '../lib/moderation';
import { useToast } from '../components/Toast';

/* 默认头像 SVG（内联 data URI） */
const DEFAULT_AVATAR = `data:image/svg+xml;utf8,${encodeURIComponent(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80">
  <circle cx="40" cy="40" r="40" fill="#fbbe30" opacity="0.2"/>
  <circle cx="40" cy="32" r="14" fill="#fbbe30"/>
  <ellipse cx="40" cy="72" rx="22" ry="16" fill="#fbbe30"/>
</svg>`)}`;

function taskIcon(type: string) {
  if (type.includes('application') || type.includes('incoming')) return PawPrint;
  if (type.includes('agreement')) return Pen;
  if (type.includes('handover') || type.includes('receipt') || type.includes('checkin')) return Truck;
  if (type.includes('followup') || type.includes('photo')) return Image;
  return FileText;
}

function PendingTaskCard({ task, onClick }: { task: import('../lib/api').PendingTask; onClick: () => void }) {
  const Icon = taskIcon(task.type);
  return (
    <div
      onClick={onClick}
      className="flex items-center gap-3 bg-white p-3 rounded-xl shadow-sm border border-slate-100 cursor-pointer active:bg-slate-50 transition-colors"
    >
      {task.petImage ? (
        <img src={task.petImage} alt={task.petName} className="size-10 rounded-full object-cover shrink-0" />
      ) : (
        <div className="size-10 rounded-full bg-[#fbbe30]/15 flex items-center justify-center text-[#fbbe30] shrink-0">
          <Icon className="w-4 h-4" />
        </div>
      )}
      <div className="flex-1 min-w-0">
        <p className="text-[13px] font-bold text-slate-900 truncate">{task.label}</p>
        <p className="text-[11px] text-slate-400 truncate">{task.subLabel ?? task.petName}</p>
      </div>
      <ChevronRight className="w-4 h-4 text-slate-300 shrink-0" />
    </div>
  );
}

export default function Profile() {
  const navigate   = useNavigate();
  const user       = useAuthStore(s => s.user);
  const updateUser = useAuthStore(s => s.updateUser);
;
  const fileRef    = useRef<HTMLInputElement>(null);

  const { show: showToast, node: toastNode } = useToast();
  const avatar   = user?.avatar || DEFAULT_AVATAR;
  const nickname = user?.nickname || '未命名用户';
  const isVip    = user?.isVip ?? false;

  const [stats, setStats] = useState({ following: 0, favorites: 0, posts: 0, likes: 0 });
  const [pendingTasks, setPendingTasks] = useState<PendingTask[] | null>(null);

  useEffect(() => {
    if (!user?.id) return;
    api.applications.pendingTasks().then(r => setPendingTasks(r.tasks)).catch(() => setPendingTasks([]));
    api.users.getProfile(user.id).then(p => {
      const pr = p as any;
      setStats({
        following: pr.followingCount    ?? 0,
        favorites: pr.favoritesCount    ?? 0,
        posts:     (pr.postsCount ?? 0) + (pr.publishedCount ?? 0),
        likes:     pr.totalLikesReceived ?? 0,
      });
    }).catch(() => {});
  }, [user?.id]);

  const handleAvatarChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Canvas 压缩到最大 400px、质量 0.75
    const compressImage = (f: File): Promise<string> =>
      new Promise((resolve, reject) => {
        const img = new Image();
        const url = URL.createObjectURL(f);
        img.onload = () => {
          const MAX = 400;
          const scale = Math.min(1, MAX / Math.max(img.width, img.height));
          const canvas = document.createElement('canvas');
          canvas.width  = Math.round(img.width  * scale);
          canvas.height = Math.round(img.height * scale);
          canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height);
          URL.revokeObjectURL(url);
          resolve(canvas.toDataURL('image/jpeg', 0.75));
        };
        img.onerror = reject;
        img.src = url;
      });

    try {
      const base64 = await compressImage(file);
      const safe = await checkImageSafe(base64);
      if (!safe.safe) {
        showToast('头像含有违规内容，请更换图片', 'error');
        return;
      }
      const updated = await api.users.updateMe({ avatar: base64 });
      if (user) {
        updateUser({ ...user, avatar: updated.avatar });
      }
      showToast('头像已更新', 'success');
    } catch {
      showToast('头像上传失败，请重试', 'error');
    }
    // 清空 input 以便同文件二次触发
    e.target.value = '';
  };

  return (
    <div className="flex flex-col h-full bg-[#f8f7f5]">
      <header className="shrink-0 flex items-center px-4 py-3 bg-white border-b border-slate-100 z-20">
        <h2 className="text-lg font-bold text-slate-900">个人中心</h2>
      </header>

      <main className="flex-1 overflow-y-auto px-4">
        {/* 头像 + 昵称 */}
        <div className="flex py-6 flex-col items-center gap-4">
          <div className="relative">
            <img
              src={avatar}
              alt="avatar"
              className="w-20 h-20 rounded-full object-cover ring-4 ring-[#fbbe30]/20 shadow-lg bg-[#fbbe30]/10"
            />
            <button
              onClick={() => fileRef.current?.click()}
              className="absolute bottom-0 right-0 w-7 h-7 bg-[#fbbe30] rounded-full flex items-center justify-center shadow-md border-2 border-white"
            >
              <Camera className="w-3.5 h-3.5 text-slate-900" />
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={handleAvatarChange}
            />
          </div>

          <div className="flex flex-col items-center gap-1">
            <p className="text-xl font-bold tracking-tight text-slate-900">{nickname}</p>
            {user?.username && (
              <p className="text-slate-400 text-xs">@{user.username}</p>
            )}
            {isVip ? (
              <div className="px-2 py-0.5 bg-[#fbbe30]/10 rounded-full flex items-center gap-1">
                <Crown className="w-3 h-3 text-[#fbbe30]" />
                <span className="text-[#fbbe30] text-[10px] font-bold uppercase tracking-wider">黄金会员</span>
              </div>
            ) : (
              <div
                onClick={() => navigate('/member-service')}
                className="px-2 py-0.5 bg-slate-100 rounded-full flex items-center gap-1 cursor-pointer"
              >
                <Crown className="w-3 h-3 text-slate-400" />
                <span className="text-slate-400 text-[10px]">开通会员享更多权益</span>
              </div>
            )}
          </div>

          <button
            onClick={() => navigate('/edit-profile')}
            className="flex items-center justify-center rounded-full h-8 px-6 bg-[#fbbe30] text-slate-900 text-[13px] font-bold shadow-sm hover:bg-[#fbbe30]/90 transition-all active:scale-95"
          >
            编辑资料
          </button>
        </div>

        {/* 数据统计 — 抖音风格单行 */}
        <div className="flex items-center bg-white rounded-2xl shadow-sm border border-slate-100 py-3">
          {[
            { num: stats.following, label: '关注', path: '/my-following' },
            { num: stats.favorites, label: '收藏', path: '/my-favorites' },
            { num: stats.posts,     label: '发布', path: '/my-publish' },
            { num: stats.likes,     label: '获赞', path: '/my-likes' },
          ].map((stat, i, arr) => (
            <button
              key={stat.label}
              onClick={() => navigate(stat.path)}
              className={`flex flex-1 flex-col items-center gap-0.5 active:opacity-60 transition-opacity ${i < arr.length - 1 ? 'border-r border-slate-100' : ''}`}
            >
              <span className="text-slate-900 text-[17px] font-bold leading-tight">{stat.num}</span>
              <span className="text-slate-400 text-[11px]">{stat.label}</span>
            </button>
          ))}
        </div>

        {/* 待处理 */}
        <div className="pt-6">
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-slate-900 text-[15px] font-bold">待处理</h3>
            {pendingTasks !== null && pendingTasks.length > 2 && (
              <span
                className="text-[#fbbe30] text-xs font-medium cursor-pointer"
                onClick={() => navigate('/my-applications')}
              >
                查看全部
              </span>
            )}
          </div>

          {pendingTasks === null ? (
            <div className="bg-white rounded-xl shadow-sm border border-slate-100 p-4 flex justify-center">
              <div className="w-5 h-5 border-2 border-[#fbbe30] border-t-transparent rounded-full animate-spin" />
            </div>
          ) : pendingTasks.length === 0 ? (
            <div className="flex items-center gap-3 bg-white p-3 rounded-xl shadow-sm border border-slate-100">
              <div className="size-10 rounded-full bg-slate-100 flex items-center justify-center text-slate-300">
                <FileText className="w-4 h-4" />
              </div>
              <p className="text-[13px] text-slate-400">暂无待处理事项</p>
            </div>
          ) : (
            <div className="space-y-2">
              {pendingTasks.slice(0, 2).map(task => (
                <PendingTaskCard key={task.id} task={task} onClick={() => navigate(task.route)} />
              ))}
              {pendingTasks.length > 2 && (
                <button
                  onClick={() => navigate('/my-applications')}
                  className="w-full py-2.5 rounded-xl bg-slate-50 border border-slate-100 text-[12px] text-slate-400 font-medium active:bg-slate-100"
                >
                  还有 {pendingTasks.length - 2} 项待处理，查看全部
                </button>
              )}
            </div>
          )}
        </div>

        {/* 功能管理 */}
        <div className="pt-6 pb-6">
          <h3 className="text-slate-900 text-[15px] font-bold mb-3">功能管理</h3>
          <div className="grid grid-cols-4 gap-3 bg-white p-4 rounded-xl shadow-sm border border-slate-100">
            {[
              { icon: ClipboardList,     label: '我的申请', path: '/my-applications' },
              { icon: ClipboardList,     label: '收到的申请', path: '/incoming-applications' },
              { icon: Crown,             label: '会员服务', path: '/member-service' },
              { icon: MessageSquarePlus, label: user?.id === 2 ? '客服管理' : '意见反馈', path: '/feedback' },
              { icon: HeartHandshake,    label: '参与救助', path: '/join-rescue' },
            ].map(item => (
              <div
                key={item.label}
                onClick={() => navigate(item.path)}
                className="flex flex-col items-center gap-1.5 cursor-pointer hover:opacity-80 transition-opacity active:scale-90"
              >
                <div className="text-slate-700">
                  <item.icon className="w-6 h-6 stroke-[1.5px]" />
                </div>
                <p className="text-[11px] font-medium text-slate-600">{item.label}</p>
              </div>
            ))}
          </div>
        </div>
      </main>
      {toastNode}
    </div>
  );
}
