import { useState, useEffect, useRef } from 'react';
import { ArrowLeft, ChevronRight, Bot, MessageCircle, Check, X, Image as ImageIcon, CheckCircle2, ZoomIn, LoaderCircle } from 'lucide-react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { cn } from '../lib/utils';
import { api, FeedbackItem, FeedbackMessage, AiChatMsg, HumanSession } from '../lib/api';
import { useAuthStore } from '../stores/auth';
import { useToast } from '../components/Toast';
import { wsClient } from '../lib/wsClient';
import { checkImageSafe, preloadNsfwModel } from '../lib/moderation';

type Tab = 'submit' | 'history';
type AdminTab = 'sessions' | 'history' | 'forms';
type FormFilter = 'all' | 'unresolved' | 'resolved';

const CATEGORIES = [
  'Bug 反馈', '功能建议', '领养纠纷', '内容违规',
  '账号问题', '隐私安全', '支付问题', '其他',
];

const STATUS_CONFIG: Record<string, { label: string; color: string; bg: string }> = {
  pending:  { label: '待回复', color: 'text-[#b8900a]',   bg: 'bg-[#fbbe30]/10' },
  active:   { label: '已回复', color: 'text-blue-600',    bg: 'bg-blue-50' },
  resolved: { label: '已解决', color: 'text-emerald-600', bg: 'bg-emerald-50' },
};

const MAX_IMGS = 5;
const MAX_IMG_SIZE = 4 * 1024 * 1024;

function parseImages(raw: string | null): string[] {
  if (!raw) return [];
  try { return JSON.parse(raw); } catch { return []; }
}

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(r.result as string);
    r.onerror = rej;
    r.readAsDataURL(file);
  });
}

// ── 图片选择器 Hook ────────────────────────────────────────────────────────
function useImagePicker(max: number, onError: (msg: string) => void, moderateImages = false) {
  const [images, setImages] = useState<string[]>([]);
  const [checking, setChecking] = useState(false);
  const ref = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (moderateImages) preloadNsfwModel();
  }, [moderateImages]);

  const pick = () => ref.current?.click();

  const onFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    const remaining = max - images.length;
    if (files.length > remaining) { onError(`最多再选 ${remaining} 张`); return; }
    for (const f of files) {
      if (f.size > MAX_IMG_SIZE) { onError('单张图片不超过 4MB'); return; }
    }
    setChecking(true);
    try {
      const b64s = await Promise.all(files.map(readFileAsBase64));
      if (moderateImages) {
        const results = await Promise.all(b64s.map(checkImageSafe));
        const unsafe = results.find(result => !result.safe);
        if (unsafe) {
          onError(unsafe.reason ?? '图片内容违规，请更换后重试');
          return;
        }
      }
      setImages(prev => [...prev, ...b64s]);
    } catch {
      onError('图片读取或检测失败，请重试');
    } finally {
      setChecking(false);
    }
  };

  const remove = (i: number) => setImages(prev => prev.filter((_, idx) => idx !== i));

  const inputEl = (
    <input ref={ref} type="file" accept="image/*" multiple className="hidden" onChange={onFile} />
  );

  return { images, setImages, pick, remove, inputEl, checking };
}

function ImageLightbox({ src, onClose }: { src: string; onClose: () => void }) {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/85 p-4" onClick={onClose} role="dialog" aria-modal="true" aria-label="图片预览">
      <button onClick={onClose} className="absolute right-4 top-4 flex h-10 w-10 items-center justify-center rounded-full bg-white/15 text-white backdrop-blur" aria-label="关闭图片预览">
        <X className="h-5 w-5" />
      </button>
      <img src={src} alt="反馈图片大图" className="max-h-full max-w-full rounded-xl object-contain shadow-2xl" onClick={event => event.stopPropagation()} />
    </div>
  );
}

