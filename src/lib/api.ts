import request from './request';

export type AuthUser = {
  id: number;
  username: string | null;
  nickname: string;
  avatar: string | null;
  phone: string | null;
  email: string | null;
  isVip: boolean;
};

export type Pet = {
  id: number;
  name: string;
  category: string;
  age: string;
  gender: number;
  desc: string | null;
  images: string[];
  locationName: string;
  adcode: string;
  lat: number | null;
  lng: number | null;
  breed: string | null;
  weight: string | null;
  status: number;
  vaccinated: number;      // 0=未知 1=已接种 2=未接种
  traits: string[];
  requirements: string[];
  isFavorited: boolean;
  createdAt: string;
  user: { id: number; nickname: string; avatar: string | null };
};

export type ForumComment = {
  id: number;
  postId: number;
  userId: number;
  parentId: number | null;
  content: string;
  createdAt: string;
  user: { id: number; nickname: string; avatar: string | null };
  children?: ForumComment[];
};

export type ForumPost = {
  id: number;
  userId: number;
  title: string;
  content: string;
  images: string[] | null;
  category: string | null;
  adcode: string | null;
  locationName: string | null;
  viewCount: number;
  likeCount: number;
  commentCount: number;
  favoriteCount?: number;
  isLiked: boolean;
  isFavorited?: boolean;
  allowComment: boolean;
  createdAt: string;
  user: { id: number; nickname: string; avatar: string | null };
  comments?: ForumComment[];
};

export type Notification = {
  id: number;
  userId: number;
  fromUserId: number;
  type:
    | 'like_post' | 'comment_post' | 'favorite_post' | 'follow' | 'feedback_reply'
    | 'application_received' | 'application_approved' | 'application_rejected'
    | 'agreement_to_sign' | 'agreement_signed' | 'agreement_completed'
    | 'handover_sent' | 'handover_scheduled' | 'handover_completed'
    | 'followup_received';
  targetId: number | null;
  isRead: boolean;
  createdAt: string;
  fromUser: { id: number; nickname: string; avatar: string | null };
};

export type FeedbackItem = {
  id: number;
  userId: number;
  type: string;
  content: string;
  contact: string | null;
  status: 'pending' | 'active' | 'resolved';
  reply: string | null;
  images: string | null;
  createdAt: string;
  updatedAt: string;
  user?: { id: number; nickname: string; avatar: string | null };
};

export type FeedbackMessage = {
  id: number;
  feedbackId: number;
  fromUserId: number;
  content: string;
  images: string | null;
  createdAt: string;
  fromUser: { id: number; nickname: string; avatar: string | null };
};

export type AiChatMsg = {
  id: number;
  userId: number;
  role: 'user' | 'assistant';
  content: string;
  createdAt: string;
};

export type HumanSession = {
  id: number;
  userId: number;
  status: 'waiting' | 'active' | 'closed';
  createdAt: string;
  updatedAt: string;
  user: { id: number; nickname: string; avatar: string | null };
  adminId?: number | null;
  lastMessage?: { type: 'text' | 'image'; content: string; createdAt: string } | null;
};

export type ApplicationFormData = {
  name: string;
  phone: string;
  city: string;
  housing: 'owned' | 'rented_allowed' | 'rented_not_allowed';
  familyMembers?: string;
  dailyTime: '<2h' | '2-4h' | '4h+';
  hasPetExp: boolean;
  willKeepAfterMove: 'yes' | 'uncertain';
  reason: string;
};

export type AdoptionAgreement = {
  id: number;
  applicationId: number;
  templateType: 'platform' | 'custom';
  customFileUrl: string | null;
  adopterSignature: string | null;
  adopterSignedAt: string | null;
  ownerSignature: string | null;
  ownerSignedAt: string | null;
  finalPdfUrl: string | null;
  status: 'pending' | 'adopter_signed' | 'completed';
  createdAt: string;
  updatedAt: string;
};

export type AdoptionHandover = {
  id: number;
  applicationId: number;
  method: 'transport' | 'offline';
  trackingNumber: string | null;
  appointmentTime: string | null;
  appointmentLat: number | null;
  appointmentLng: number | null;
  appointmentAddr: string | null;
  adopterCheckedIn: boolean;
  ownerPhotos: string | null;
  adopterPhotos: string | null;
  status: 'pending' | 'sent' | 'adopter_confirmed' | 'completed';
  createdAt: string;
  updatedAt: string;
};

export type AdoptionFollowup = {
  id: number;
  applicationId: number;
  day: 1 | 7 | 30;
  photos: string | null;
  note: string | null;
  submittedAt: string | null;
  status: 'pending' | 'submitted';
  createdAt: string;
};

