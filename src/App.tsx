import { useEffect, useState } from 'react';
import { Routes, Route } from 'react-router-dom';
import { AppLayout } from './components/Layout';
import { RequireAuth, RedirectIfLoggedIn } from './components/RequireAuth';
import Welcome from './pages/Welcome';
import { Login, Register, ForgotPassword } from './pages/Auth';
import Home from './pages/Home';
import Forum from './pages/Forum';
import Profile from './pages/Profile';
import Publish from './pages/Publish';
import ChatList from './pages/ChatList';
import PetDetail from './pages/PetDetail';
import Apply from './pages/Apply';
import Chat from './pages/Chat';
import UserProfile from './pages/UserProfile';
import PublishPost from './pages/PublishPost';
import ForumSearch from './pages/ForumSearch';
import ForumPost from './pages/ForumPost';
import Notifications from './pages/Notifications';
import EditProfile from './pages/EditProfile';
import MyPublish from './pages/MyPublish';
import MyFavorites from './pages/MyFavorites';
import MyLikes from './pages/MyLikes';
import MyApplications from './pages/MyApplications';
import MemberService from './pages/MemberService';
import Feedback from './pages/Feedback';
import AiChat from './pages/AiChat';
import CustomerService from './pages/CustomerService';
import JoinRescue from './pages/JoinRescue';
import ChangePhone from './pages/ChangePhone';
import ChangePassword from './pages/ChangePassword';
import ChangeEmail from './pages/ChangeEmail';
import BindEmail from './pages/BindEmail';
import MyFollowing from './pages/MyFollowing';
import ApplicationDetail from './pages/ApplicationDetail';
import IncomingApplicationDetail from './pages/IncomingApplicationDetail';
import IncomingApplications from './pages/IncomingApplications';
import Agreement from './pages/Agreement';
import Handover from './pages/Handover';
import Followup from './pages/Followup';
import { TokenGuard } from './components/TokenGuard';
import { useAuthStore } from './stores/auth';
import { getToken } from './lib/request';
import { wsClient } from './lib/wsClient';
import { useNavigate } from 'react-router-dom';

function AdminHumanAlert() {
  const user = useAuthStore(s => s.user);
  const navigate = useNavigate();
  const [alert, setAlert] = useState<{ sessionId: number; nickname: string } | null>(null);

  useEffect(() => {
    if (user?.id !== 2) return;
    return wsClient.onHumanEvent((ev: any) => {
      if (ev.type === 'human_request') {
        setAlert({ sessionId: ev.sessionId, nickname: ev.nickname });
      }
    });
  }, [user]);

  if (!alert) return null;

  return (
    <div className="fixed top-4 left-1/2 -translate-x-1/2 z-[200] w-[calc(100%-2rem)] max-w-sm">
      <div className="bg-white rounded-2xl shadow-xl border border-[#fbbe30]/40 p-4 flex items-center gap-3 animate-slide-down">
        <div className="w-10 h-10 rounded-full bg-[#fbbe30]/15 flex items-center justify-center shrink-0 text-xl">🙋</div>
        <div className="flex-1 min-w-0">
          <p className="text-[13px] font-bold text-slate-900">新转人工请求</p>
          <p className="text-[11px] text-slate-500 mt-0.5 truncate">{alert.nickname} 请求人工客服</p>
        </div>
        <div className="flex flex-col gap-1.5 shrink-0">
          <button
            onClick={() => { navigate('/feedback'); setAlert(null); }}
            className="h-7 px-3 rounded-full bg-[#fbbe30] text-slate-900 text-[11px] font-bold active:scale-95"
          >
            去处理
          </button>
          <button
            onClick={() => setAlert(null)}
            className="h-7 px-3 rounded-full bg-slate-100 text-slate-400 text-[11px] active:scale-95"
          >
            忽略
          </button>
        </div>
      </div>
    </div>
  );
}

