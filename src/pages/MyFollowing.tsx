import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Loader2, UserMinus } from 'lucide-react';
import { api } from '../lib/api';
import request from '../lib/request';
import { useAuthStore } from '../stores/auth';
import { ConfirmDialog } from '../components/ConfirmDialog';

type FollowUser = {
  id: number;
  nickname: string;
  avatar: string | null;
  bio: string | null;
};

export default function MyFollowing() {
  const navigate = useNavigate();
  const myId = useAuthStore(s => s.user?.id);

  const [tab, setTab] = useState<'following' | 'followers'>('following');
  const [following, setFollowing] = useState<FollowUser[]>([]);
  const [followers, setFollowers] = useState<FollowUser[]>([]);
  const [loading, setLoading] = useState(false);
  const [loaded, setLoaded] = useState<Record<string, boolean>>({});
  const [unfollowTarget, setUnfollowTarget] = useState<FollowUser | null>(null);
  const [unfollowing, setUnfollowing] = useState(false);

  const fetchList = async (mode: 'following' | 'followers') => {
    if (!myId || loaded[mode]) return;
    setLoading(true);
    try {
      const data = await request.get<never, { list: FollowUser[] }>(
        `/api/users/${myId}/follows`, { params: { mode } }
      );
      if (mode === 'following') setFollowing(data.list ?? []);
      else setFollowers(data.list ?? []);
      setLoaded(prev => ({ ...prev, [mode]: true }));
    } catch {
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchList(tab); }, [tab, myId]);

  const handleUnfollow = async () => {
    if (!unfollowTarget) return;
    setUnfollowing(true);
    try {
      await api.follows.toggle(unfollowTarget.id);
      setFollowing(prev => prev.filter(u => u.id !== unfollowTarget.id));
      setUnfollowTarget(null);
    } finally {
      setUnfollowing(false);
    }
  };

  const list = tab === 'following' ? following : followers;

  return (
    <div className="flex flex-col h-full bg-[#f8f7f5]">
      <header className="shrink-0 flex items-center gap-3 px-4 py-3 bg-white border-b border-slate-100">
        <button onClick={() => navigate(-1)} className="p-1 -ml-1 text-slate-600">
          <ArrowLeft className="w-5 h-5" />
        </button>
        <h2 className="text-base font-bold text-slate-900">我的关注</h2>
      </header>

      {/* Tab */}
      <div className="shrink-0 flex bg-white border-b border-slate-100">
        {(['following', 'followers'] as const).map(t => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`flex-1 py-2.5 text-sm font-medium transition-colors ${
              tab === t
                ? 'text-[#fbbe30] border-b-2 border-[#fbbe30]'
                : 'text-slate-400'
            }`}
          >
            {t === 'following' ? `关注 (${following.length})` : `粉丝 (${followers.length})`}
          </button>
        ))}
      </div>

      <main className="flex-1 overflow-y-auto">
        {loading ? (
          <div className="flex items-center justify-center h-40">
            <Loader2 className="w-6 h-6 animate-spin text-[#fbbe30]" />
          </div>
        ) : list.length === 0 ? (
          <p className="text-center text-sm text-slate-400 mt-20">
            {tab === 'following' ? '还没有关注任何人' : '还没有粉丝'}
          </p>
        ) : (
          <ul className="divide-y divide-slate-100 bg-white">
            {list.map(u => (
              <li key={u.id} className="flex items-center gap-3 px-4 py-3">
                <button onClick={() => navigate(`/user/${u.id}`)}>
                  <img
                    src={u.avatar || `https://api.dicebear.com/7.x/thumbs/svg?seed=${u.id}`}
                    className="w-11 h-11 rounded-full object-cover flex-shrink-0 bg-slate-100"
                  />
                </button>
                <div className="flex-1 min-w-0 cursor-pointer" onClick={() => navigate(`/user/${u.id}`)}>
                  <p className="text-sm font-medium text-slate-800 truncate">{u.nickname}</p>
                  {u.bio && <p className="text-xs text-slate-400 truncate mt-0.5">{u.bio}</p>}
                </div>
                {tab === 'following' && (
                  <button
                    onClick={() => setUnfollowTarget(u)}
                    className="flex items-center gap-1 px-3 py-1.5 rounded-full border border-slate-200 text-xs text-slate-500 active:bg-slate-50 flex-shrink-0"
                  >
                    <UserMinus className="w-3.5 h-3.5" />
                    取关
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </main>

      {unfollowTarget && (
        <ConfirmDialog
          title={`取消关注 ${unfollowTarget.nickname}？`}
          confirmText="取消关注"
          loading={unfollowing}
          onConfirm={handleUnfollow}
          onCancel={() => setUnfollowTarget(null)}
        />
      )}
    </div>
  );
}