export type PendingTask = {
  id: string;
  type: string;
  label: string;
  subLabel?: string;
  route: string;
  petName: string;
  petImage?: string | null;
};

export type ApplicationItem = {
  id: number;
  userId: number;
  petId: number;
  status: 'pending' | 'approved' | 'rejected' | 'cancelled' | 'completed';
  formData: ApplicationFormData | null;
  message: string | null;
  reason: string | null;
  createdAt: string;
  updatedAt: string;
  pet: {
    id: number; name: string; category: string; age: string;
    gender: number; images: string[]; locationName: string;
    userId?: number;
    user: { id: number; nickname: string; avatar: string | null };
  };
  user?: { id: number; nickname: string; avatar: string | null; phone?: string | null; email?: string | null };
  agreement?: { id: number; status: string; templateType: string } | AdoptionAgreement | null;
  handover?: { id: number; status: string; method: string } | AdoptionHandover | null;
  followups?: AdoptionFollowup[];
};

export type ChatMessage = {
  id: number;
  fromUserId: number;
  toUserId: number;
  type: 'text' | 'image';
  content: string;
  isRead: boolean;
  createdAt: string;
};

export type FullUser = AuthUser & {
  gender: number;
  petExp: number;
  bio: string | null;
  locationName: string | null;
};