// ── 工单详情弹窗（Admin 可回复一次，User 只读） ───────────────────────────
function FeedbackDialog({
  item,
  adminId,
  myId,
  onClose,
  onResolved,
}: {
  item: FeedbackItem;
  adminId: number;
  myId: number;
  onClose: () => void;
  onResolved?: (id: number) => void;
}) {
  const isAdmin = myId === adminId;
  const { show: showToast, node: toastNode } = useToast();
  const [messages, setMessages] = useState<FeedbackMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [resolving, setResolving] = useState(false);
  const [resolved, setResolved] = useState(item.status === 'resolved');
  const [previewSrc, setPreviewSrc] = useState<string | null>(null);

  const { images, pick, remove, inputEl, setImages, checking } = useImagePicker(MAX_IMGS, showToast, false);

  useEffect(() => {
    api.feedback.messages(item.id)
      .then(setMessages)
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [item.id]);

  const adminReply = messages.find(m => m.fromUserId === adminId);
  const hasReplied = !!adminReply;
  const currentStatus = resolved ? 'resolved' : hasReplied ? 'active' : 'pending';

  const send = async () => {
    if ((!text.trim() && images.length === 0) || sending || checking) return;
    setSending(true);
    try {
      const msg = await api.feedback.sendMessage(item.id, text.trim(), images.length > 0 ? images : undefined);
      setMessages(prev => [...prev, msg]);
      setText(''); setImages([]);
    } catch (e: any) {
      showToast(e?.response?.data?.error ?? '发送失败', 'error');
    } finally {
      setSending(false);
    }
  };

  const resolve = async () => {
    if (resolving) return;
    setResolving(true);
    try {
      await api.feedback.resolve(item.id);
      setResolved(true);
      onResolved?.(item.id);
      showToast('已标记为已解决', 'success');
    } catch {
      showToast('操作失败', 'error');
    } finally {
      setResolving(false);
    }
  };

  const userImgs = parseImages(item.images);
  const adminReplyImgs = adminReply ? parseImages(adminReply.images) : [];
  const canSend = (text.trim().length > 0 || images.length > 0) && !sending && !checking;

  return (
    <div className="fixed inset-0 z-50 flex flex-col">
      <div className="absolute inset-0 bg-black/50" onClick={onClose} />
      <div className="relative mt-16 flex-1 bg-white rounded-t-3xl flex flex-col overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="shrink-0 flex items-center gap-3 px-4 py-3 border-b border-slate-100 bg-white">
          {item.user?.avatar
            ? <img src={item.user.avatar} className="w-9 h-9 rounded-full object-cover shrink-0" />
            : <div className="w-9 h-9 rounded-full bg-slate-100 flex items-center justify-center text-base shrink-0">👤</div>}
          <div className="flex-1 min-w-0">
            <p className="text-[14px] font-bold text-slate-800 truncate">{isAdmin ? (item.user?.nickname ?? '用户') : '我的工单'}</p>
            <div className="flex items-center gap-1.5 mt-0.5">
              <span className="text-[10px] bg-slate-100 text-slate-500 px-1.5 py-0.5 rounded-full">{item.type}</span>
              <span className={cn('text-[10px] font-bold px-1.5 py-0.5 rounded-full',
                STATUS_CONFIG[currentStatus]?.color,
                STATUS_CONFIG[currentStatus]?.bg)}>
                {STATUS_CONFIG[currentStatus]?.label}
              </span>
            </div>
          </div>
          {isAdmin && !resolved && (
            <button
              onClick={resolve}
              disabled={resolving}
              className="flex items-center gap-1 h-8 px-3 rounded-lg border border-slate-200 bg-white text-slate-500 text-[11px] font-medium active:scale-95 shrink-0 disabled:opacity-50"
            >
              {resolving ? <LoaderCircle className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
              {resolving ? '处理中' : '结束工单'}
            </button>
          )}
          <button onClick={onClose} className="w-8 h-8 flex items-center justify-center rounded-full bg-slate-100 shrink-0">
            <X className="w-4 h-4 text-slate-400" />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3 min-h-0">
          {/* Original feedback */}
          <div className="bg-[#f8f7f5] rounded-2xl p-4">
            <p className="text-[11px] font-bold text-slate-400 mb-2">用户反馈内容</p>
            <p className="text-[13px] text-slate-700 leading-relaxed whitespace-pre-wrap">{item.content}</p>
            {userImgs.length > 0 && (
              <div className="flex flex-wrap gap-1.5 mt-3">
                {userImgs.map((src, i) => (
                  <button key={i} onClick={() => setPreviewSrc(src)} className="group relative overflow-hidden rounded-xl" aria-label={`放大查看第 ${i + 1} 张图片`}>
                    <img src={src} alt="用户反馈附件" className="w-20 h-20 object-cover" />
                    <span className="absolute inset-0 flex items-center justify-center bg-black/0 text-transparent transition-colors group-hover:bg-black/25 group-hover:text-white">
                      <ZoomIn className="h-4 w-4" />
                    </span>
                  </button>
                ))}
              </div>
            )}
            {item.contact && (
              <p className="text-[11px] text-slate-400 mt-2">联系：{item.contact}</p>
            )}
            <p className="text-[10px] text-slate-300 mt-2">{new Date(item.createdAt).toLocaleString('zh-CN')}</p>
          </div>

          {/* Reply section */}
          {loading ? (
            <div className="flex justify-center py-6">
              <div className="w-5 h-5 border-2 border-[#fbbe30] border-t-transparent rounded-full animate-spin" />
            </div>
          ) : hasReplied ? (
            <div className="bg-[#fbbe30]/10 rounded-2xl p-4 border border-[#fbbe30]/30">
              <p className="text-[11px] font-bold text-[#b8900a] mb-2">官方回复</p>
              {adminReply!.content && (
                <p className="text-[13px] text-slate-700 leading-relaxed whitespace-pre-wrap">{adminReply!.content}</p>
              )}
              {adminReplyImgs.length > 0 && (
                <div className="flex flex-wrap gap-1.5 mt-3">
                  {adminReplyImgs.map((src, i) => (
                    <button key={i} onClick={() => setPreviewSrc(src)} className="group relative overflow-hidden rounded-xl" aria-label={`放大查看第 ${i + 1} 张图片`}>
                      <img src={src} alt="官方回复图片" className="w-20 h-20 object-cover rounded-xl" />
                      <span className="absolute inset-0 flex items-center justify-center bg-black/0 text-transparent transition-colors group-hover:bg-black/25 group-hover:text-white">
                        <ZoomIn className="h-4 w-4" />
                      </span>
                    </button>
                  ))}
                </div>
              )}
              <p className="text-[10px] text-slate-400 mt-2">{new Date(adminReply!.createdAt).toLocaleString('zh-CN')}</p>
            </div>
          ) : !isAdmin ? (
            <div className="flex flex-col items-center py-8 gap-2">
              <div className="w-10 h-10 rounded-full bg-[#fbbe30]/15 flex items-center justify-center">
                <LoaderCircle className="w-5 h-5 text-[#b8900a]" />
              </div>
              <p className="text-[13px] text-slate-500 font-medium">等待官方回复中</p>
              <p className="text-[11px] text-slate-400">通常在 1-2 个工作日内回复</p>
            </div>
          ) : null}

          {resolved && (
            <div className="flex items-center justify-center gap-2 py-2">
              <div className="flex-1 h-px bg-slate-100" />
              <span className="text-[11px] text-slate-400 flex items-center gap-1">
                <CheckCircle2 className="w-3 h-3 text-emerald-500" /> 工单已解决
              </span>
              <div className="flex-1 h-px bg-slate-100" />
            </div>
          )}
        </div>

        {/* Admin reply input — only shown once, before any reply exists */}
        {isAdmin && !hasReplied && !resolved && (
          <div className="shrink-0 border-t border-slate-100 bg-white">
            {images.length > 0 && (
              <div className="flex gap-2 px-4 pt-3 flex-wrap">
                {images.map((src, i) => (
                  <div key={i} className="relative">
                    <img src={src} className="w-16 h-16 rounded-xl object-cover border border-slate-100" />
                    <button onClick={() => remove(i)} className="absolute -top-1.5 -right-1.5 w-5 h-5 bg-slate-700 rounded-full flex items-center justify-center">
                      <X className="w-3 h-3 text-white" />
                    </button>
                  </div>
                ))}
              </div>
            )}
            <div className="flex items-end gap-2 px-4 py-3">
              {inputEl}
              <button onClick={pick} disabled={images.length >= MAX_IMGS || checking} className="w-9 h-9 flex items-center justify-center rounded-full bg-slate-100 shrink-0 active:scale-95 disabled:opacity-40" aria-label="上传图片">
                {checking ? <LoaderCircle className="w-4 h-4 text-slate-500 animate-spin" /> : <ImageIcon className="w-4 h-4 text-slate-500" />}
              </button>
              <textarea
                value={text}
                onChange={e => setText(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }}
                placeholder="回复用户…"
                rows={1}
                className="flex-1 bg-[#f8f7f5] rounded-2xl px-3.5 py-2 text-[13px] text-slate-800 placeholder-slate-300 outline-none resize-none leading-relaxed max-h-24"
              />
              <button
                onClick={send}
                disabled={!canSend}
                className={cn('w-9 h-9 flex items-center justify-center rounded-full shrink-0 transition-all active:scale-95',
                  canSend ? 'bg-[#fbbe30]' : 'bg-slate-100')}
              >
                <svg className={cn('w-4 h-4', canSend ? 'text-slate-900' : 'text-slate-300')} fill="currentColor" viewBox="0 0 24 24">
                  <path d="M2 21l21-9L2 3v7l15 2-15 2z" />
                </svg>
              </button>
            </div>
          </div>
        )}

        {toastNode}
      </div>
      {previewSrc && <ImageLightbox src={previewSrc} onClose={() => setPreviewSrc(null)} />}
    </div>
  );
}

// ── Admin 视图 ─────────────────────────────────────────────────────────────
function AdminView() {
  const navigate = useNavigate();
  const { show: showToast, node: toastNode } = useToast();
  const myId = useAuthStore(s => s.user?.id)!;
  const ADMIN_ID = myId;

  const [adminTab, setAdminTab] = useState<AdminTab>('sessions');
  const [sessions, setSessions] = useState<HumanSession[]>([]);
  const [sessionHistory, setSessionHistory] = useState<HumanSession[]>([]);
  const [forms, setForms] = useState<FeedbackItem[]>([]);
  const [formFilter, setFormFilter] = useState<FormFilter>('all');
  const [formDetail, setFormDetail] = useState<FeedbackItem | null>(null);

  useEffect(() => {
    Promise.allSettled([
      api.humanSessions.list(),
      api.humanSessions.history(),
      api.feedback.list(),
    ]).then(([sessRes, histRes, fbRes]) => {
      if (sessRes.status === 'fulfilled') setSessions(sessRes.value);
      if (histRes.status === 'fulfilled') setSessionHistory(histRes.value);
      if (fbRes.status === 'fulfilled') setForms(fbRes.value);
    });
  }, []);

  // reload forms when filter changes
  useEffect(() => {
    if (adminTab !== 'forms') return;
    api.feedback.list(formFilter).then(setForms).catch(() => {});
  }, [formFilter, adminTab]);

  useEffect(() => {
    return wsClient.onHumanEvent((ev: any) => {
      if (ev.type === 'human_request') {
        setSessions(prev => prev.find(s => s.id === ev.sessionId) ? prev : [...prev, {
          id: ev.sessionId, userId: ev.userId, status: 'waiting',
          createdAt: ev.createdAt, updatedAt: ev.createdAt,
          user: { id: ev.userId, nickname: ev.nickname, avatar: ev.avatar },
        }]);
      }
      if (ev.type === 'human_closed') {
        setSessions(prev => prev.filter(s => s.id !== ev.sessionId));
        api.humanSessions.history().then(setSessionHistory).catch(() => {});
      }
    });
  }, []);

  const acceptSession = async (session: HumanSession) => {
    await api.humanSessions.accept(session.id);
    navigate(`/chat/${session.user.id}`);
  };

  const closeSession = async (id: number) => {
    await api.humanSessions.close(id).catch(() => {});
    setSessions(prev => prev.filter(s => s.id !== id));
  };

  const pendingCount = sessions.filter(s => s.status === 'waiting').length;

  const seenUsers = new Set<number>();
  const uniqueSessions = sessionHistory.filter(s => {
    if (seenUsers.has(s.userId)) return false;
    seenUsers.add(s.userId);
    return true;
  });

  const filteredForms = formFilter === 'all' ? forms
    : formFilter === 'unresolved' ? forms.filter(f => f.status !== 'resolved')
    : forms.filter(f => f.status === 'resolved');

  return (
    <div className="flex flex-col h-full bg-[#f8f7f5]">
      <div className="shrink-0 flex bg-white border-b border-slate-100 px-4">
        {([
          { value: 'sessions', label: `会话处理${pendingCount ? ` (${pendingCount})` : ''}` },
          { value: 'history',  label: '历史记录' },
          { value: 'forms',    label: '表单反馈' },
        ] as { value: AdminTab; label: string }[]).map(t => (
          <button key={t.value} onClick={() => setAdminTab(t.value)} className="relative py-3 mr-6">
            <span className={cn('text-sm font-medium', adminTab === t.value ? 'text-slate-900 font-bold' : 'text-slate-400')}>{t.label}</span>
            {adminTab === t.value && <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-[#fbbe30] rounded-full" />}
          </button>
        ))}
      </div>

      <main className="flex-1 overflow-y-auto">
        {/* ── 会话处理 ── */}
        {adminTab === 'sessions' && (
          sessions.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-32 gap-3">
              <div className="text-4xl">💬</div>
              <p className="text-sm text-slate-400">暂无转人工请求</p>
            </div>
          ) : (
            <div className="px-4 py-3 space-y-3">
              {sessions.map(session => (
                <div key={session.id} className="bg-white rounded-2xl border border-slate-100 p-4">
                  <div className="flex items-center gap-3 mb-3">
                    <div className="w-10 h-10 rounded-full bg-slate-100 overflow-hidden shrink-0 flex items-center justify-center text-lg">
                      {session.user.avatar ? <img src={session.user.avatar} className="w-full h-full object-cover" /> : '👤'}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-[14px] font-bold text-slate-800">{session.user.nickname}</p>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        {new Date(session.createdAt).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })} 发起请求
                      </p>
                    </div>
                    <span className={cn('text-[11px] font-bold px-2.5 py-1 rounded-full shrink-0',
                      session.status === 'waiting' ? 'bg-amber-100 text-amber-600' : 'bg-emerald-100 text-emerald-600')}>
                      {session.status === 'waiting' ? '等待接受' : '进行中'}
                    </span>
                  </div>
                  <div className="flex gap-2">
                    {session.status === 'waiting' ? (
                      <button onClick={() => acceptSession(session)}
                        className="flex-1 h-9 rounded-full bg-[#fbbe30] text-slate-900 text-[13px] font-bold flex items-center justify-center gap-1.5 active:scale-95">
                        <Check className="w-4 h-4" /> 接受并进入聊天
                      </button>
                    ) : (
                      <button onClick={() => navigate(`/chat/${session.user.id}`)}
                        className="flex-1 h-9 rounded-full bg-[#fbbe30] text-slate-900 text-[13px] font-bold flex items-center justify-center gap-1.5 active:scale-95">
                        进入聊天
                      </button>
                    )}
                    <button onClick={() => closeSession(session.id)}
                      className="h-9 px-4 rounded-full bg-slate-100 text-slate-500 text-[13px] font-bold flex items-center justify-center gap-1 active:scale-95">
                      <X className="w-3.5 h-3.5" /> 关闭
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )
        )}

        {/* ── 历史记录 ── */}
        {adminTab === 'history' && (
          <div className="px-4 py-3 space-y-2.5">
            {uniqueSessions.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-24 gap-3">
                <MessageCircle className="w-10 h-10 text-slate-200" />
                <p className="text-sm text-slate-400">暂无人工客服历史记录</p>
              </div>
            ) : uniqueSessions.map(session => (
              <button key={session.id}
                onClick={() => navigate(`/chat/${session.user.id}?sessionId=${session.id}`)}
                className="w-full bg-white rounded-2xl border border-slate-100 p-4 text-left active:bg-slate-50">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-slate-100 overflow-hidden shrink-0 flex items-center justify-center">
                    {session.user.avatar ? <img src={session.user.avatar} alt="" className="w-full h-full object-cover" /> : '👤'}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[13px] font-bold text-slate-800 truncate">{session.user.nickname}</p>
                      <span className="text-[10px] text-slate-400 shrink-0">{new Date(session.updatedAt).toLocaleDateString('zh-CN')}</span>
                    </div>
                    <p className="text-[11px] text-slate-400 mt-1 truncate">
                      {session.lastMessage
                        ? (session.lastMessage.type === 'image' ? '[图片]' : session.lastMessage.content)
                        : '暂无聊天内容'}
                    </p>
                  </div>
                  <span className={cn('text-[10px] font-bold px-2 py-1 rounded-full shrink-0',
                    session.status === 'closed' ? 'bg-slate-100 text-slate-400' : 'bg-emerald-50 text-emerald-600')}>
                    {session.status === 'closed' ? '已结束' : '进行中'}
                  </span>
                </div>
              </button>
            ))}
          </div>
        )}

        {/* ── 表单反馈 ── */}
        {adminTab === 'forms' && (
          <div>
            {/* 筛选栏 */}
            <div className="flex gap-2 px-4 py-3 bg-white border-b border-slate-50">
              {([
                { value: 'all',        label: '全部' },
                { value: 'unresolved', label: '未解决' },
                { value: 'resolved',   label: '已解决' },
              ] as { value: FormFilter; label: string }[]).map(f => (
                <button key={f.value} onClick={() => setFormFilter(f.value)}
                  className={cn('h-7 px-3.5 rounded-full text-[12px] font-medium transition-all active:scale-95',
                    formFilter === f.value ? 'bg-[#fbbe30] text-slate-900 font-bold' : 'bg-slate-100 text-slate-400')}>
                  {f.label}
                </button>
              ))}
            </div>

            <div className="px-4 py-3 space-y-2.5">
              {filteredForms.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-20 gap-2">
                  <div className="text-3xl">📋</div>
                  <p className="text-sm text-slate-400">暂无反馈</p>
                </div>
              ) : filteredForms.map(item => {
                const cfg = STATUS_CONFIG[item.status] ?? STATUS_CONFIG.pending;
                return (
                  <button key={item.id} onClick={() => setFormDetail(item)}
                    className="w-full bg-white rounded-2xl border border-slate-100 p-4 text-left active:bg-slate-50">
                    <div className="flex items-center gap-2 mb-2">
                      <div className="w-7 h-7 rounded-full bg-slate-100 overflow-hidden flex items-center justify-center text-sm shrink-0">
                        {item.user?.avatar ? <img src={item.user.avatar} className="w-full h-full object-cover" /> : '👤'}
                      </div>
                      <p className="text-[12px] font-bold text-slate-700 truncate">{item.user?.nickname ?? '用户'}</p>
                      <span className="text-[11px] text-slate-400 bg-slate-100 px-1.5 py-0.5 rounded-full shrink-0">{item.type}</span>
                      <span className={cn('text-[11px] font-bold px-1.5 py-0.5 rounded-full ml-auto shrink-0', cfg.color, cfg.bg)}>{cfg.label}</span>
                    </div>
                    <p className="text-[13px] text-slate-700 line-clamp-2 leading-snug">{item.content}</p>
                    <div className="flex items-center gap-2 mt-2">
                      {parseImages(item.images).length > 0 && (
                        <span className="text-[10px] text-slate-400 flex items-center gap-0.5">
                          <ImageIcon className="w-3 h-3" />{parseImages(item.images).length} 张图片
                        </span>
                      )}
                      <span className="text-[10px] text-slate-300 ml-auto">
                        {new Date(item.updatedAt).toLocaleDateString('zh-CN')}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </main>

      {formDetail && (
        <FeedbackDialog
          item={formDetail}
          adminId={ADMIN_ID}
          myId={myId}
          onClose={() => setFormDetail(null)}
          onResolved={id => {
            setForms(prev => prev.map(f => f.id === id ? { ...f, status: 'resolved' } : f));
            setFormDetail(prev => prev?.id === id ? { ...prev, status: 'resolved' } : prev);
          }}
        />
      )}

      {toastNode}
    </div>
  );
}

// ── 用户视图 ─────────────────────────────────────────────────────────────
export default function Feedback() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const user = useAuthStore(s => s.user);
  const isAdmin = user?.id === 2;
  const { show: showToast, node: toastNode } = useToast();

  const openId = Number(searchParams.get('openId')) || null;
  const initTab = (searchParams.get('tab') as Tab) || 'submit';

  const [tab, setTab] = useState<Tab>(openId ? 'history' : initTab);
  const [category, setCategory] = useState('');
  const [content, setContent] = useState('');
  const [contact, setContact] = useState(user?.email ?? '');
  const [submitting, setSubmitting] = useState(false);

  const [feedbacks, setFeedbacks] = useState<FeedbackItem[]>([]);
  const [aiGroups, setAiGroups] = useState<{ date: string; messages: AiChatMsg[] }[]>([]);
  const [humanHistory, setHumanHistory] = useState<HumanSession[]>([]);
  const [loadingHist, setLoadingHist] = useState(false);
  const [detail, setDetail] = useState<FeedbackItem | null>(null);

  const { images: submitImgs, pick: pickImg, remove: removeImg, inputEl: imgInput, setImages: setSubmitImgs, checking: checkingSubmitImgs } = useImagePicker(MAX_IMGS, showToast, true);

  useEffect(() => {
    if (tab !== 'history') return;
    setLoadingHist(true);
    Promise.allSettled([api.feedback.list(), api.feedback.aiHistory(), api.humanSessions.history()])
      .then(([fbRes, aiRes, humanRes]) => {
        if (fbRes.status === 'fulfilled') {
          setFeedbacks(fbRes.value);
          if (openId) {
            const target = fbRes.value.find((f: FeedbackItem) => f.id === openId);
            if (target) setDetail(target);
          }
        }
        if (aiRes.status === 'fulfilled') setAiGroups(aiRes.value);
        if (humanRes.status === 'fulfilled') setHumanHistory(humanRes.value);
      }).finally(() => setLoadingHist(false));
  }, [tab]);

  const handleSubmit = async () => {
    if (!category || content.trim().length < 5 || submitting || checkingSubmitImgs) return;
    setSubmitting(true);
    try {
      await api.feedback.submit(category, content.trim(), contact || undefined, submitImgs.length > 0 ? submitImgs : undefined);
      showToast('提交成功，感谢您的反馈！', 'success');
      setCategory(''); setContent(''); setSubmitImgs([]); setTab('history');
    } catch {
      showToast('提交失败，请重试', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  if (isAdmin) {
    return (
      <div className="flex flex-col h-full bg-[#f8f7f5]">
        <header className="shrink-0 flex items-center px-4 py-3 bg-white border-b border-slate-100">
          <button onClick={() => navigate(-1)} className="flex size-8 items-center justify-center active:scale-95 -ml-2 mr-1">
            <ArrowLeft className="w-5 h-5" />
          </button>
          <h2 className="text-lg font-bold text-slate-900">客服管理</h2>
        </header>
        <AdminView />
      </div>
    );
  }

  const canSubmit = !!category && content.trim().length >= 5 && !checkingSubmitImgs;
  const latestHumanSession = humanHistory.find(s => s.lastMessage) ?? humanHistory[0];
  const hasActiveHumanSession = humanHistory.some(s => s.status !== 'closed');

  return (
    <div className="flex flex-col h-full bg-[#f8f7f5]">
      <header className="shrink-0 flex items-center px-4 py-3 bg-white border-b border-slate-100">
        <button onClick={() => navigate(-1)} className="flex size-8 items-center justify-center active:scale-95 -ml-2 mr-1">
          <ArrowLeft className="w-5 h-5" />
        </button>
        <h2 className="text-lg font-bold text-slate-900">意见反馈</h2>
      </header>

      <div className="shrink-0 flex bg-white border-b border-slate-100 px-4">
        {([{ value: 'submit', label: '提交反馈' }, { value: 'history', label: '历史记录' }] as { value: Tab; label: string }[]).map(t => (
          <button key={t.value} onClick={() => setTab(t.value)} className="relative py-3 mr-6">
            <span className={cn('text-sm font-medium', tab === t.value ? 'text-slate-900 font-bold' : 'text-slate-400')}>{t.label}</span>
            {tab === t.value && <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-[#fbbe30] rounded-full" />}
          </button>
        ))}
      </div>

      <main className="flex-1 overflow-y-auto">
        {tab === 'submit' && (
          <div className="px-4 py-4 space-y-3">
            <button onClick={() => navigate('/ai-chat')} className="w-full flex items-center gap-3 bg-white rounded-2xl px-4 py-3.5 border border-slate-100 active:bg-slate-50 text-left">
              <div className="w-10 h-10 rounded-xl bg-[#fbbe30]/15 flex items-center justify-center shrink-0">
                <Bot className="w-5 h-5 text-[#b8900a]" />
              </div>
              <div className="flex-1">
                <p className="text-[13px] font-bold text-slate-800">联系智能客服</p>
                <p className="text-[11px] text-slate-400 mt-0.5">24h 在线 · AI 解答 · 支持转人工</p>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-300 shrink-0" />
            </button>

            <div className="bg-white rounded-2xl p-4 border border-slate-100">
              <p className="text-[13px] font-bold text-slate-700 mb-3">反馈类型 <span className="text-rose-400">*</span></p>
              <div className="flex flex-wrap gap-2">
                {CATEGORIES.map(c => (
                  <button key={c} onClick={() => setCategory(c)}
                    className={cn('h-8 px-3.5 rounded-full text-[12px] font-medium transition-all active:scale-95',
                      category === c ? 'bg-[#fbbe30] text-slate-900 font-bold' : 'bg-slate-100 text-slate-500')}>
                    {c}
                  </button>
                ))}
              </div>
            </div>

            <div className="bg-white rounded-2xl p-4 border border-slate-100">
              <p className="text-[13px] font-bold text-slate-700 mb-2">问题描述 <span className="text-rose-400">*</span></p>
              <textarea value={content} onChange={e => setContent(e.target.value)}
                placeholder="请详细描述您遇到的问题，至少 5 个字…"
                className="w-full h-28 text-[13px] text-slate-800 placeholder-slate-300 resize-none outline-none leading-relaxed"
                maxLength={500} />
              <div className="flex items-center justify-between mt-1">
                <button onClick={pickImg} disabled={submitImgs.length >= MAX_IMGS || checkingSubmitImgs}
                  className="flex items-center gap-1 text-[11px] text-slate-400 active:opacity-60 disabled:opacity-30">
                  {checkingSubmitImgs ? <LoaderCircle className="w-3.5 h-3.5 animate-spin" /> : <ImageIcon className="w-3.5 h-3.5" />}
                  {checkingSubmitImgs ? '正在检测图片…' : `上传图片（${submitImgs.length}/${MAX_IMGS}）`}
                </button>
                <span className={cn('text-[11px]', content.length >= 500 ? 'text-rose-400' : 'text-slate-300')}>{content.length}/500</span>
              </div>
              {imgInput}
              {submitImgs.length > 0 && (
                <div className="flex flex-wrap gap-2 mt-2">
                  {submitImgs.map((src, i) => (
                    <div key={i} className="relative">
                      <img src={src} className="w-16 h-16 rounded-xl object-cover border border-slate-100" />
                      <button onClick={() => removeImg(i)} className="absolute -top-1.5 -right-1.5 w-5 h-5 bg-slate-700 rounded-full flex items-center justify-center">
                        <X className="w-3 h-3 text-white" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="bg-white rounded-2xl p-4 border border-slate-100">
              <p className="text-[13px] font-bold text-slate-700 mb-1">联系邮箱 <span className="text-slate-300 font-normal text-[11px]">（选填）</span></p>
              <input value={contact} onChange={e => setContact(e.target.value)} placeholder="your@email.com" type="email"
                className="w-full text-[13px] text-slate-800 placeholder-slate-300 outline-none mt-1" />
            </div>

            <button onClick={handleSubmit} disabled={!canSubmit || submitting}
              className={cn('w-full h-12 rounded-2xl font-bold text-[15px] transition-all active:scale-[0.98]',
                canSubmit && !submitting ? 'bg-[#fbbe30] text-slate-900 shadow-sm' : 'bg-slate-100 text-slate-300')}>
              {checkingSubmitImgs ? '图片检测中…' : submitting ? '提交中…' : '提交反馈'}
            </button>
          </div>
        )}

        {tab === 'history' && (
          <div className="px-4 py-3 space-y-4">
            {loadingHist ? (
              <div className="flex justify-center py-16">
                <div className="w-6 h-6 border-2 border-[#fbbe30] border-t-transparent rounded-full animate-spin" />
              </div>
            ) : (
              <>
                {aiGroups.length > 0 && (
                  <div>
                    <p className="text-[12px] font-bold text-slate-400 mb-2">智能客服记录</p>
                    <button onClick={() => navigate('/ai-chat')}
                      className="w-full bg-white rounded-2xl border border-slate-100 p-3.5 flex items-center gap-3 active:bg-slate-50">
                      <img src="https://api.dicebear.com/7.x/bottts/svg?seed=xiaoxiao-bot&backgroundColor=fbbe30" className="w-10 h-10 rounded-full bg-[#fbbe30]/20" />
                      <div className="flex-1 text-left">
                        <p className="text-[13px] font-bold text-slate-800">晓晓智能客服</p>
                        <p className="text-[11px] text-slate-400 mt-0.5 line-clamp-1">
                          {aiGroups[aiGroups.length - 1]?.messages.at(-1)?.content ?? '查看历史对话'}
                        </p>
                      </div>
                      <ChevronRight className="w-4 h-4 text-slate-300 shrink-0" />
                    </button>
                  </div>
                )}

                {humanHistory.length > 0 && (
                  <div>
                    <p className="text-[12px] font-bold text-slate-400 mb-2">人工客服记录</p>
                    <button onClick={() => navigate(`/chat/${latestHumanSession?.adminId ?? 2}?supportHistory=all`)}
                      className="w-full bg-white rounded-2xl border border-slate-100 p-3.5 flex items-center gap-3 active:bg-slate-50">
                      <div className="w-10 h-10 rounded-full bg-[#fbbe30]/15 flex items-center justify-center shrink-0">
                        <MessageCircle className="w-5 h-5 text-[#b8900a]" />
                      </div>
                      <div className="flex-1 min-w-0 text-left">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-[13px] font-bold text-slate-800">人工客服</p>
                          <span className="text-[10px] text-slate-400 shrink-0">
                            {latestHumanSession ? new Date(latestHumanSession.updatedAt).toLocaleDateString('zh-CN') : ''}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-400 mt-0.5 truncate">
                          {latestHumanSession?.lastMessage
                            ? (latestHumanSession.lastMessage.type === 'image' ? '[图片]' : latestHumanSession.lastMessage.content)
                            : '查看全部人工客服聊天记录'}
                        </p>
                      </div>
                      <span className={cn('text-[10px] font-bold px-2 py-1 rounded-full shrink-0',
                        hasActiveHumanSession ? 'bg-emerald-50 text-emerald-600' : 'bg-slate-100 text-slate-400')}>
                        {hasActiveHumanSession ? '进行中' : '已结束'}
                      </span>
                      <ChevronRight className="w-4 h-4 text-slate-300 shrink-0" />
                    </button>
                  </div>
                )}

                {feedbacks.length > 0 && (
                  <div>
                    <p className="text-[12px] font-bold text-slate-400 mb-2">表单反馈</p>
                    <div className="space-y-2.5">
                      {feedbacks.map(item => {
                        const cfg = STATUS_CONFIG[item.status] ?? STATUS_CONFIG.pending;
                        return (
                          <button key={item.id} onClick={() => setDetail(item)}
                            className="w-full bg-white rounded-2xl border border-slate-100 p-4 text-left active:bg-slate-50">
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex-1 min-w-0">
                                <div className="flex items-center gap-2 mb-1.5">
                                  <span className="text-[11px] font-bold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-full">{item.type}</span>
                                  <span className={cn('text-[11px] font-bold px-2 py-0.5 rounded-full', cfg.color, cfg.bg)}>{cfg.label}</span>
                                </div>
                                <p className="text-[13px] text-slate-700 line-clamp-2 leading-snug">{item.content}</p>
                              </div>
                              <ChevronRight className="w-4 h-4 text-slate-300 shrink-0 mt-0.5" />
                            </div>
                            <p className="text-[10px] text-slate-300 mt-2 text-right">{new Date(item.updatedAt).toLocaleDateString('zh-CN')}</p>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {feedbacks.length === 0 && aiGroups.length === 0 && humanHistory.length === 0 && (
                  <div className="flex flex-col items-center justify-center py-24 gap-3">
                    <div className="text-4xl">💬</div>
                    <p className="text-sm text-slate-400">暂无历史记录</p>
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </main>

      {detail && (
        <FeedbackDialog
          item={detail}
          adminId={2}
          myId={user?.id ?? 0}
          onClose={() => setDetail(null)}
          onResolved={id => {
            setFeedbacks(prev => prev.map(f => f.id === id ? { ...f, status: 'resolved' } : f));
            setDetail(prev => prev?.id === id ? { ...prev, status: 'resolved' } : prev);
          }}
        />
      )}

      {toastNode}
    </div>
  );
}