export default function App() {
  const isLoggedIn = useAuthStore(s => s.isLoggedIn);

  // 登录后连接全局 WS，登出后断开
  useEffect(() => {
    if (isLoggedIn) {
      const token = getToken();
      if (token) wsClient.connect(token);
    } else {
      wsClient.disconnect();
    }
  }, [isLoggedIn]);

  return (
    <>
    <TokenGuard />
    <AdminHumanAlert />
    <Routes>
      <Route element={<AppLayout />}>
        <Route path="/" element={<Welcome />} />

        {/* 已登录自动跳转首页 */}
        <Route path="/login" element={<RedirectIfLoggedIn><Login /></RedirectIfLoggedIn>} />
        <Route path="/register" element={<RedirectIfLoggedIn><Register /></RedirectIfLoggedIn>} />
        <Route path="/forgot-password" element={<ForgotPassword />} />

        {/* 需要登录 */}
        <Route path="/publish"       element={<RequireAuth><Publish /></RequireAuth>} />
        <Route path="/apply/:id"     element={<RequireAuth><Apply /></RequireAuth>} />
        <Route path="/chat/:id"      element={<RequireAuth><Chat /></RequireAuth>} />
        <Route path="/publish-post"  element={<RequireAuth><PublishPost /></RequireAuth>} />
        <Route path="/notifications" element={<RequireAuth><Notifications /></RequireAuth>} />
        <Route path="/edit-profile"  element={<RequireAuth><EditProfile /></RequireAuth>} />
        <Route path="/change-phone"  element={<RequireAuth><ChangePhone /></RequireAuth>} />
        <Route path="/change-password" element={<RequireAuth><ChangePassword /></RequireAuth>} />
        <Route path="/change-email"    element={<RequireAuth><ChangeEmail /></RequireAuth>} />
        <Route path="/bind-email"      element={<RequireAuth><BindEmail /></RequireAuth>} />
        <Route path="/my-publish"    element={<RequireAuth><MyPublish /></RequireAuth>} />
        <Route path="/my-favorites"  element={<RequireAuth><MyFavorites /></RequireAuth>} />
        <Route path="/my-likes"      element={<RequireAuth><MyLikes /></RequireAuth>} />
        <Route path="/my-applications" element={<RequireAuth><MyApplications /></RequireAuth>} />
        <Route path="/member-service" element={<RequireAuth><MemberService /></RequireAuth>} />
        <Route path="/feedback"      element={<RequireAuth><Feedback /></RequireAuth>} />
        <Route path="/ai-chat"       element={<RequireAuth><AiChat /></RequireAuth>} />
        <Route path="/customer-service" element={<RequireAuth><CustomerService /></RequireAuth>} />
        <Route path="/join-rescue"   element={<RequireAuth><JoinRescue /></RequireAuth>} />
        <Route path="/my-following"        element={<RequireAuth><MyFollowing /></RequireAuth>} />
        <Route path="/application/:id"          element={<RequireAuth><ApplicationDetail /></RequireAuth>} />
        <Route path="/incoming-application/:id"  element={<RequireAuth><IncomingApplicationDetail /></RequireAuth>} />
        <Route path="/incoming-applications"     element={<RequireAuth><IncomingApplications /></RequireAuth>} />
        <Route path="/agreement/:id"             element={<RequireAuth><Agreement /></RequireAuth>} />
        <Route path="/handover/:id"              element={<RequireAuth><Handover /></RequireAuth>} />
        <Route path="/followup/:id"              element={<RequireAuth><Followup /></RequireAuth>} />

        {/* 公开 */}
        <Route path="/pet/:id"         element={<PetDetail />} />
        <Route path="/user/:id"        element={<UserProfile />} />
        <Route path="/forum/:id"       element={<ForumPost />} />
        <Route path="/forum-search"    element={<ForumSearch />} />
      </Route>

      <Route element={<AppLayout withBottomNav />}>
        <Route path="/home"    element={<RequireAuth><Home /></RequireAuth>} />
        <Route path="/forum"   element={<Forum />} />
        <Route path="/chat"    element={<RequireAuth><ChatList /></RequireAuth>} />
        <Route path="/profile" element={<RequireAuth><Profile /></RequireAuth>} />
      </Route>
    </Routes>
    </>
  );
}