export const api = {
  auth: {
    // 手机号或邮箱登录
    login: (account: string, password: string) =>
      request.post<never, { token: string; user: AuthUser }>('/api/auth/login', { account, password }),

    // 手机号注册（可选邮箱）
    registerPhone: (phone: string, password: string, nickname?: string, email?: string, emailCode?: string) =>
      request.post<never, { token: string; user: AuthUser }>('/api/auth/register-phone', {
        phone, password, nickname, email, emailCode,
      }),

    // 纯邮箱注册
    registerEmail: (email: string, emailCode: string, password: string, nickname?: string) =>
      request.post<never, { token: string; user: AuthUser }>('/api/auth/register-email', {
        email, emailCode, password, nickname,
      }),

    // 发送邮箱验证码
    sendEmailCode: (email: string) =>
      request.post<never, { ok: boolean }>('/api/auth/send-email-code', { email }),

    me: () =>
      request.get<never, AuthUser>('/api/auth/me'),

    logout: () =>
      request.post<never, { ok: boolean }>('/api/auth/logout'),

    resetPassword: (data: { phone?: string; email?: string; newPassword: string }) =>
      request.post<never, { ok: boolean }>('/api/auth/reset-password', data),
  },

  users: {
    getProfile: (id: number) =>
      request.get<never, {
        id: number; nickname: string; avatar: string | null;
        bio: string | null; locationName: string | null;
        joinedDays: number; publishedCount: number; adoptedCount: number;
        pets: { id: number; name: string; category: string; age: string; gender: number; images: string[]; status: number; locationName: string }[];
        posts: { id: number; title: string; content: string; images: unknown; viewCount: number; createdAt: string; likeCount: number; commentCount: number }[];
      }>(`/api/users/${id}`),
    getMe: () =>
      request.get<never, FullUser>('/api/users/me'),

    updateMe: (data: { nickname?: string; avatar?: string; gender?: number; petExp?: number; bio?: string }) =>
      request.patch<never, FullUser>('/api/users/me', data),

    bindPhone: (phone: string) =>
      request.post<never, FullUser>('/api/users/bind-phone', { phone }),

    rebindPhone: (phone: string) =>
      request.post<never, FullUser>('/api/users/rebind-phone', { phone }),

    verifyEmailIdentity: (code: string) =>
      request.post<never, { ok: boolean }>('/api/users/verify-email-identity', { code }),

    sendBindEmailCode: (email: string) =>
      request.post<never, { ok: boolean }>('/api/users/send-bind-email-code', { email }),

    bindEmail: (email: string, emailCode: string) =>
      request.post<never, FullUser>('/api/users/bind-email', { email, emailCode }),

    changeEmailStep1: (currentCode: string) =>
      request.post<never, { ok: boolean }>('/api/users/change-email', { step: 1, currentCode }),

    changeEmailStep2: (newEmail: string, newEmailCode: string) =>
      request.post<never, FullUser>('/api/users/change-email', { step: 2, newEmail, newEmailCode }),
  },

  pets: {
    list: (params?: { category?: string; adcode?: string; search?: string; lat?: number; lng?: number; radius?: number; page?: number; pageSize?: number }) =>
      request.get<never, { total: number; page: number; list: Pet[] }>('/api/pets', { params }),
    get: (id: number) =>
      request.get<never, Pet>(`/api/pets/${id}`),
    create: (data: unknown) =>
      request.post<never, Pet>('/api/pets', data),
    update: (id: number, data: unknown) =>
      request.put<never, Pet>(`/api/pets/${id}`, data),
    delete: (id: number) =>
      request.delete<never, void>(`/api/pets/${id}`),
    applyCount: (id: number) =>
      request.get<never, { count: number }>(`/api/pets/${id}/apply-count`),
    applyStatus: (id: number) =>
      request.get<never, {
        status: string;
        applicationId?: number;
        canReapply?: boolean;
        cooldownUntil?: string;
        daysLeft?: number;
      }>(`/api/pets/${id}/apply-status`),
    toggleFavorite: (id: number) =>
      request.post<never, { favorited: boolean }>(`/api/pets/${id}/favorite`),
    favorites: () =>
      request.get<never, Pet[]>('/api/pets/favorites'),
  },

  tags: {
    get: () =>
      request.get<never, { tags: string[] }>('/api/users/me/tags'),
    save: (tags: string[]) =>
      request.put<never, { tags: string[] }>('/api/users/me/tags', { tags }),
    delete: (tagId: string) =>
      request.delete<never, { tags: string[] }>(`/api/users/me/tags/${tagId}`),
  },

  posts: {
    list: (params: {
      tab?: string; sort?: string; category?: string;
      search?: string; adcode?: string; page?: number; pageSize?: number;
    }) =>
      request.get<never, { total: number; page: number; list: ForumPost[] }>('/api/posts', { params }),
    search: (q: string, category?: string, page = 1) =>
      request.get<never, { total: number; page: number; list: ForumPost[] }>(
        '/api/posts/search', { params: { q, category, page } }
      ),
    get: (id: number) =>
      request.get<never, ForumPost>(`/api/posts/${id}`),
    create: (data: unknown) =>
      request.post<never, ForumPost>('/api/posts', data),
    comment: (postId: number, content: string, parentId?: number) =>
      request.post<never, ForumComment>(`/api/posts/${postId}/comments`, { content, parentId }),
    deleteComment: (postId: number, commentId: number) =>
      request.delete<never, void>(`/api/posts/${postId}/comments/${commentId}`),
    like: (postId: number) =>
      request.post<never, { liked: boolean }>(`/api/posts/${postId}/like`),
    favorite: (postId: number) =>
      request.post<never, { favorited: boolean }>(`/api/posts/${postId}/favorite`),
    delete: (postId: number) =>
      request.delete<never, void>(`/api/posts/${postId}`),
    myFavorites: () =>
      request.get<never, ForumPost[]>('/api/posts/favorites'),
  },

  notifications: {
    list: (page = 1) =>
      request.get<never, { total: number; page: number; unreadCount: number; list: Notification[] }>(
        '/api/notifications', { params: { page } }
      ),
    unreadCount: () =>
      request.get<never, { count: number }>('/api/notifications/unread-count'),
    readAll: () =>
      request.patch<never, { ok: boolean }>('/api/notifications/read-all'),
    read: (id: number) =>
      request.patch<never, { ok: boolean }>(`/api/notifications/${id}/read`),
  },

  follows: {
    toggle: (userId: number) =>
      request.post<never, { followed: boolean }>(`/api/users/${userId}/follow`),
    status: (userId: number) =>
      request.get<never, { followed: boolean }>(`/api/users/${userId}/follow-status`),
  },

  feedback: {
    submit: (type: string, content: string, contact?: string, images?: string[]) =>
      request.post<never, FeedbackItem>('/api/feedback', { type, content, contact, images }),
    list: (status?: string) =>
      request.get<never, FeedbackItem[]>(`/api/feedback${status ? `?status=${status}` : ''}`),
    messages: (id: number) =>
      request.get<never, FeedbackMessage[]>(`/api/feedback/${id}/messages`),
    sendMessage: (id: number, content: string, images?: string[]) =>
      request.post<never, FeedbackMessage>(`/api/feedback/${id}/messages`, { content, images }),
    resolve: (id: number) =>
      request.patch<never, FeedbackItem>(`/api/feedback/${id}/resolve`, {}),
    reply: (id: number, reply: string) =>
      request.patch<never, FeedbackItem>(`/api/feedback/${id}/reply`, { reply }),
    adminOnline: () =>
      request.get<never, { online: boolean; adminId: number | null }>('/api/feedback/admin-online'),
    aiChat: (content: string, image?: string) =>
      request.post<never, { id: number; content: string; createdAt: string }>('/api/feedback/ai-chat', { content, image }),
    aiHistory: () =>
      request.get<never, { date: string; messages: AiChatMsg[] }[]>('/api/feedback/ai-chat/history'),
  },

  applications: {
    pendingTasks: () =>
      request.get<never, { tasks: PendingTask[] }>('/api/applications/pending-tasks'),
    list: (status?: string) =>
      request.get<never, ApplicationItem[]>('/api/applications', { params: status ? { status } : {} }),
    get: (id: number) =>
      request.get<never, ApplicationItem>(`/api/applications/${id}`),
    pendingCount: () =>
      request.get<never, { count: number }>('/api/applications/pending-count'),
    submit: (petId: number, message?: string, formData?: Record<string, unknown>) =>
      request.post<never, ApplicationItem>('/api/applications', { petId, message, formData }),
    cancel: (id: number) =>
      request.patch<never, ApplicationItem>(`/api/applications/${id}/cancel`),
    incoming: (status?: string) =>
      request.get<never, ApplicationItem[]>('/api/applications/incoming', { params: status ? { status } : {} }),
    approve: (id: number) =>
      request.patch<never, ApplicationItem>(`/api/applications/${id}/approve`),
    reject: (id: number, reason?: string) =>
      request.patch<never, ApplicationItem>(`/api/applications/${id}/reject`, { reason }),
    // 协议
    createAgreement: (id: number, templateType?: string, customFileUrl?: string) =>
      request.post<never, AdoptionAgreement>(`/api/applications/${id}/agreement`, { templateType, customFileUrl }),
    adopterSign: (id: number, signature: string) =>
      request.patch<never, AdoptionAgreement>(`/api/applications/${id}/agreement/adopter-sign`, { signature }),
    ownerSign: (id: number, signature: string) =>
      request.patch<never, AdoptionAgreement>(`/api/applications/${id}/agreement/owner-sign`, { signature }),
    // 交接
    createHandover: (id: number, data: Partial<AdoptionHandover> & { method: string; ownerPhotos?: string[] }) =>
      request.post<never, AdoptionHandover>(`/api/applications/${id}/handover`, data),
    checkin: (id: number, lat: number, lng: number) =>
      request.patch<never, AdoptionHandover>(`/api/applications/${id}/handover/checkin`, { lat, lng }),
    completeHandover: (id: number, adopterPhotos?: string[]) =>
      request.patch<never, AdoptionHandover>(`/api/applications/${id}/handover/complete`, { adopterPhotos }),
    // 回访
    followups: (id: number) =>
      request.get<never, AdoptionFollowup[]>(`/api/applications/${id}/followups`),
    submitFollowup: (id: number, day: number, photos: string[], note?: string) =>
      request.post<never, AdoptionFollowup>(`/api/applications/${id}/followups/${day}`, { photos, note }),
  },

  humanSessions: {
    mine: () =>
      request.get<never, HumanSession | null>('/api/human-sessions/mine'),
    create: () =>
      request.post<never, HumanSession>('/api/human-sessions'),
    list: () =>
      request.get<never, HumanSession[]>('/api/human-sessions'),
    history: () =>
      request.get<never, HumanSession[]>('/api/human-sessions/history'),
    messages: (id: number) =>
      request.get<never, { session: HumanSession; list: ChatMessage[] }>(`/api/human-sessions/${id}/messages`),
    allMessages: () =>
      request.get<never, { adminId: number | null; list: ChatMessage[] }>('/api/human-sessions/messages'),
    accept: (id: number) =>
      request.patch<never, HumanSession>(`/api/human-sessions/${id}/accept`),
    close: (id: number) =>
      request.patch<never, HumanSession>(`/api/human-sessions/${id}/close`),
    adminOnline: () =>
      request.get<never, { online: boolean; adminId: number | null }>('/api/human-sessions/admin-online'),
  },

  messages: {
    unreadCount: () =>
      request.get<never, { count: number }>('/api/messages/unread-count'),
    conversations: () =>
      request.get<never, unknown[]>('/api/messages/conversations'),
    deleteConversation: (otherId: number) =>
      request.delete<never, { ok: boolean }>(`/api/messages/conversations/${otherId}`),
    history: (targetUserId: number, page = 1, pageSize = 30) =>
      request.get<never, { total: number; page: number; list: ChatMessage[] }>(
        `/api/messages/${targetUserId}`, { params: { page, pageSize } }
      ),
    markRead: (targetUserId: number) =>
      request.patch(`/api/messages/${targetUserId}/read`),
  },
};


