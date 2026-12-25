import React, { createContext, useContext, useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { auth, db, googleProvider } from '../firebase';
import {
  signInWithPopup,
  signOut,
  onAuthStateChanged,
  RecaptchaVerifier,
  signInWithPhoneNumber,
  linkWithPhoneNumber,
  ConfirmationResult,
  User as FirebaseUser,
} from 'firebase/auth';
import {
  collection,
  doc,
  documentId,
  setDoc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  where,
  orderBy,
  limit,
  startAfter,
  updateDoc,
  arrayUnion,
  arrayRemove,
  addDoc,
  deleteDoc,
  increment,
  writeBatch,
  QueryDocumentSnapshot,
  DocumentData,
} from 'firebase/firestore';
import { handleFirestoreError, OperationType } from '../utils/firestoreErrors';
import { DEFAULT_AVATAR, DEFAULT_COVER } from '../utils/defaultAssets';
import {
  getAllStoriesFromDB,
  saveMultipleStoriesToDB,
  deleteStoryFromDB,
  clearExpiredStoriesFromDB,
  StoredStory,
} from '../utils/storiesStorage';
import {
  saveReelToDB,
  getAllReelsFromDB,
  deleteReelFromDB,
  StoredReel,
} from '../utils/reelsStorage';
import {
  compressStoryImageToDataUrl,
  deleteSharedMediaAsset,
  isChunkedMediaUri,
  MAX_SHARED_VIDEO_BYTES,
  resolveSharedMediaUrl,
  uploadSharedVideoToCloud,
} from '../utils/cloudMedia';
import {
  acquireScreenWakeLock,
  getNotificationPermissionState,
  registerBackgroundSyncTags,
  releaseScreenWakeLock,
  requestBackgroundNotificationPermission,
  showBackgroundNotification,
  updateAppBadge,
} from '../utils/backgroundRuntime';

export type Language = 'ar' | 'en';
export type Theme = 'dark' | 'light';

export interface User {
  id: string;
  name: string;
  handle: string;
  avatar: string;
  coverImage: string;
  bio: string;
  followersCount: number;
  followingCount: number;
  friendsCount: number;
  viewsCount: number;
  isVerified: boolean;
  phoneVerified: boolean;
  phoneNumber?: string;
  email?: string;
  interests: string[];
  createdAt?: string;
}

export interface UserSettings {
  whoCanMessage: 'everyone' | 'friends';
  whoCanCall: 'everyone' | 'friends';
  showOnlineStatus: boolean;
  showReadReceipts: boolean;
  privateAccount: boolean;
  notifyLikes: boolean;
  notifyComments: boolean;
  notifyFriends: boolean;
  notifyLive: boolean;
  autoplayReels: boolean;
  dataSaver: boolean;
  runInBackground: boolean;
  backgroundAlerts: boolean;
  lastBackupDate: string | null;
}

export const DEFAULT_USER_SETTINGS: UserSettings = {
  whoCanMessage: 'everyone',
  whoCanCall: 'everyone',
  showOnlineStatus: true,
  showReadReceipts: true,
  privateAccount: false,
  notifyLikes: true,
  notifyComments: true,
  notifyFriends: true,
  notifyLive: true,
  autoplayReels: true,
  dataSaver: false,
  runInBackground: true,
  backgroundAlerts: true,
  lastBackupDate: null,
};

export interface DirectoryUser {
  id: string;
  name: string;
  handle: string;
  avatar: string;
  coverImage: string;
  bio: string;
  followersCount: number;
  followingCount: number;
  friendsCount: number;
  viewsCount: number;
  isVerified: boolean;
  phoneVerified: boolean;
  interests: string[];
}

export interface FriendRequest {
  id: string;
  fromId: string;
  fromName: string;
  fromHandle: string;
  fromAvatar: string;
  toId: string;
  toName: string;
  toHandle: string;
  toAvatar: string;
  status: 'pending' | 'accepted' | 'rejected';
  participants: string[];
  createdAt: string;
  updatedAt: string;
}

export interface Post {
  id: string;
  author: {
    id: string;
    name: string;
    handle: string;
    avatar: string;
    isVerified: boolean;
  };
  content: string;
  image?: string;
  videoUrl?: string;
  likes: number;
  isLiked?: boolean;
  likedBy?: string[];
  commentsCount: number;
  sharesCount: number;
  viewsCount: number;
  tags: string[];
  createdAt: string;
  createdAtMs: number;
}

export interface PostComment {
  id: string;
  postId: string;
  authorId: string;
  authorName: string;
  authorAvatar: string;
  text: string;
  createdAt: string;
  createdAtMs: number;
}

export interface Story {
  id: string;
  author: {
    id: string;
    name: string;
    avatar: string;
  };
  mediaUrl: string;
  mediaRef?: string;
  mediaType: 'image' | 'video';
  caption?: string;
  seen: boolean;
  createdAt: string;
  createdAtMs?: number;
  expiresAtMs?: number;
}

export interface Reel {
  id: string;
  author: {
    id: string;
    name: string;
    handle: string;
    avatar: string;
  };
  videoUrl: string;
  mediaRef?: string;
  videoPlaceholder: string;
  musicTitle: string;
  caption: string;
  likes: number;
  isLiked?: boolean;
  likedBy?: string[];
  comments: number;
  shares: number;
  viewsCount: number;
  tags: string[];
  isFollowing?: boolean;
  isUserUploaded?: boolean;
  createdAt?: string;
  createdAtMs?: number;
}

export interface ReelComment {
  id: string;
  reelId: string;
  authorId: string;
  authorName: string;
  authorHandle: string;
  authorAvatar: string;
  text: string;
  likes: number;
  isLiked: boolean;
  likedBy: string[];
  createdAt: string;
  createdAtMs: number;
}

export interface Message {
  id: string;
  senderId: string;
  senderName?: string;
  recipientId: string;
  chatId?: string;
  participants: string[];
  text?: string;
  audioData?: string;
  audioDuration?: number;
  isEncrypted: boolean;
  timestamp: string;
  createdAtMs: number;
  status: 'sent' | 'delivered' | 'read';
}

export interface ChatGroup {
  id: string;
  name: string;
  description?: string;
  avatar?: string;
  creatorId: string;
  memberIds: string[];
  adminIds: string[];
  lastMessageText?: string;
  lastMessageSender?: string;
  lastMessageAtMs?: number;
  createdAt?: string;
  createdAtMs: number;
  updatedAt?: string;
}

export interface GroupMessage {
  id: string;
  groupId: string;
  senderId: string;
  senderName: string;
  senderAvatar?: string;
  text?: string;
  audioData?: string;
  audioDuration?: number;
  timestamp: string;
  createdAtMs: number;
}

export interface LiveStream {
  id: string;
  hostId: string;
  hostName: string;
  hostHandle: string;
  hostAvatar: string;
  title: string;
  category: string;
  status: 'live' | 'ended';
  viewersCount: number;
  likesCount: number;
  startedAt: string;
  startedAtMs: number;
}

export interface LiveComment {
  id: string;
  streamId: string;
  authorId: string;
  authorName: string;
  authorAvatar: string;
  text: string;
  createdAt: string;
  createdAtMs: number;
}

export interface Community {
  id: string;
  name: string;
  description: string;
  membersCount: number;
  isPrivate: boolean;
  category: string;
  coverImage: string;
  isJoined?: boolean;
  members?: string[];
  rules: string[];
  createdBy?: string;
}

export interface NotificationItem {
  id: string;
  type: 'like' | 'comment' | 'follow' | 'community' | 'security' | 'live';
  title: string;
  content: string;
  timestamp: string;
  read: boolean;
  avatar?: string;
}

// Default fallback avatars and cover images are imported via defaultAssets.ts

function mapAuthErrorToArabic(err: any): string {
  const code = err?.code || '';
  switch (code) {
    case 'auth/invalid-phone-number':
      return 'رقم الهاتف غير صالح. يرجى كتابته بالصيغة الدولية مثل +9665XXXXXXXX.';
    case 'auth/operation-not-allowed':
      return 'خدمة الدخول عبر رسائل SMS غير مفعّلة بعد في مشروع Firebase. يرجى تفعيل خيار Phone من لوحة Firebase Authentication -> Sign-in method.';
    case 'auth/too-many-requests':
      return 'تم إرسال طلبات كثيرة مؤقتاً. يرجى الانتظار قليلاً ثم المحاولة مجدداً.';
    case 'auth/invalid-verification-code':
      return 'رمز التحقق غير صحيح. تأكد من الأرقام الـ 6 المرسلة في رسالة SMS.';
    case 'auth/code-expired':
      return 'انتهت صلاحية الرمز. اطلب رمز SMS جديداً.';
    case 'auth/credential-already-in-use':
      return 'رقم الهاتف هذا مرتبط مسبقاً بحساب آخر.';
    case 'auth/captcha-check-failed':
      return 'فشل التحقق الأمني reCAPTCHA. أعد المحاولة.';
    case 'auth/unauthorized-domain':
      return 'النطاق الحالي غير مضاف ضمن النطاقات المصرح بها في Firebase Authentication.';
    case 'auth/operation-not-supported-in-this-environment':
      return 'تسجيل الدخول عبر Google أو SMS لا يعمل من ملف محلي على الهاتف (file:// أو content://). افتح التطبيق عبر رابط الويب (https://) لتسجيل الدخول.';
    case 'auth/popup-blocked':
      return 'تم حظر نافذة تسجيل الدخول المنبثقة. اسمح بالنوافذ المنبثقة لهذا الموقع في متصفح كروم ثم أعد المحاولة.';
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return 'تم إغلاق نافذة تسجيل الدخول قبل إتمام العملية.';
    default:
      return err?.message || 'تعذر إتمام التحقق، يرجى المحاولة مجدداً.';
  }
}

interface SocialContextType {
  lang: Language;
  setLang: (lang: Language) => void;
  theme: Theme;
  setTheme: (theme: Theme) => void;
  user: User | null;
  firebaseAuthUser: FirebaseUser | null;
  authLoading: boolean;
  settings: UserSettings;
  updateUserProfile: (updates: Partial<Pick<User, 'name' | 'handle' | 'bio' | 'avatar' | 'coverImage' | 'interests'>>) => Promise<void>;
  updateUserSettings: (updates: Partial<UserSettings>) => Promise<void>;
  exportRealUserDataBackup: () => Promise<boolean>;

  // Directory, Follows & Friends
  allUsers: DirectoryUser[];
  hasMoreUsers: boolean;
  loadingMoreUsers: boolean;
  loadMoreUsers: () => Promise<void>;
  refreshUsersDirectory: () => Promise<void>;
  followingIds: string[];
  followerIds: string[];
  friendRequests: FriendRequest[];
  friendsIds: string[];
  incomingFriendRequests: FriendRequest[];
  outgoingFriendRequests: FriendRequest[];
  toggleFollowUser: (targetUserId: string) => Promise<void>;
  sendFriendRequest: (targetUser: { id: string; name: string; handle: string; avatar: string }) => Promise<void>;
  acceptFriendRequest: (requestId: string) => Promise<void>;
  declineFriendRequest: (requestId: string) => Promise<void>;
  removeFriend: (targetUserId: string) => Promise<void>;
  incrementProfileView: (targetUserId: string) => Promise<void>;

  // Posts & On-Demand Paginated Post Comments
  posts: Post[];
  hasMorePosts: boolean;
  loadingMorePosts: boolean;
  loadMorePosts: () => Promise<void>;
  postComments: Record<string, PostComment[]>;
  hasMorePostComments: Record<string, boolean>;
  loadingPostComments: Record<string, boolean>;
  loadPostComments: (postId: string) => Promise<void>;
  loadMorePostComments: (postId: string) => Promise<void>;
  addPost: (content: string, image?: string, tags?: string[]) => Promise<void>;
  deletePost: (postId: string) => Promise<void>;
  toggleLikePost: (postId: string) => Promise<void>;
  addPostComment: (postId: string, text: string) => Promise<void>;
  incrementPostView: (postId: string) => Promise<void>;

  // Stories
  stories: Story[];
  setStories: React.Dispatch<React.SetStateAction<Story[]>>;
  addStories: (
    items: Array<{ blob: Blob; mediaType: 'image' | 'video'; caption?: string }>,
    onProgress?: (percent: number) => void
  ) => Promise<void>;
  markStorySeen: (storyId: string) => Promise<void>;
  deleteStory: (storyId: string) => Promise<void>;

  // Reels & On-Demand Paginated Reel Comments
  reels: Reel[];
  hasMoreReels: boolean;
  loadingMoreReels: boolean;
  loadMoreReels: () => Promise<void>;
  reelComments: Record<string, ReelComment[]>;
  hasMoreReelComments: Record<string, boolean>;
  loadingReelComments: Record<string, boolean>;
  loadReelComments: (reelId: string) => Promise<void>;
  loadMoreReelComments: (reelId: string) => Promise<void>;
  addReel: (reelData: {
    videoBlob?: Blob;
    videoUrl?: string;
    caption: string;
    musicTitle?: string;
    tags?: string[];
    onProgress?: (percent: number) => void;
  }) => Promise<void>;
  deleteReel: (reelId: string) => Promise<void>;
  toggleLikeReel: (reelId: string) => Promise<void>;
  incrementReelView: (reelId: string) => Promise<void>;
  addReelComment: (reelId: string, text: string) => Promise<void>;
  toggleLikeReelComment: (commentId: string) => Promise<void>;
  toggleFollowReelAuthor: (authorId: string) => Promise<void>;

  // Messages (Text + Real Audio)
  messages: Message[];
  hasMoreMessages: boolean;
  loadingMoreMessages: boolean;
  loadOlderMessages: () => Promise<void>;
  sendEncryptedMessage: (payload: { text?: string; audioData?: string; audioDuration?: number; recipientId: string }) => Promise<Message | null>;

  // Group Chats (Members & Admins)
  chatGroups: ChatGroup[];
  groupMessages: Record<string, GroupMessage[]>;
  subscribeGroupMessages: (groupId: string | null) => void;
  createChatGroup: (payload: { name: string; description?: string; memberIds: string[] }) => Promise<ChatGroup | null>;
  sendGroupMessage: (payload: { groupId: string; text?: string; audioData?: string; audioDuration?: number }) => Promise<GroupMessage | null>;
  deleteGroupMessage: (groupId: string, messageId: string) => Promise<boolean>;
  updateChatGroupInfo: (groupId: string, payload: { name: string; description?: string }) => Promise<{ ok: boolean; error?: string }>;
  addGroupMember: (groupId: string, userId: string) => Promise<{ ok: boolean; error?: string }>;
  removeGroupMember: (groupId: string, userId: string) => Promise<{ ok: boolean; error?: string }>;
  toggleGroupAdmin: (groupId: string, userId: string) => Promise<{ ok: boolean; error?: string }>;
  leaveChatGroup: (groupId: string) => Promise<{ ok: boolean; error?: string }>;
  deleteChatGroup: (groupId: string) => Promise<{ ok: boolean; error?: string }>;

  // Live Streams
  liveStreams: LiveStream[];
  liveComments: Record<string, LiveComment[]>;
  subscribeLiveComments: (streamId: string | null) => void;
  createLiveStreamRecord: (title: string, category: string) => Promise<string | null>;
  endLiveStreamRecord: (streamId: string) => Promise<void>;
  addLiveComment: (streamId: string, text: string) => Promise<void>;
  likeLiveStreamRecord: (streamId: string) => Promise<void>;

  // On-demand chunked media resolver
  ensureMediaResolved: (mediaRef?: string) => void;

  // Communities, Notifications, Search, Auth
  communities: Community[];
  hasMoreCommunities: boolean;
  loadingMoreCommunities: boolean;
  loadMoreCommunities: () => Promise<void>;
  refreshCommunities: () => Promise<void>;
  createCommunity: (data: { name: string; description: string; isPrivate: boolean; category: string }) => Promise<void>;
  toggleJoinCommunity: (communityId: string) => Promise<void>;
  notifications: NotificationItem[];
  setNotifications: React.Dispatch<React.SetStateAction<NotificationItem[]>>;
  unreadNotifsCount: number;
  isAppInBackground: boolean;
  notificationPermission: NotificationPermission | 'unsupported';
  requestBackgroundNotifications: () => Promise<NotificationPermission | 'unsupported'>;
  sendTestBackgroundNotification: () => Promise<boolean>;
  isOffline: boolean;
  searchQuery: string;
  setSearchQuery: (q: string) => void;
  loginWithGoogleReal: () => Promise<void>;
  sendPhoneSmsOtp: (phoneNumber: string, containerId: string, mode: 'signin' | 'link') => Promise<{ ok: boolean; error?: string; code?: string }>;
  confirmPhoneSmsOtp: (otpCode: string) => Promise<{ ok: boolean; error?: string; code?: string }>;
  logout: () => Promise<void>;
  reportContent: (type: 'post' | 'reel' | 'user' | 'community', id: string, reason: string) => Promise<void>;
}

const SocialContext = createContext<SocialContextType | null>(null);

export const SocialProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [lang, setLang] = useState<Language>(() => {
    try {
      const saved = localStorage.getItem('wusool_lang');
      return saved === 'en' ? 'en' : 'ar';
    } catch {
      return 'ar';
    }
  });
  const [theme, setTheme] = useState<Theme>(() => {
    try {
      const saved = localStorage.getItem('wusool_theme');
      return saved === 'light' ? 'light' : 'dark';
    } catch {
      return 'dark';
    }
  });

  const [user, setUser] = useState<User | null>(null);
  const [firebaseAuthUser, setFirebaseAuthUser] = useState<FirebaseUser | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [fatalError, setFatalError] = useState<Error | null>(null);

  const reportAsyncFirestoreError = useCallback(
    (error: unknown, operationType: OperationType, path: string | null) => {
      if (!auth.currentUser) return;
      const errMsg = (error instanceof Error ? error.message : String(error)).toLowerCase();
      const errCode =
        typeof (error as { code?: unknown })?.code === 'string'
          ? (error as { code: string }).code.toLowerCase()
          : '';

      const isQuotaError =
        errCode.includes('resource-exhausted') || errMsg.includes('quota exceeded');
      const isPermissionError =
        errCode.includes('permission-denied') ||
        errMsg.includes('permission-denied') ||
        errMsg.includes('missing or insufficient permissions');

      const currentUid = auth.currentUser?.uid;
      const isCriticalPath =
        typeof path === 'string' &&
        Boolean(currentUid) &&
        (path === `users/${currentUid}` || path.startsWith(`users/${currentUid}/`));

      // Transient network/offline/aborted/secondary listener issues should not brick the entire UI
      if (!isQuotaError && !(isPermissionError && isCriticalPath)) {
        console.warn(`Non-fatal Firestore error (${operationType} ${path || ''}):`, error);
        return;
      }

      try {
        handleFirestoreError(error, operationType, path);
      } catch (wrappedError) {
        setFatalError(
          wrappedError instanceof Error ? wrappedError : new Error(String(wrappedError))
        );
      }
    },
    []
  );
  const [settings, setSettings] = useState<UserSettings>(() => {
    try {
      const saved = localStorage.getItem('wusool_user_settings');
      return saved ? { ...DEFAULT_USER_SETTINGS, ...JSON.parse(saved) } : DEFAULT_USER_SETTINGS;
    } catch {
      return DEFAULT_USER_SETTINGS;
    }
  });

  const [searchQuery, setSearchQuery] = useState('');
  const [isOffline, setIsOffline] = useState(!navigator.onLine);

  const [allUsers, setAllUsers] = useState<DirectoryUser[]>([]);
  const [hasMoreUsers, setHasMoreUsers] = useState(false);
  const [loadingMoreUsers, setLoadingMoreUsers] = useState(false);
  const usersCursorRef = useRef<QueryDocumentSnapshot<DocumentData> | null>(null);

  const [followingIds, setFollowingIds] = useState<string[]>([]);
  const [followerIds, setFollowerIds] = useState<string[]>([]);
  const [friendRequests, setFriendRequests] = useState<FriendRequest[]>([]);

  const [livePosts, setLivePosts] = useState<Post[]>([]);
  const [extraPosts, setExtraPosts] = useState<Post[]>([]);
  const [hasMorePosts, setHasMorePosts] = useState(false);
  const [loadingMorePosts, setLoadingMorePosts] = useState(false);
  const postsCursorRef = useRef<QueryDocumentSnapshot<DocumentData> | null>(null);
  const hasPaginatedPostsRef = useRef(false);

  const [postComments, setPostComments] = useState<Record<string, PostComment[]>>({});
  const [hasMorePostComments, setHasMorePostComments] = useState<Record<string, boolean>>({});
  const [loadingPostComments, setLoadingPostComments] = useState<Record<string, boolean>>({});
  const postCommentsCursorsRef = useRef<Record<string, QueryDocumentSnapshot<DocumentData> | null>>({});

  const [localDeviceStories, setLocalDeviceStories] = useState<Story[]>([]);
  const [cloudStoriesMeta, setCloudStoriesMeta] = useState<Story[]>([]);

  const [liveReelsMeta, setLiveReelsMeta] = useState<Reel[]>([]);
  const [extraReelsMeta, setExtraReelsMeta] = useState<Reel[]>([]);
  const [hasMoreReels, setHasMoreReels] = useState(false);
  const [loadingMoreReels, setLoadingMoreReels] = useState(false);
  const reelsCursorRef = useRef<QueryDocumentSnapshot<DocumentData> | null>(null);
  const hasPaginatedReelsRef = useRef(false);
  const [cloudReelsLoaded, setCloudReelsLoaded] = useState(false);
  const [localDeviceReels, setLocalDeviceReels] = useState<Reel[]>([]);

  const [resolvedMediaMap, setResolvedMediaMap] = useState<Record<string, string>>({});
  const resolvedMediaMapRef = useRef<Record<string, string>>({});
  const inflightMediaUrisRef = useRef<Set<string>>(new Set());
  const syncedLocalReelIdsRef = useRef<Set<string>>(new Set());
  const isMountedRef = useRef(true);
  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);
  useEffect(() => {
    resolvedMediaMapRef.current = resolvedMediaMap;
  }, [resolvedMediaMap]);

  const [reelComments, setReelComments] = useState<Record<string, ReelComment[]>>({});
  const [hasMoreReelComments, setHasMoreReelComments] = useState<Record<string, boolean>>({});
  const [loadingReelComments, setLoadingReelComments] = useState<Record<string, boolean>>({});
  const reelCommentsCursorsRef = useRef<Record<string, QueryDocumentSnapshot<DocumentData> | null>>({});

  const [liveMessages, setLiveMessages] = useState<Message[]>([]);
  const [olderMessages, setOlderMessages] = useState<Message[]>([]);
  const [hasMoreMessages, setHasMoreMessages] = useState(false);
  const [loadingMoreMessages, setLoadingMoreMessages] = useState(false);
  const messagesCursorRef = useRef<QueryDocumentSnapshot<DocumentData> | null>(null);
  const hasPaginatedMessagesRef = useRef(false);

  const [chatGroups, setChatGroups] = useState<ChatGroup[]>([]);
  const [activeChatGroupId, setActiveChatGroupId] = useState<string | null>(null);
  const [groupMessages, setGroupMessages] = useState<Record<string, GroupMessage[]>>({});
  const seenGroupMsgIdsRef = useRef<Set<string>>(new Set());

  const [liveStreams, setLiveStreams] = useState<LiveStream[]>([]);
  const [activeLiveStreamId, setActiveLiveStreamId] = useState<string | null>(null);
  const [liveComments, setLiveComments] = useState<Record<string, LiveComment[]>>({});

  const [communities, setCommunities] = useState<Community[]>([]);
  const [hasMoreCommunities, setHasMoreCommunities] = useState(false);
  const [loadingMoreCommunities, setLoadingMoreCommunities] = useState(false);
  const communitiesCursorRef = useRef<QueryDocumentSnapshot<DocumentData> | null>(null);

  const [notifications, setNotifications] = useState<NotificationItem[]>([]);

  const viewedPostsRef = useRef<Set<string>>(new Set());
  const viewedReelsRef = useRef<Set<string>>(new Set());
  const viewedProfilesRef = useRef<Set<string>>(new Set());
  const recaptchaVerifierRef = useRef<RecaptchaVerifier | null>(null);
  const smsConfirmationRef = useRef<ConfirmationResult | null>(null);

  const [isAppInBackground, setIsAppInBackground] = useState<boolean>(
    typeof document !== 'undefined' ? document.hidden : false
  );
  const [notificationPermission, setNotificationPermission] = useState<
    NotificationPermission | 'unsupported'
  >(() => getNotificationPermissionState());
  const settingsRef = useRef<UserSettings>(settings);
  useEffect(() => {
    settingsRef.current = settings;
  }, [settings]);

  const messagesHydratedRef = useRef(false);
  const seenMsgIdsRef = useRef<Set<string>>(new Set());
  const friendRequestsHydratedRef = useRef(false);
  const seenReqIdsRef = useRef<Set<string>>(new Set());
  const liveStreamsHydratedRef = useRef(false);
  const seenLiveIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    try {
      localStorage.setItem('wusool_lang', lang);
    } catch {
      // ignore
    }
  }, [lang]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    document.documentElement.style.colorScheme = theme === 'dark' ? 'dark' : 'light';
    try {
      localStorage.setItem('wusool_theme', theme);
    } catch {
      // ignore
    }
  }, [theme]);

  // Online / Offline listeners
  useEffect(() => {
    const handleOnline = () => setIsOffline(false);
    const handleOffline = () => setIsOffline(true);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Background visibility, Wake Lock, and Background Sync registration
  useEffect(() => {
    const syncVisibilityAndWakeLock = () => {
      const hidden = typeof document !== 'undefined' ? document.hidden : false;
      setIsAppInBackground(hidden);
      setNotificationPermission(getNotificationPermissionState());

      if (!hidden && user?.id && settingsRef.current.runInBackground) {
        acquireScreenWakeLock();
      }
    };

    if (user?.id && settings.runInBackground) {
      registerBackgroundSyncTags();
      if (typeof document !== 'undefined' && !document.hidden) {
        acquireScreenWakeLock();
      }
    } else {
      releaseScreenWakeLock();
    }

    document.addEventListener('visibilitychange', syncVisibilityAndWakeLock);
    window.addEventListener('focus', syncVisibilityAndWakeLock);
    return () => {
      document.removeEventListener('visibilitychange', syncVisibilityAndWakeLock);
      window.removeEventListener('focus', syncVisibilityAndWakeLock);
    };
  }, [user?.id, settings.runInBackground]);

  const requestBackgroundNotifications = useCallback(async () => {
    const perm = await requestBackgroundNotificationPermission();
    setNotificationPermission(perm);
    if (perm === 'granted') {
      await registerBackgroundSyncTags();
    }
    return perm;
  }, []);

  const sendTestBackgroundNotification = useCallback(async () => {
    let perm = getNotificationPermissionState();
    if (perm === 'default') {
      perm = await requestBackgroundNotifications();
    }
    if (perm !== 'granted') return false;
    return showBackgroundNotification({
      title: 'وصول يعمل في الخلفية',
      body: 'ستصلك المكالمات والرسائل وتنبيهات البث المباشر فورياً حتى عند تصغير التطبيق.',
      tag: 'wusool-bg-test',
    });
  }, [requestBackgroundNotifications]);

  // Load local device stories from IndexedDB
  useEffect(() => {
    clearExpiredStoriesFromDB();
    getAllStoriesFromDB()
      .then((stored) => {
        if (stored && stored.length > 0) {
          const loadedStories: Story[] = stored.map((s) => ({
            id: s.id,
            author: {
              id: s.authorId,
              name: s.authorName,
              avatar: s.authorAvatar,
            },
            mediaUrl: URL.createObjectURL(s.mediaBlob),
            mediaType: s.mediaType,
            caption: s.caption,
            seen: s.seen,
            createdAt: new Date(s.createdAt).toLocaleTimeString('ar-SA', {
              hour: '2-digit',
              minute: '2-digit',
            }),
            createdAtMs: s.createdAt,
            expiresAtMs: s.createdAt + 24 * 60 * 60 * 1000,
          }));
          setLocalDeviceStories(loadedStories);
        }
      })
      .catch((err) => console.warn('Stories storage load error:', err));
  }, []);

  // Load real user-uploaded reels from IndexedDB
  useEffect(() => {
    getAllReelsFromDB()
      .then((stored) => {
        if (stored && stored.length > 0) {
          const loaded: Reel[] = stored.map((r) => ({
            id: r.id,
            author: {
              id: r.authorId,
              name: r.authorName,
              handle: r.authorHandle,
              avatar: r.authorAvatar,
            },
            videoUrl: URL.createObjectURL(r.videoBlob),
            videoPlaceholder: DEFAULT_COVER,
            musicTitle: r.musicTitle,
            caption: r.caption,
            likes: 0,
            isLiked: false,
            likedBy: [],
            comments: 0,
            shares: 0,
            viewsCount: 0,
            tags: r.tags,
            isUserUploaded: true,
            createdAt: 'الآن',
            createdAtMs: r.createdAt,
          }));
          setLocalDeviceReels(loaded);
        }
      })
      .catch((err) => console.warn('Reels storage load error:', err));
  }, []);

  // Sync Firebase Auth State & User Profile + Private Settings
  useEffect(() => {
    let settled = false;
    const safetyTimer = window.setTimeout(() => {
      if (!settled) setAuthLoading(false);
    }, 4500);

    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      settled = true;
      window.clearTimeout(safetyTimer);
      setFirebaseAuthUser(fbUser);
      if (fbUser) {
        const userRef = doc(db, 'users', fbUser.uid);
        const privateRef = doc(db, 'users', fbUser.uid, 'private', 'settings');
        try {
          const [docSnap, privSnap] = await Promise.all([getDoc(userRef), getDoc(privateRef)]);

          const fallbackName =
            fbUser.displayName ||
            (fbUser.phoneNumber ? `مستخدم ${fbUser.phoneNumber.slice(-4)}` : fbUser.email?.split('@')[0] || 'مستخدم وصول');
          const fallbackHandle = fbUser.email
            ? `@${fbUser.email.split('@')[0]}`
            : fbUser.phoneNumber
            ? `@u_${fbUser.phoneNumber.replace(/\D/g, '').slice(-6)}`
            : `@u_${fbUser.uid.slice(0, 6)}`;

          let loadedSettings = DEFAULT_USER_SETTINGS;
          const nowIso = new Date().toISOString();
          const missingPrivate = !privSnap.exists();
          if (privSnap.exists()) {
            loadedSettings = { ...DEFAULT_USER_SETTINGS, ...(privSnap.data() as Partial<UserSettings>) };
          }
          setSettings(loadedSettings);

          if (docSnap.exists()) {
            const data = docSnap.data();
            const privData = privSnap.exists() ? privSnap.data() : {};
            const verifiedPhone = Boolean(data.phoneVerified || fbUser.phoneNumber);
            const resolvedPhone = privData.phoneNumber || fbUser.phoneNumber || '';

            const normalizedPublic = {
              id: fbUser.uid,
              name: data.name || fallbackName,
              handle: data.handle || fallbackHandle,
              avatar: data.avatar || fbUser.photoURL || DEFAULT_AVATAR,
              coverImage: data.coverImage || DEFAULT_COVER,
              bio: data.bio || '',
              followersCount: typeof data.followersCount === 'number' ? data.followersCount : 0,
              followingCount: typeof data.followingCount === 'number' ? data.followingCount : 0,
              friendsCount: typeof data.friendsCount === 'number' ? data.friendsCount : 0,
              viewsCount: typeof data.viewsCount === 'number' ? data.viewsCount : 0,
              isVerified: Boolean(data.isVerified ?? true),
              phoneVerified: verifiedPhone,
              interests: Array.isArray(data.interests) ? data.interests : [],
              createdAt: data.createdAt || nowIso,
              updatedAt: data.updatedAt || nowIso,
            };

            const allowedKeys = new Set([
              'id', 'name', 'handle', 'avatar', 'coverImage', 'bio',
              'followersCount', 'followingCount', 'friendsCount', 'viewsCount',
              'isVerified', 'phoneVerified', 'interests', 'createdAt', 'updatedAt',
            ]);
            const hasLegacyOrMissing =
              !data.id ||
              !data.handle ||
              !data.avatar ||
              Object.keys(data).some((k) => !allowedKeys.has(k));

            if (missingPrivate || hasLegacyOrMissing) {
              const bootBatch = writeBatch(db);
              if (missingPrivate) {
                bootBatch.set(privateRef, {
                  ...DEFAULT_USER_SETTINGS,
                  email: fbUser.email || '',
                  phoneNumber: fbUser.phoneNumber || '',
                  updatedAt: nowIso,
                });
              }
              if (hasLegacyOrMissing) {
                bootBatch.set(userRef, { ...normalizedPublic, updatedAt: nowIso });
              }
              await bootBatch.commit().catch(() => {});
            }

            setUser({
              ...normalizedPublic,
              phoneNumber: resolvedPhone,
              email: privData.email || fbUser.email || '',
            });
          } else {
            const publicProfile = {
              id: fbUser.uid,
              name: fallbackName,
              handle: fallbackHandle,
              avatar: fbUser.photoURL || DEFAULT_AVATAR,
              coverImage: DEFAULT_COVER,
              bio: '',
              followersCount: 0,
              followingCount: 0,
              friendsCount: 0,
              viewsCount: 0,
              isVerified: true,
              phoneVerified: Boolean(fbUser.phoneNumber),
              interests: [],
              createdAt: nowIso,
              updatedAt: nowIso,
            };
            const createBatch = writeBatch(db);
            createBatch.set(userRef, publicProfile);
            if (missingPrivate) {
              createBatch.set(privateRef, {
                ...DEFAULT_USER_SETTINGS,
                email: fbUser.email || '',
                phoneNumber: fbUser.phoneNumber || '',
                updatedAt: nowIso,
              });
            }
            await createBatch.commit();
            setUser({
              ...publicProfile,
              phoneNumber: fbUser.phoneNumber || '',
              email: fbUser.email || '',
            });
          }
        } catch (err) {
          const fallbackName =
            fbUser.displayName ||
            (fbUser.phoneNumber
              ? `مستخدم ${fbUser.phoneNumber.slice(-4)}`
              : fbUser.email?.split('@')[0] || 'مستخدم وصول');
          const fallbackHandle = fbUser.email
            ? `@${fbUser.email.split('@')[0]}`
            : fbUser.phoneNumber
            ? `@u_${fbUser.phoneNumber.replace(/\D/g, '').slice(-6)}`
            : `@u_${fbUser.uid.slice(0, 6)}`;
          const nowIso = new Date().toISOString();

          console.warn('Profile sync failed, using resilient fallback profile:', err);
          setUser({
            id: fbUser.uid,
            name: fallbackName,
            handle: fallbackHandle,
            avatar: fbUser.photoURL || DEFAULT_AVATAR,
            coverImage: DEFAULT_COVER,
            bio: '',
            followersCount: 0,
            followingCount: 0,
            friendsCount: 0,
            viewsCount: 0,
            isVerified: true,
            phoneVerified: Boolean(fbUser.phoneNumber),
            interests: [],
            phoneNumber: fbUser.phoneNumber || '',
            email: fbUser.email || '',
            createdAt: nowIso,
          });
          setAuthLoading(false);
          reportAsyncFirestoreError(err, OperationType.GET, `users/${fbUser.uid}`);
        }
      } else {
        setUser(null);
      }
      setAuthLoading(false);
    });

    return () => {
      window.clearTimeout(safetyTimer);
      unsubscribe();
    };
  }, []);

  // Firestore Listeners & Paginated Queries (strictly gated on authReady & signed-in user)
  const uid = firebaseAuthUser?.uid;

  const USERS_PAGE_SIZE = 25;
  const POSTS_PAGE_SIZE = 15;
  const REELS_PAGE_SIZE = 10;
  const MESSAGES_PAGE_SIZE = 50;
  const COMMUNITIES_PAGE_SIZE = 20;
  const COMMENTS_PAGE_SIZE = 25;

  const mapUserDoc = useCallback((d: QueryDocumentSnapshot<DocumentData>): DirectoryUser => {
    const data = d.data();
    return {
      id: d.id,
      name: data.name || 'مستخدم وصول',
      handle: data.handle || `@u_${d.id.slice(0, 6)}`,
      avatar: data.avatar || DEFAULT_AVATAR,
      coverImage: data.coverImage || DEFAULT_COVER,
      bio: data.bio || '',
      followersCount: typeof data.followersCount === 'number' ? data.followersCount : 0,
      followingCount: typeof data.followingCount === 'number' ? data.followingCount : 0,
      friendsCount: typeof data.friendsCount === 'number' ? data.friendsCount : 0,
      viewsCount: typeof data.viewsCount === 'number' ? data.viewsCount : 0,
      isVerified: Boolean(data.isVerified),
      phoneVerified: Boolean(data.phoneVerified),
      interests: Array.isArray(data.interests) ? data.interests : [],
    };
  }, []);

  const mapPostDoc = useCallback(
    (d: QueryDocumentSnapshot<DocumentData>, currentUid: string): Post => {
      const data = d.data();
      const likedBy: string[] = Array.isArray(data.likedBy) ? data.likedBy : [];
      const createdAtMs =
        typeof data.createdAtMs === 'number'
          ? data.createdAtMs
          : Date.parse(data.createdAt || '') || 0;
      return {
        id: d.id,
        author: {
          id: data.authorId || '',
          name: data.authorName || 'مستخدم وصول',
          handle: data.authorHandle || '@user',
          avatar: data.authorAvatar || DEFAULT_AVATAR,
          isVerified: true,
        },
        content: data.content || '',
        image: data.image || '',
        videoUrl: data.videoUrl || '',
        likes: typeof data.likesCount === 'number' ? data.likesCount : likedBy.length,
        isLiked: likedBy.includes(currentUid),
        likedBy,
        commentsCount: typeof data.commentsCount === 'number' ? data.commentsCount : 0,
        sharesCount: typeof data.sharesCount === 'number' ? data.sharesCount : 0,
        viewsCount: typeof data.viewsCount === 'number' ? data.viewsCount : 0,
        tags: Array.isArray(data.tags) ? data.tags : [],
        createdAt: data.createdAt
          ? new Date(data.createdAt).toLocaleTimeString('ar-SA', { hour: '2-digit', minute: '2-digit' })
          : 'الآن',
        createdAtMs,
      };
    },
    []
  );

  const mapReelDoc = useCallback(
    (d: QueryDocumentSnapshot<DocumentData>, currentUid: string): Reel => {
      const data = d.data();
      const likedBy: string[] = Array.isArray(data.likedBy) ? data.likedBy : [];
      const rawVideoUrl = typeof data.videoUrl === 'string' ? data.videoUrl : '';
      return {
        id: d.id,
        author: {
          id: data.authorId || '',
          name: data.authorName || 'مستخدم وصول',
          handle: data.authorHandle || '@user',
          avatar: data.authorAvatar || DEFAULT_AVATAR,
        },
        videoUrl: rawVideoUrl,
        mediaRef: isChunkedMediaUri(rawVideoUrl) ? rawVideoUrl : undefined,
        videoPlaceholder: DEFAULT_COVER,
        musicTitle: data.musicTitle || 'الصوت الأصلي',
        caption: data.caption || '',
        likes: typeof data.likesCount === 'number' ? data.likesCount : likedBy.length,
        isLiked: likedBy.includes(currentUid),
        likedBy,
        comments: typeof data.commentsCount === 'number' ? data.commentsCount : 0,
        shares: typeof data.sharesCount === 'number' ? data.sharesCount : 0,
        viewsCount: typeof data.viewsCount === 'number' ? data.viewsCount : 0,
        tags: Array.isArray(data.tags) ? data.tags : [],
        isUserUploaded: data.authorId === currentUid,
        createdAt: data.createdAt
          ? new Date(data.createdAt).toLocaleTimeString('ar-SA', { hour: '2-digit', minute: '2-digit' })
          : 'الآن',
        createdAtMs: typeof data.createdAtMs === 'number' ? data.createdAtMs : 0,
      };
    },
    []
  );

  const mapMessageDoc = useCallback((d: QueryDocumentSnapshot<DocumentData>): Message => {
    const data = d.data();
    const createdMs =
      typeof data.createdAtMs === 'number'
        ? data.createdAtMs
        : Date.parse(data.createdAt || '') || 0;
    return {
      id: d.id,
      senderId: data.senderId || '',
      senderName: data.senderName || 'مستخدم',
      recipientId: data.recipientId || '',
      chatId: data.chatId || '',
      participants: Array.isArray(data.participants) ? data.participants : [],
      text: typeof data.text === 'string' ? data.text : '',
      audioData: typeof data.audioData === 'string' ? data.audioData : '',
      audioDuration: typeof data.audioDuration === 'number' ? data.audioDuration : 0,
      isEncrypted: true,
      timestamp: data.createdAt
        ? new Date(data.createdAt).toLocaleTimeString('ar-SA', { hour: '2-digit', minute: '2-digit' })
        : 'الآن',
      createdAtMs: createdMs,
      status: 'read' as const,
    };
  }, []);

  const mapCommunityDoc = useCallback(
    (d: QueryDocumentSnapshot<DocumentData>, currentUid: string): Community => {
      const data = d.data();
      const membersList: string[] = Array.isArray(data.members) ? data.members : [];
      return {
        id: d.id,
        name: data.name || 'مجتمع',
        description: data.description || '',
        membersCount: typeof data.membersCount === 'number' ? data.membersCount : membersList.length,
        isPrivate: Boolean(data.isPrivate),
        category: data.category || 'عام',
        coverImage: data.coverImage || DEFAULT_COVER,
        isJoined: membersList.includes(currentUid),
        members: membersList,
        rules: Array.isArray(data.rules) ? data.rules : ['الاحترام المتبادل'],
        createdBy: data.createdBy,
      };
    },
    []
  );

  // 1. Directory Users (One-time paginated getDocs with cursor instead of continuous full-collection snapshot)
  const refreshUsersDirectory = useCallback(async () => {
    if (authLoading || !uid) return;
    try {
      const q = query(
        collection(db, 'users'),
        orderBy('followersCount', 'desc'),
        orderBy(documentId(), 'desc'),
        limit(USERS_PAGE_SIZE)
      );
      const snap = await getDocs(q);
      setAllUsers(snap.docs.map(mapUserDoc));
      usersCursorRef.current = snap.docs[snap.docs.length - 1] || null;
      setHasMoreUsers(snap.docs.length === USERS_PAGE_SIZE);
    } catch (err) {
      reportAsyncFirestoreError(err, OperationType.LIST, 'users');
    }
  }, [authLoading, uid, mapUserDoc, reportAsyncFirestoreError]);

  const loadMoreUsers = useCallback(async () => {
    if (authLoading || !uid || loadingMoreUsers || !hasMoreUsers || !usersCursorRef.current) return;
    setLoadingMoreUsers(true);
    try {
      const q = query(
        collection(db, 'users'),
        orderBy('followersCount', 'desc'),
        orderBy(documentId(), 'desc'),
        startAfter(usersCursorRef.current),
        limit(USERS_PAGE_SIZE)
      );
      const snap = await getDocs(q);
      const next = snap.docs.map(mapUserDoc);
      setAllUsers((prev) => {
        const seen = new Set(prev.map((u) => u.id));
        return [...prev, ...next.filter((u) => !seen.has(u.id))];
      });
      if (snap.docs.length > 0) {
        usersCursorRef.current = snap.docs[snap.docs.length - 1];
      }
      setHasMoreUsers(snap.docs.length === USERS_PAGE_SIZE);
    } catch (err) {
      reportAsyncFirestoreError(err, OperationType.LIST, 'users');
    } finally {
      setLoadingMoreUsers(false);
    }
  }, [authLoading, uid, loadingMoreUsers, hasMoreUsers, mapUserDoc, reportAsyncFirestoreError]);

  useEffect(() => {
    if (authLoading || !uid) {
      setAllUsers([]);
      usersCursorRef.current = null;
      setHasMoreUsers(false);
      return;
    }
    refreshUsersDirectory();
  }, [authLoading, uid, refreshUsersDirectory]);

  // 2. Scoped Follows Listeners (Only current user's following & followers, never global follows scan)
  useEffect(() => {
    if (authLoading || !uid) {
      setFollowingIds([]);
      setFollowerIds([]);
      return;
    }
    const followingQ = query(
      collection(db, 'follows'),
      where('followerId', '==', uid),
      limit(100)
    );
    const followersQ = query(
      collection(db, 'follows'),
      where('followingId', '==', uid),
      limit(100)
    );

    const unsubFollowing = onSnapshot(
      followingQ,
      (snap) => {
        setFollowingIds(
          snap.docs.map((d) => d.data().followingId).filter((id): id is string => Boolean(id))
        );
      },
      (err) => reportAsyncFirestoreError(err, OperationType.LIST, 'follows')
    );

    const unsubFollowers = onSnapshot(
      followersQ,
      (snap) => {
        setFollowerIds(
          snap.docs.map((d) => d.data().followerId).filter((id): id is string => Boolean(id))
        );
      },
      (err) => reportAsyncFirestoreError(err, OperationType.LIST, 'follows')
    );

    return () => {
      unsubFollowing();
      unsubFollowers();
    };
  }, [authLoading, uid, reportAsyncFirestoreError]);

  // 3. Friend Requests & Friendships (Participant-scoped)
  useEffect(() => {
    if (authLoading || !uid) {
      friendRequestsHydratedRef.current = false;
      seenReqIdsRef.current.clear();
      return;
    }
    const q = query(
      collection(db, 'friendRequests'),
      where('participants', 'array-contains', uid),
      limit(60)
    );
    return onSnapshot(
      q,
      (snap) => {
        const reqs: FriendRequest[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            fromId: data.fromId || '',
            fromName: data.fromName || '',
            fromHandle: data.fromHandle || '',
            fromAvatar: data.fromAvatar || DEFAULT_AVATAR,
            toId: data.toId || '',
            toName: data.toName || '',
            toHandle: data.toHandle || '',
            toAvatar: data.toAvatar || DEFAULT_AVATAR,
            status: data.status || 'pending',
            participants: Array.isArray(data.participants) ? data.participants : [],
            createdAt: data.createdAt || '',
            updatedAt: data.updatedAt || '',
          };
        });

        if (!friendRequestsHydratedRef.current) {
          reqs.forEach((r) => seenReqIdsRef.current.add(r.id));
          friendRequestsHydratedRef.current = true;
        } else {
          reqs.forEach((r) => {
            if (!seenReqIdsRef.current.has(r.id)) {
              seenReqIdsRef.current.add(r.id);
              if (r.status === 'pending' && r.toId === uid && settingsRef.current.notifyFriends) {
                setNotifications((prev) => [
                  {
                    id: `fr_${r.id}`,
                    type: 'follow',
                    title: 'طلب صداقة جديد',
                    content: `أرسل لك ${r.fromName || 'مستخدم'} طلب صداقة.`,
                    timestamp: 'الآن',
                    read: false,
                    avatar: r.fromAvatar,
                  },
                  ...prev,
                ]);
                if (
                  typeof document !== 'undefined' &&
                  document.hidden &&
                  settingsRef.current.runInBackground &&
                  settingsRef.current.backgroundAlerts
                ) {
                  showBackgroundNotification({
                    title: 'طلب صداقة جديد في وصول',
                    body: `أرسل لك ${r.fromName || 'مستخدم'} طلب صداقة.`,
                    tag: `wusool-friend-${r.id}`,
                    data: { type: 'friend', requestId: r.id },
                  });
                }
              }
            }
          });
        }

        setFriendRequests(reqs);
      },
      (err) => reportAsyncFirestoreError(err, OperationType.LIST, 'friendRequests')
    );
  }, [authLoading, uid, reportAsyncFirestoreError]);

  // 4. Posts Listener (Initial page of 15 + deterministic cursor pagination)
  useEffect(() => {
    if (authLoading || !uid) {
      setLivePosts([]);
      setExtraPosts([]);
      postsCursorRef.current = null;
      hasPaginatedPostsRef.current = false;
      setHasMorePosts(false);
      return;
    }
    const q = query(
      collection(db, 'posts'),
      orderBy('createdAtMs', 'desc'),
      orderBy(documentId(), 'desc'),
      limit(POSTS_PAGE_SIZE)
    );
    return onSnapshot(
      q,
      (snapshot) => {
        setLivePosts(snapshot.docs.map((d) => mapPostDoc(d, uid)));
        if (!hasPaginatedPostsRef.current) {
          postsCursorRef.current = snapshot.docs[snapshot.docs.length - 1] || null;
          setHasMorePosts(snapshot.docs.length === POSTS_PAGE_SIZE);
        }
      },
      (error) => reportAsyncFirestoreError(error, OperationType.LIST, 'posts')
    );
  }, [authLoading, uid, mapPostDoc, reportAsyncFirestoreError]);

  const loadMorePosts = useCallback(async () => {
    if (authLoading || !uid || loadingMorePosts || !hasMorePosts || !postsCursorRef.current) return;
    setLoadingMorePosts(true);
    hasPaginatedPostsRef.current = true;
    try {
      const q = query(
        collection(db, 'posts'),
        orderBy('createdAtMs', 'desc'),
        orderBy(documentId(), 'desc'),
        startAfter(postsCursorRef.current),
        limit(POSTS_PAGE_SIZE)
      );
      const snap = await getDocs(q);
      const next = snap.docs.map((d) => mapPostDoc(d, uid));
      setExtraPosts((prev) => {
        const seen = new Set(prev.map((p) => p.id));
        return [...prev, ...next.filter((p) => !seen.has(p.id))];
      });
      if (snap.docs.length > 0) {
        postsCursorRef.current = snap.docs[snap.docs.length - 1];
      }
      setHasMorePosts(snap.docs.length === POSTS_PAGE_SIZE);
    } catch (err) {
      reportAsyncFirestoreError(err, OperationType.LIST, 'posts');
    } finally {
      setLoadingMorePosts(false);
    }
  }, [authLoading, uid, loadingMorePosts, hasMorePosts, mapPostDoc, reportAsyncFirestoreError]);

  const posts = useMemo(() => {
    const merged = new Map<string, Post>();
    livePosts.forEach((p) => merged.set(p.id, p));
    extraPosts.forEach((p) => {
      if (!merged.has(p.id)) merged.set(p.id, p);
    });
    return Array.from(merged.values()).sort((a, b) => b.createdAtMs - a.createdAtMs);
  }, [livePosts, extraPosts]);

  // 5. On-Demand Paginated Post Comments (only read when user opens a post's comments)
  const mapPostCommentDoc = useCallback((d: QueryDocumentSnapshot<DocumentData>): PostComment => {
    const data = d.data();
    return {
      id: d.id,
      postId: data.postId || '',
      authorId: data.authorId || '',
      authorName: data.authorName || 'مستخدم وصول',
      authorAvatar: data.authorAvatar || DEFAULT_AVATAR,
      text: data.text || '',
      createdAt: data.createdAt
        ? new Date(data.createdAt).toLocaleTimeString('ar-SA', { hour: '2-digit', minute: '2-digit' })
        : 'الآن',
      createdAtMs: typeof data.createdAtMs === 'number' ? data.createdAtMs : 0,
    };
  }, []);

  const loadPostComments = useCallback(
    async (postId: string) => {
      if (authLoading || !uid || !postId || loadingPostComments[postId]) return;
      setLoadingPostComments((prev) => ({ ...prev, [postId]: true }));
      try {
        const q = query(
          collection(db, 'postComments'),
          where('postId', '==', postId),
          orderBy('createdAtMs', 'asc'),
          orderBy(documentId(), 'asc'),
          limit(COMMENTS_PAGE_SIZE)
        );
        const snap = await getDocs(q);
        const items = snap.docs.map(mapPostCommentDoc);
        setPostComments((prev) => ({ ...prev, [postId]: items }));
        postCommentsCursorsRef.current[postId] = snap.docs[snap.docs.length - 1] || null;
        setHasMorePostComments((prev) => ({
          ...prev,
          [postId]: snap.docs.length === COMMENTS_PAGE_SIZE,
        }));
      } catch (err) {
        reportAsyncFirestoreError(err, OperationType.LIST, 'postComments');
      } finally {
        setLoadingPostComments((prev) => ({ ...prev, [postId]: false }));
      }
    },
    [authLoading, uid, loadingPostComments, mapPostCommentDoc, reportAsyncFirestoreError]
  );

  const loadMorePostComments = useCallback(
    async (postId: string) => {
      const cursor = postCommentsCursorsRef.current[postId];
      if (
        authLoading ||
        !uid ||
        !postId ||
        loadingPostComments[postId] ||
        !hasMorePostComments[postId] ||
        !cursor
      ) {
        return;
      }
      setLoadingPostComments((prev) => ({ ...prev, [postId]: true }));
      try {
        const q = query(
          collection(db, 'postComments'),
          where('postId', '==', postId),
          orderBy('createdAtMs', 'asc'),
          orderBy(documentId(), 'asc'),
          startAfter(cursor),
          limit(COMMENTS_PAGE_SIZE)
        );
        const snap = await getDocs(q);
        const next = snap.docs.map(mapPostCommentDoc);
        setPostComments((prev) => {
          const current = prev[postId] || [];
          const seen = new Set(current.map((c) => c.id));
          return {
            ...prev,
            [postId]: [...current, ...next.filter((c) => !seen.has(c.id))],
          };
        });
        if (snap.docs.length > 0) {
          postCommentsCursorsRef.current[postId] = snap.docs[snap.docs.length - 1];
        }
        setHasMorePostComments((prev) => ({
          ...prev,
          [postId]: snap.docs.length === COMMENTS_PAGE_SIZE,
        }));
      } catch (err) {
        reportAsyncFirestoreError(err, OperationType.LIST, 'postComments');
      } finally {
        setLoadingPostComments((prev) => ({ ...prev, [postId]: false }));
      }
    },
    [authLoading, uid, loadingPostComments, hasMorePostComments, mapPostCommentDoc, reportAsyncFirestoreError]
  );

  // 6. Cloud Reels Metadata Listener (Initial page of 10 + deterministic cursor pagination)
  useEffect(() => {
    if (authLoading || !uid) {
      setLiveReelsMeta([]);
      setExtraReelsMeta([]);
      reelsCursorRef.current = null;
      hasPaginatedReelsRef.current = false;
      setHasMoreReels(false);
      setCloudReelsLoaded(false);
      return;
    }
    const q = query(
      collection(db, 'reels'),
      orderBy('createdAtMs', 'desc'),
      orderBy(documentId(), 'desc'),
      limit(REELS_PAGE_SIZE)
    );
    return onSnapshot(
      q,
      (snap) => {
        setLiveReelsMeta(snap.docs.map((d) => mapReelDoc(d, uid)));
        if (!hasPaginatedReelsRef.current) {
          reelsCursorRef.current = snap.docs[snap.docs.length - 1] || null;
          setHasMoreReels(snap.docs.length === REELS_PAGE_SIZE);
        }
        setCloudReelsLoaded(true);
      },
      (err) => reportAsyncFirestoreError(err, OperationType.LIST, 'reels')
    );
  }, [authLoading, uid, mapReelDoc, reportAsyncFirestoreError]);

  const loadMoreReels = useCallback(async () => {
    if (authLoading || !uid || loadingMoreReels || !hasMoreReels || !reelsCursorRef.current) return;
    setLoadingMoreReels(true);
    hasPaginatedReelsRef.current = true;
    try {
      const q = query(
        collection(db, 'reels'),
        orderBy('createdAtMs', 'desc'),
        orderBy(documentId(), 'desc'),
        startAfter(reelsCursorRef.current),
        limit(REELS_PAGE_SIZE)
      );
      const snap = await getDocs(q);
      const next = snap.docs.map((d) => mapReelDoc(d, uid));
      setExtraReelsMeta((prev) => {
        const seen = new Set(prev.map((r) => r.id));
        return [...prev, ...next.filter((r) => !seen.has(r.id))];
      });
      if (snap.docs.length > 0) {
        reelsCursorRef.current = snap.docs[snap.docs.length - 1];
      }
      setHasMoreReels(snap.docs.length === REELS_PAGE_SIZE);
    } catch (err) {
      reportAsyncFirestoreError(err, OperationType.LIST, 'reels');
    } finally {
      setLoadingMoreReels(false);
    }
  }, [authLoading, uid, loadingMoreReels, hasMoreReels, mapReelDoc, reportAsyncFirestoreError]);

  const cloudReelsMeta = useMemo(() => {
    const merged = new Map<string, Reel>();
    liveReelsMeta.forEach((r) => merged.set(r.id, r));
    extraReelsMeta.forEach((r) => {
      if (!merged.has(r.id)) merged.set(r.id, r);
    });
    return Array.from(merged.values()).sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
  }, [liveReelsMeta, extraReelsMeta]);

  // 6b. Cloud Stories Listener (Filtered strictly to non-expired 24h stories)
  const storyCutoffMsRef = useRef<number>(Date.now());
  useEffect(() => {
    if (authLoading || !uid) return;
    storyCutoffMsRef.current = Date.now();
    const q = query(
      collection(db, 'stories'),
      where('expiresAtMs', '>', storyCutoffMsRef.current),
      orderBy('expiresAtMs', 'desc'),
      orderBy(documentId(), 'desc'),
      limit(25)
    );
    return onSnapshot(
      q,
      (snap) => {
        const now = Date.now();
        const list: Story[] = snap.docs
          .map((d) => {
            const data = d.data();
            const viewedBy: string[] = Array.isArray(data.viewedBy) ? data.viewedBy : [];
            const rawMediaUrl = typeof data.mediaUrl === 'string' ? data.mediaUrl : '';
            const createdAtMs = typeof data.createdAtMs === 'number' ? data.createdAtMs : now;
            const expiresAtMs =
              typeof data.expiresAtMs === 'number'
                ? data.expiresAtMs
                : createdAtMs + 24 * 60 * 60 * 1000;
            return {
              id: d.id,
              author: {
                id: data.authorId || '',
                name: data.authorName || 'مستخدم وصول',
                avatar: data.authorAvatar || DEFAULT_AVATAR,
              },
              mediaUrl: rawMediaUrl,
              mediaRef: isChunkedMediaUri(rawMediaUrl) ? rawMediaUrl : undefined,
              mediaType: (data.mediaType === 'video' ? 'video' : 'image') as 'image' | 'video',
              caption: typeof data.caption === 'string' && data.caption ? data.caption : undefined,
              seen: viewedBy.includes(uid),
              createdAt: data.createdAt
                ? new Date(data.createdAt).toLocaleTimeString('ar-SA', {
                    hour: '2-digit',
                    minute: '2-digit',
                  })
                : 'الآن',
              createdAtMs,
              expiresAtMs,
            };
          })
          .filter((s) => (s.expiresAtMs || 0) > now && Boolean(s.mediaUrl) && !s.mediaUrl.startsWith('blob:'))
          .sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
        setCloudStoriesMeta(list);
      },
      (err) => reportAsyncFirestoreError(err, OperationType.LIST, 'stories')
    );
  }, [authLoading, uid, reportAsyncFirestoreError]);

  // 6c. Auto-backfill any local device reels from IndexedDB that failed or pre-dated cloud sync
  useEffect(() => {
    if (authLoading || !uid || !user || !cloudReelsLoaded) return;

    const cloudValidMap = new Map(
      cloudReelsMeta.map((r) => [
        r.id,
        Boolean(r.mediaRef || (r.videoUrl && !r.videoUrl.startsWith('blob:'))),
      ])
    );

    const needsSync = localDeviceReels.filter(
      (lr) =>
        lr.author.id === uid &&
        !syncedLocalReelIdsRef.current.has(lr.id) &&
        !cloudValidMap.get(lr.id)
    );

    if (needsSync.length === 0) return;

    needsSync.forEach((lr) => syncedLocalReelIdsRef.current.add(lr.id));

    (async () => {
      try {
        const storedList = await getAllReelsFromDB();
        const storedById = new Map(storedList.map((s) => [s.id, s]));

        for (const lr of needsSync) {
          const stored = storedById.get(lr.id);
          if (!stored?.videoBlob || stored.videoBlob.size > MAX_SHARED_VIDEO_BYTES) continue;

          try {
            const cloudVideoUrl = await uploadSharedVideoToCloud(stored.videoBlob, uid);
            const safeAvatar =
              user.avatar && user.avatar.length <= 250_000 ? user.avatar : DEFAULT_AVATAR;
            const createdMs = stored.createdAt || lr.createdAtMs || Date.now();
            await setDoc(doc(db, 'reels', lr.id), {
              authorId: uid,
              authorName: (user.name || 'مستخدم وصول').trim().slice(0, 120),
              authorHandle: (user.handle || '@user').trim().slice(0, 60),
              authorAvatar: safeAvatar,
              videoUrl: cloudVideoUrl,
              musicTitle: (stored.musicTitle || `الصوت الأصلي - ${user.name}`).slice(0, 160),
              caption: (stored.caption || 'فيديو جديد').slice(0, 1000),
              likesCount: 0,
              likedBy: [],
              commentsCount: 0,
              sharesCount: 0,
              viewsCount: 1,
              tags: (stored.tags && stored.tags.length > 0 ? stored.tags : ['ريلز']).slice(0, 10),
              createdAt: new Date(createdMs).toISOString(),
              createdAtMs: createdMs,
            });
          } catch (syncErr) {
            console.warn('Background reel sync failed for', lr.id, syncErr);
          }
        }
      } catch {
        // ignore IndexedDB backfill errors
      }
    })();
  }, [authLoading, uid, user, cloudReelsLoaded, cloudReelsMeta, localDeviceReels]);

  // On-demand lazy resolution of chunked cloud media references (wusool-media://...)
  const ensureMediaResolved = useCallback(
    (mediaRef?: string) => {
      if (authLoading || !uid || !mediaRef || !isChunkedMediaUri(mediaRef)) return;
      if (resolvedMediaMapRef.current[mediaRef] || inflightMediaUrisRef.current.has(mediaRef)) return;

      inflightMediaUrisRef.current.add(mediaRef);
      resolveSharedMediaUrl(mediaRef)
        .then((blobUrl) => {
          if (isMountedRef.current && blobUrl) {
            setResolvedMediaMap((prev) => (prev[mediaRef] ? prev : { ...prev, [mediaRef]: blobUrl }));
          }
        })
        .finally(() => {
          inflightMediaUrisRef.current.delete(mediaRef);
        });
    },
    [authLoading, uid]
  );

  // 7. On-Demand Paginated Reel Comments (only read when user opens comments on a reel)
  const mapReelCommentDoc = useCallback(
    (d: QueryDocumentSnapshot<DocumentData>, currentUid: string): ReelComment => {
      const data = d.data();
      const likedBy: string[] = Array.isArray(data.likedBy) ? data.likedBy : [];
      return {
        id: d.id,
        reelId: data.reelId || '',
        authorId: data.authorId || '',
        authorName: data.authorName || 'مستخدم وصول',
        authorHandle: data.authorHandle || '@user',
        authorAvatar: data.authorAvatar || DEFAULT_AVATAR,
        text: data.text || '',
        likes: typeof data.likesCount === 'number' ? data.likesCount : likedBy.length,
        isLiked: likedBy.includes(currentUid),
        likedBy,
        createdAt: data.createdAt
          ? new Date(data.createdAt).toLocaleTimeString('ar-SA', { hour: '2-digit', minute: '2-digit' })
          : 'الآن',
        createdAtMs: typeof data.createdAtMs === 'number' ? data.createdAtMs : 0,
      };
    },
    []
  );

  const loadReelComments = useCallback(
    async (reelId: string) => {
      if (authLoading || !uid || !reelId || loadingReelComments[reelId]) return;
      setLoadingReelComments((prev) => ({ ...prev, [reelId]: true }));
      try {
        const q = query(
          collection(db, 'reelComments'),
          where('reelId', '==', reelId),
          orderBy('createdAtMs', 'desc'),
          orderBy(documentId(), 'desc'),
          limit(COMMENTS_PAGE_SIZE)
        );
        const snap = await getDocs(q);
        const items = snap.docs.map((d) => mapReelCommentDoc(d, uid));
        setReelComments((prev) => ({ ...prev, [reelId]: items }));
        reelCommentsCursorsRef.current[reelId] = snap.docs[snap.docs.length - 1] || null;
        setHasMoreReelComments((prev) => ({
          ...prev,
          [reelId]: snap.docs.length === COMMENTS_PAGE_SIZE,
        }));
      } catch (err) {
        reportAsyncFirestoreError(err, OperationType.LIST, 'reelComments');
      } finally {
        setLoadingReelComments((prev) => ({ ...prev, [reelId]: false }));
      }
    },
    [authLoading, uid, loadingReelComments, mapReelCommentDoc, reportAsyncFirestoreError]
  );

  const loadMoreReelComments = useCallback(
    async (reelId: string) => {
      const cursor = reelCommentsCursorsRef.current[reelId];
      if (
        authLoading ||
        !uid ||
        !reelId ||
        loadingReelComments[reelId] ||
        !hasMoreReelComments[reelId] ||
        !cursor
      ) {
        return;
      }
      setLoadingReelComments((prev) => ({ ...prev, [reelId]: true }));
      try {
        const q = query(
          collection(db, 'reelComments'),
          where('reelId', '==', reelId),
          orderBy('createdAtMs', 'desc'),
          orderBy(documentId(), 'desc'),
          startAfter(cursor),
          limit(COMMENTS_PAGE_SIZE)
        );
        const snap = await getDocs(q);
        const next = snap.docs.map((d) => mapReelCommentDoc(d, uid));
        setReelComments((prev) => {
          const current = prev[reelId] || [];
          const seen = new Set(current.map((c) => c.id));
          return {
            ...prev,
            [reelId]: [...current, ...next.filter((c) => !seen.has(c.id))],
          };
        });
        if (snap.docs.length > 0) {
          reelCommentsCursorsRef.current[reelId] = snap.docs[snap.docs.length - 1];
        }
        setHasMoreReelComments((prev) => ({
          ...prev,
          [reelId]: snap.docs.length === COMMENTS_PAGE_SIZE,
        }));
      } catch (err) {
        reportAsyncFirestoreError(err, OperationType.LIST, 'reelComments');
      } finally {
        setLoadingReelComments((prev) => ({ ...prev, [reelId]: false }));
      }
    },
    [authLoading, uid, loadingReelComments, hasMoreReelComments, mapReelCommentDoc, reportAsyncFirestoreError]
  );

  // 8. Messages Listener (Participant-scoped, newest-first bounded + automatic fallback if composite index is missing)
  useEffect(() => {
    if (authLoading || !uid) {
      messagesHydratedRef.current = false;
      seenMsgIdsRef.current.clear();
      setLiveMessages([]);
      setOlderMessages([]);
      messagesCursorRef.current = null;
      hasPaginatedMessagesRef.current = false;
      setHasMoreMessages(false);
      return;
    }

    let isDisposed = false;
    let unsubscribeFallback: (() => void) | null = null;

    const handleSnapshot = (
      snapshot: { docs: QueryDocumentSnapshot<DocumentData>[] },
      fromFallback: boolean
    ) => {
      if (isDisposed) return;
      const loaded = snapshot.docs
        .map(mapMessageDoc)
        .sort((a, b) => b.createdAtMs - a.createdAtMs);

      if (!messagesHydratedRef.current) {
        loaded.forEach((m) => seenMsgIdsRef.current.add(m.id));
        messagesHydratedRef.current = true;
      } else {
        loaded.forEach((m) => {
          if (!seenMsgIdsRef.current.has(m.id)) {
            seenMsgIdsRef.current.add(m.id);
            if (m.senderId && m.senderId !== uid) {
              const bodyText = m.audioData
                ? 'أرسل لك رسالة صوتية مشفرة'
                : m.text || 'رسالة جديدة مشفرة';
              setNotifications((prev) => [
                {
                  id: `msg_${m.id}`,
                  type: 'comment',
                  title: `رسالة من ${m.senderName || 'مستخدم'}`,
                  content: bodyText.slice(0, 120),
                  timestamp: 'الآن',
                  read: false,
                },
                ...prev,
              ]);
              if (
                typeof document !== 'undefined' &&
                document.hidden &&
                settingsRef.current.runInBackground &&
                settingsRef.current.backgroundAlerts
              ) {
                showBackgroundNotification({
                  title: `رسالة جديدة من ${m.senderName || 'مستخدم'}`,
                  body: bodyText.slice(0, 120),
                  tag: `wusool-msg-${m.senderId}`,
                  data: { type: 'chat', senderId: m.senderId },
                });
              }
            }
          }
        });
      }

      setLiveMessages((prev) => {
        const merged = new Map<string, Message>();
        loaded.forEach((m) => merged.set(m.id, m));
        prev.forEach((m) => {
          if (!merged.has(m.id) && seenMsgIdsRef.current.has(m.id)) {
            // Retain recently sent optimistic message briefly until reflected in server snapshot
            if (Date.now() - m.createdAtMs < 15000) {
              merged.set(m.id, m);
            }
          }
        });
        return Array.from(merged.values()).sort((a, b) => b.createdAtMs - a.createdAtMs);
      });

      if (!hasPaginatedMessagesRef.current) {
        if (fromFallback) {
          messagesCursorRef.current = null;
          setHasMoreMessages(false);
        } else {
          messagesCursorRef.current = snapshot.docs[snapshot.docs.length - 1] || null;
          setHasMoreMessages(snapshot.docs.length === MESSAGES_PAGE_SIZE);
        }
      }
    };

    const startFallbackListener = () => {
      if (isDisposed || unsubscribeFallback) return;
      const fallbackQuery = query(
        collection(db, 'messages'),
        where('participants', 'array-contains', uid),
        limit(100)
      );
      unsubscribeFallback = onSnapshot(
        fallbackQuery,
        (snap) => handleSnapshot(snap, true),
        (fallbackErr) => reportAsyncFirestoreError(fallbackErr, OperationType.LIST, 'messages')
      );
    };

    const indexedQuery = query(
      collection(db, 'messages'),
      where('participants', 'array-contains', uid),
      orderBy('createdAtMs', 'desc'),
      orderBy(documentId(), 'desc'),
      limit(MESSAGES_PAGE_SIZE)
    );

    const unsubscribePrimary = onSnapshot(
      indexedQuery,
      (snap) => handleSnapshot(snap, false),
      (error) => {
        const errCode =
          typeof (error as { code?: unknown })?.code === 'string'
            ? (error as { code: string }).code.toLowerCase()
            : '';
        const errMsg = (error instanceof Error ? error.message : String(error)).toLowerCase();
        if (errCode.includes('failed-precondition') || errMsg.includes('index')) {
          startFallbackListener();
        } else {
          reportAsyncFirestoreError(error, OperationType.LIST, 'messages');
        }
      }
    );

    return () => {
      isDisposed = true;
      unsubscribePrimary();
      if (unsubscribeFallback) unsubscribeFallback();
    };
  }, [authLoading, uid, mapMessageDoc, reportAsyncFirestoreError]);

  const loadOlderMessages = useCallback(async () => {
    if (
      authLoading ||
      !uid ||
      loadingMoreMessages ||
      !hasMoreMessages ||
      !messagesCursorRef.current
    ) {
      return;
    }
    setLoadingMoreMessages(true);
    hasPaginatedMessagesRef.current = true;
    try {
      const q = query(
        collection(db, 'messages'),
        where('participants', 'array-contains', uid),
        orderBy('createdAtMs', 'desc'),
        orderBy(documentId(), 'desc'),
        startAfter(messagesCursorRef.current),
        limit(MESSAGES_PAGE_SIZE)
      );
      const snap = await getDocs(q);
      const next = snap.docs.map(mapMessageDoc);
      next.forEach((m) => seenMsgIdsRef.current.add(m.id));
      setOlderMessages((prev) => {
        const seen = new Set(prev.map((m) => m.id));
        return [...prev, ...next.filter((m) => !seen.has(m.id))];
      });
      if (snap.docs.length > 0) {
        messagesCursorRef.current = snap.docs[snap.docs.length - 1];
      }
      setHasMoreMessages(snap.docs.length === MESSAGES_PAGE_SIZE);
    } catch (err) {
      setHasMoreMessages(false);
      reportAsyncFirestoreError(err, OperationType.LIST, 'messages');
    } finally {
      setLoadingMoreMessages(false);
    }
  }, [authLoading, uid, loadingMoreMessages, hasMoreMessages, mapMessageDoc, reportAsyncFirestoreError]);

  const messages = useMemo(() => {
    const merged = new Map<string, Message>();
    liveMessages.forEach((m) => merged.set(m.id, m));
    olderMessages.forEach((m) => {
      if (!merged.has(m.id)) merged.set(m.id, m);
    });
    return Array.from(merged.values()).sort((a, b) => a.createdAtMs - b.createdAtMs);
  }, [liveMessages, olderMessages]);

  // 8b. Chat Groups Listener (Strictly member-scoped, sorted client-side so no composite index required)
  useEffect(() => {
    if (authLoading || !uid) {
      setChatGroups([]);
      setGroupMessages({});
      setActiveChatGroupId(null);
      seenGroupMsgIdsRef.current.clear();
      return;
    }

    const groupsQuery = query(
      collection(db, 'chatGroups'),
      where('memberIds', 'array-contains', uid),
      limit(50)
    );

    return onSnapshot(
      groupsQuery,
      (snap) => {
        const list: ChatGroup[] = snap.docs
          .map((d) => {
            const data = d.data();
            return {
              id: d.id,
              name: typeof data.name === 'string' ? data.name : 'مجموعة',
              description: typeof data.description === 'string' ? data.description : '',
              avatar: typeof data.avatar === 'string' ? data.avatar : '',
              creatorId: typeof data.creatorId === 'string' ? data.creatorId : '',
              memberIds: Array.isArray(data.memberIds) ? data.memberIds : [],
              adminIds: Array.isArray(data.adminIds) ? data.adminIds : [],
              lastMessageText: typeof data.lastMessageText === 'string' ? data.lastMessageText : '',
              lastMessageSender: typeof data.lastMessageSender === 'string' ? data.lastMessageSender : '',
              lastMessageAtMs: typeof data.lastMessageAtMs === 'number' ? data.lastMessageAtMs : 0,
              createdAt: typeof data.createdAt === 'string' ? data.createdAt : undefined,
              createdAtMs: typeof data.createdAtMs === 'number' ? data.createdAtMs : 0,
              updatedAt: typeof data.updatedAt === 'string' ? data.updatedAt : undefined,
            };
          })
          .sort(
            (a, b) =>
              (b.lastMessageAtMs || b.createdAtMs || 0) -
              (a.lastMessageAtMs || a.createdAtMs || 0)
          );
        setChatGroups(list);
      },
      (err) => {
        reportAsyncFirestoreError(err, OperationType.LIST, 'chatGroups');
      }
    );
  }, [authLoading, uid, reportAsyncFirestoreError]);

  const subscribeGroupMessages = useCallback((groupId: string | null) => {
    setActiveChatGroupId(groupId);
  }, []);

  // 8c. Active Group Messages Subcollection Listener (most recent 100 messages)
  useEffect(() => {
    if (authLoading || !uid || !activeChatGroupId) return;
    const isMember = chatGroups.some((g) => g.id === activeChatGroupId);
    if (!isMember) return;

    const targetGroupId = activeChatGroupId;
    const q = query(
      collection(db, 'chatGroups', targetGroupId, 'messages'),
      orderBy('createdAtMs', 'desc'),
      limit(100)
    );

    return onSnapshot(
      q,
      (snap) => {
        const loaded: GroupMessage[] = snap.docs
          .map((d) => {
            const data = d.data();
            const createdIso =
              typeof data.createdAt === 'string'
                ? data.createdAt
                : new Date(typeof data.createdAtMs === 'number' ? data.createdAtMs : Date.now()).toISOString();
            const createdMs = typeof data.createdAtMs === 'number' ? data.createdAtMs : Date.now();
            return {
              id: d.id,
              groupId: targetGroupId,
              senderId: typeof data.senderId === 'string' ? data.senderId : '',
              senderName: typeof data.senderName === 'string' ? data.senderName : 'عضو',
              senderAvatar: typeof data.senderAvatar === 'string' ? data.senderAvatar : '',
              text: typeof data.text === 'string' ? data.text : '',
              audioData: typeof data.audioData === 'string' ? data.audioData : '',
              audioDuration: typeof data.audioDuration === 'number' ? data.audioDuration : 0,
              timestamp: new Date(createdIso).toLocaleTimeString('ar-SA', {
                hour: '2-digit',
                minute: '2-digit',
              }),
              createdAtMs: createdMs,
            };
          });

        loaded.forEach((m) => seenGroupMsgIdsRef.current.add(m.id));

        setGroupMessages((prev) => {
          const merged = new Map<string, GroupMessage>();
          loaded.forEach((m) => merged.set(m.id, m));
          (prev[targetGroupId] || []).forEach((m) => {
            if (!merged.has(m.id) && seenGroupMsgIdsRef.current.has(m.id) && Date.now() - m.createdAtMs < 15000) {
              merged.set(m.id, m);
            }
          });
          return {
            ...prev,
            [targetGroupId]: Array.from(merged.values()).sort((a, b) => a.createdAtMs - b.createdAtMs),
          };
        });
      },
      (err) => {
        reportAsyncFirestoreError(err, OperationType.LIST, `chatGroups/${targetGroupId}/messages`);
      }
    );
  }, [authLoading, uid, activeChatGroupId, chatGroups, reportAsyncFirestoreError]);

  // 9. Live Streams Listener (Filtered strictly to active 'live' streams)
  useEffect(() => {
    if (authLoading || !uid) {
      liveStreamsHydratedRef.current = false;
      seenLiveIdsRef.current.clear();
      return;
    }
    const q = query(
      collection(db, 'liveStreams'),
      where('status', '==', 'live'),
      orderBy('startedAtMs', 'desc'),
      orderBy(documentId(), 'desc'),
      limit(20)
    );
    return onSnapshot(
      q,
      (snap) => {
        const list: LiveStream[] = snap.docs
          .map((d) => {
            const data = d.data();
            return {
              id: d.id,
              hostId: data.hostId || '',
              hostName: data.hostName || 'مذيع',
              hostHandle: data.hostHandle || '@host',
              hostAvatar: data.hostAvatar || DEFAULT_AVATAR,
              title: data.title || 'بث مباشر',
              category: data.category || 'عام',
              status: 'live' as const,
              viewersCount: typeof data.viewersCount === 'number' ? data.viewersCount : 0,
              likesCount: typeof data.likesCount === 'number' ? data.likesCount : 0,
              startedAt: data.startedAt || new Date().toISOString(),
              startedAtMs: typeof data.startedAtMs === 'number' ? data.startedAtMs : 0,
            } as LiveStream;
          })
          .sort((a, b) => b.startedAtMs - a.startedAtMs);

        if (!liveStreamsHydratedRef.current) {
          list.forEach((s) => seenLiveIdsRef.current.add(s.id));
          liveStreamsHydratedRef.current = true;
        } else {
          list.forEach((s) => {
            if (!seenLiveIdsRef.current.has(s.id)) {
              seenLiveIdsRef.current.add(s.id);
              if (s.hostId !== uid && settingsRef.current.notifyLive) {
                setNotifications((prev) => [
                  {
                    id: `live_${s.id}`,
                    type: 'live',
                    title: `${s.hostName} بدأ بثاً مباشراً`,
                    content: s.title,
                    timestamp: 'الآن',
                    read: false,
                    avatar: s.hostAvatar,
                  },
                  ...prev,
                ]);
                if (
                  typeof document !== 'undefined' &&
                  document.hidden &&
                  settingsRef.current.runInBackground &&
                  settingsRef.current.backgroundAlerts
                ) {
                  showBackgroundNotification({
                    title: `${s.hostName} بدأ بثاً مباشراً الآن`,
                    body: s.title,
                    tag: `wusool-live-${s.id}`,
                    data: { type: 'live', streamId: s.id },
                  });
                }
              }
            }
          });
        }

        setLiveStreams(list);
      },
      (err) => reportAsyncFirestoreError(err, OperationType.LIST, 'liveStreams')
    );
  }, [authLoading, uid, reportAsyncFirestoreError]);

  // 10. Live Comments Listener (Scoped strictly to the currently active live stream room)
  const subscribeLiveComments = useCallback((streamId: string | null) => {
    setActiveLiveStreamId(streamId);
  }, []);

  useEffect(() => {
    if (authLoading || !uid || !activeLiveStreamId) return;
    const q = query(
      collection(db, 'liveComments'),
      where('streamId', '==', activeLiveStreamId),
      orderBy('createdAtMs', 'desc'),
      orderBy(documentId(), 'desc'),
      limit(50)
    );
    return onSnapshot(
      q,
      (snap) => {
        const items: LiveComment[] = snap.docs
          .map((d) => {
            const data = d.data();
            return {
              id: d.id,
              streamId: data.streamId || activeLiveStreamId,
              authorId: data.authorId || '',
              authorName: data.authorName || 'مستخدم',
              authorAvatar: data.authorAvatar || DEFAULT_AVATAR,
              text: data.text || '',
              createdAt: data.createdAt
                ? new Date(data.createdAt).toLocaleTimeString('ar-SA', { hour: '2-digit', minute: '2-digit' })
                : 'الآن',
              createdAtMs: typeof data.createdAtMs === 'number' ? data.createdAtMs : 0,
            };
          })
          .sort((a, b) => a.createdAtMs - b.createdAtMs);
        setLiveComments((prev) => ({ ...prev, [activeLiveStreamId]: items }));
      },
      (err) => reportAsyncFirestoreError(err, OperationType.LIST, 'liveComments')
    );
  }, [authLoading, uid, activeLiveStreamId, reportAsyncFirestoreError]);

  // 11. Communities (Paginated one-time getDocs instead of continuous listener)
  const refreshCommunities = useCallback(async () => {
    if (authLoading || !uid) return;
    try {
      const q = query(
        collection(db, 'communities'),
        orderBy('membersCount', 'desc'),
        orderBy(documentId(), 'desc'),
        limit(COMMUNITIES_PAGE_SIZE)
      );
      const snap = await getDocs(q);
      setCommunities(snap.docs.map((d) => mapCommunityDoc(d, uid)));
      communitiesCursorRef.current = snap.docs[snap.docs.length - 1] || null;
      setHasMoreCommunities(snap.docs.length === COMMUNITIES_PAGE_SIZE);
    } catch (error) {
      reportAsyncFirestoreError(error, OperationType.LIST, 'communities');
    }
  }, [authLoading, uid, mapCommunityDoc, reportAsyncFirestoreError]);

  const loadMoreCommunities = useCallback(async () => {
    if (
      authLoading ||
      !uid ||
      loadingMoreCommunities ||
      !hasMoreCommunities ||
      !communitiesCursorRef.current
    ) {
      return;
    }
    setLoadingMoreCommunities(true);
    try {
      const q = query(
        collection(db, 'communities'),
        orderBy('membersCount', 'desc'),
        orderBy(documentId(), 'desc'),
        startAfter(communitiesCursorRef.current),
        limit(COMMUNITIES_PAGE_SIZE)
      );
      const snap = await getDocs(q);
      const next = snap.docs.map((d) => mapCommunityDoc(d, uid));
      setCommunities((prev) => {
        const seen = new Set(prev.map((c) => c.id));
        return [...prev, ...next.filter((c) => !seen.has(c.id))];
      });
      if (snap.docs.length > 0) {
        communitiesCursorRef.current = snap.docs[snap.docs.length - 1];
      }
      setHasMoreCommunities(snap.docs.length === COMMUNITIES_PAGE_SIZE);
    } catch (error) {
      reportAsyncFirestoreError(error, OperationType.LIST, 'communities');
    } finally {
      setLoadingMoreCommunities(false);
    }
  }, [
    authLoading,
    uid,
    loadingMoreCommunities,
    hasMoreCommunities,
    mapCommunityDoc,
    reportAsyncFirestoreError,
  ]);

  useEffect(() => {
    if (authLoading || !uid) {
      setCommunities([]);
      communitiesCursorRef.current = null;
      setHasMoreCommunities(false);
      return;
    }
    refreshCommunities();
  }, [authLoading, uid, refreshCommunities]);

  // Merge local device reels (real video blobs in IndexedDB) with cloud metadata & resolved shared videos
  const reels = useMemo(() => {
    const cloudMap = new Map(cloudReelsMeta.map((r) => [r.id, r]));
    const mergedLocal = localDeviceReels.map((lr) => {
      const cloud = cloudMap.get(lr.id);
      if (cloud) {
        return {
          ...lr,
          mediaRef: cloud.mediaRef || lr.mediaRef,
          likes: cloud.likes,
          isLiked: cloud.isLiked,
          likedBy: cloud.likedBy,
          comments: (reelComments[lr.id] || []).length || cloud.comments,
          shares: cloud.shares,
          viewsCount: cloud.viewsCount,
          isFollowing: followingIds.includes(lr.author.id),
        };
      }
      return {
        ...lr,
        comments: (reelComments[lr.id] || []).length,
        isFollowing: followingIds.includes(lr.author.id),
      };
    });

    const localIds = new Set(localDeviceReels.map((r) => r.id));
    const cloudOnly = cloudReelsMeta
      .filter((r) => {
        if (localIds.has(r.id)) return false;
        const rawRef = r.mediaRef || r.videoUrl;
        return Boolean(rawRef) && !rawRef.startsWith('blob:');
      })
      .map((r) => {
        const rawRef = r.mediaRef || r.videoUrl;
        const playableUrl = isChunkedMediaUri(rawRef) ? resolvedMediaMap[rawRef] || '' : rawRef;
        return {
          ...r,
          videoUrl: playableUrl,
          mediaRef: isChunkedMediaUri(rawRef) ? rawRef : undefined,
          comments: (reelComments[r.id] || []).length || r.comments,
          isFollowing: followingIds.includes(r.author.id),
        };
      });

    return [...mergedLocal, ...cloudOnly].sort(
      (a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0)
    );
  }, [localDeviceReels, cloudReelsMeta, resolvedMediaMap, reelComments, followingIds]);

  // Merge local device stories with cloud stories across all users
  const stories = useMemo(() => {
    const localMap = new Map(localDeviceStories.map((s) => [s.id, s]));
    const cloudIds = new Set(cloudStoriesMeta.map((s) => s.id));

    const mergedCloud = cloudStoriesMeta.map((cs) => {
      const local = localMap.get(cs.id);
      const rawRef = cs.mediaRef || cs.mediaUrl;
      const playableUrl = local?.mediaUrl
        ? local.mediaUrl
        : isChunkedMediaUri(rawRef)
        ? resolvedMediaMap[rawRef] || ''
        : rawRef;
      return {
        ...cs,
        mediaUrl: playableUrl,
        mediaRef: isChunkedMediaUri(rawRef) ? rawRef : undefined,
        seen: Boolean(cs.seen || local?.seen),
      };
    });

    const localOnly = localDeviceStories.filter(
      (ls) => !cloudIds.has(ls.id) && (ls.expiresAtMs || Date.now() + 1) > Date.now()
    );

    return [...mergedCloud, ...localOnly].sort(
      (a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0)
    );
  }, [localDeviceStories, cloudStoriesMeta, resolvedMediaMap]);

  const setStories = setLocalDeviceStories;

  // Derived Friendships
  const friendsIds = useMemo(() => {
    if (!uid) return [];
    return friendRequests
      .filter((r) => r.status === 'accepted')
      .map((r) => (r.fromId === uid ? r.toId : r.fromId));
  }, [friendRequests, uid]);

  const incomingFriendRequests = useMemo(() => {
    if (!uid) return [];
    return friendRequests.filter((r) => r.status === 'pending' && r.toId === uid);
  }, [friendRequests, uid]);

  const outgoingFriendRequests = useMemo(() => {
    if (!uid) return [];
    return friendRequests.filter((r) => r.status === 'pending' && r.fromId === uid);
  }, [friendRequests, uid]);

  // Profile & Settings Updates
  const updateUserProfile = async (
    updates: Partial<Pick<User, 'name' | 'handle' | 'bio' | 'avatar' | 'coverImage' | 'interests'>>
  ) => {
    if (!uid || !user) return;
    const cleanUpdates = {
      ...(updates.name !== undefined ? { name: updates.name.trim().slice(0, 100) || user.name } : {}),
      ...(updates.handle !== undefined ? { handle: updates.handle.trim().slice(0, 60) || user.handle } : {}),
      ...(updates.bio !== undefined ? { bio: updates.bio.trim().slice(0, 400) } : {}),
      ...(updates.avatar !== undefined ? { avatar: updates.avatar || user.avatar } : {}),
      ...(updates.coverImage !== undefined ? { coverImage: updates.coverImage } : {}),
      ...(updates.interests !== undefined ? { interests: updates.interests.slice(0, 15) } : {}),
      updatedAt: new Date().toISOString(),
    };
    const nextUser = { ...user, ...cleanUpdates };
    setUser(nextUser);

    const publicDoc = {
      id: uid,
      name: nextUser.name,
      handle: nextUser.handle,
      avatar: nextUser.avatar,
      coverImage: nextUser.coverImage || DEFAULT_COVER,
      bio: nextUser.bio || '',
      followersCount: nextUser.followersCount || 0,
      followingCount: nextUser.followingCount || 0,
      friendsCount: nextUser.friendsCount || 0,
      viewsCount: nextUser.viewsCount || 0,
      isVerified: Boolean(nextUser.isVerified),
      phoneVerified: Boolean(nextUser.phoneVerified),
      interests: Array.isArray(nextUser.interests) ? nextUser.interests : [],
      createdAt: nextUser.createdAt || new Date().toISOString(),
      updatedAt: cleanUpdates.updatedAt,
    };

    try {
      await setDoc(doc(db, 'users', uid), publicDoc);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
    }
  };

  const updateUserSettings = async (updates: Partial<UserSettings>) => {
    const nextSettings = { ...settings, ...updates };
    setSettings(nextSettings);
    try {
      localStorage.setItem('wusool_user_settings', JSON.stringify(nextSettings));
    } catch {
      // ignore
    }
    if (!uid) return;
    try {
      await setDoc(
        doc(db, 'users', uid, 'private', 'settings'),
        {
          ...nextSettings,
          updatedAt: new Date().toISOString(),
        },
        { merge: true }
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `users/${uid}/private/settings`);
    }
  };

  const exportRealUserDataBackup = async (): Promise<boolean> => {
    if (!user) return false;
    const backupPayload = {
      exportedAt: new Date().toISOString(),
      profile: user,
      settings,
      followingIds,
      followerIds,
      friendsIds,
      myPosts: posts.filter((p) => p.author.id === user.id),
      myMessagesCount: messages.length,
      messages,
    };
    const blob = new Blob([JSON.stringify(backupPayload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `wusool-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    const now = new Date().toISOString().replace('T', ' ').substring(0, 16);
    await updateUserSettings({ lastBackupDate: now });
    return true;
  };

  // Follow / Unfollow (Batched: updates follow edge + owner's own followingCount atomically)
  const toggleFollowUser = async (targetUserId: string) => {
    if (!uid || targetUserId === uid) return;
    const followDocId = `${uid}_${targetUserId}`;
    const isCurrentlyFollowing = followingIds.includes(targetUserId);

    try {
      const batch = writeBatch(db);
      const nextFollowingCount = isCurrentlyFollowing
        ? Math.max(0, followingIds.length - 1)
        : followingIds.length + 1;
      if (isCurrentlyFollowing) {
        batch.delete(doc(db, 'follows', followDocId));
        batch.update(doc(db, 'users', uid), { followingCount: nextFollowingCount });
      } else {
        batch.set(doc(db, 'follows', followDocId), {
          followerId: uid,
          followingId: targetUserId,
          createdAt: new Date().toISOString(),
        });
        batch.update(doc(db, 'users', uid), { followingCount: nextFollowingCount });
      }
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `follows/${followDocId}`);
    }
  };

  // Friend Requests & Friends (Batched relationship update + own friendsCount)
  const sendFriendRequest = async (targetUser: { id: string; name: string; handle: string; avatar: string }) => {
    if (!uid || !user || targetUser.id === uid) return;
    const pairId = [uid, targetUser.id].sort().join('_');
    const nowIso = new Date().toISOString();
    try {
      await setDoc(doc(db, 'friendRequests', pairId), {
        fromId: uid,
        fromName: user.name,
        fromHandle: user.handle,
        fromAvatar: user.avatar,
        toId: targetUser.id,
        toName: targetUser.name,
        toHandle: targetUser.handle,
        toAvatar: targetUser.avatar,
        status: 'pending',
        participants: [uid, targetUser.id],
        createdAt: nowIso,
        updatedAt: nowIso,
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `friendRequests/${pairId}`);
    }
  };

  const acceptFriendRequest = async (requestId: string) => {
    if (!uid) return;
    const req = friendRequests.find((r) => r.id === requestId);
    if (!req) return;
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'friendRequests', requestId), {
        status: 'accepted',
        updatedAt: new Date().toISOString(),
      });
      batch.update(doc(db, 'users', uid), { friendsCount: friendsIds.length + 1 });
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `friendRequests/${requestId}`);
    }
  };

  const declineFriendRequest = async (requestId: string) => {
    if (!uid) return;
    try {
      await deleteDoc(doc(db, 'friendRequests', requestId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `friendRequests/${requestId}`);
    }
  };

  const removeFriend = async (targetUserId: string) => {
    if (!uid) return;
    const pairId = [uid, targetUserId].sort().join('_');
    try {
      const batch = writeBatch(db);
      batch.delete(doc(db, 'friendRequests', pairId));
      batch.update(doc(db, 'users', uid), {
        friendsCount: Math.max(0, friendsIds.length - 1),
      });
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `friendRequests/${pairId}`);
    }
  };

  const incrementProfileView = useCallback(
    async (targetUserId: string) => {
      // Strictly owner-writable user documents: skip cross-user writes
      if (!uid || targetUserId !== uid || viewedProfilesRef.current.has(targetUserId)) return;
      viewedProfilesRef.current.add(targetUserId);
      try {
        await updateDoc(doc(db, 'users', targetUserId), {
          viewsCount: increment(1),
        });
      } catch {
        // passive view tracking
      }
    },
    [uid]
  );

  // Posts CRUD + Persistent Comments
  const addPost = async (content: string, image?: string, tags: string[] = []) => {
    if (!uid || !user) return;
    const cleanContent = content.trim().slice(0, 2000);
    if (!cleanContent) return;

    try {
      await addDoc(collection(db, 'posts'), {
        authorId: uid,
        authorName: user.name,
        authorHandle: user.handle,
        authorAvatar: user.avatar,
        content: cleanContent,
        image: image || '',
        likesCount: 0,
        likedBy: [],
        commentsCount: 0,
        sharesCount: 0,
        viewsCount: 1,
        tags: tags.slice(0, 10),
        createdAt: new Date().toISOString(),
        createdAtMs: Date.now(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'posts');
    }
  };

  const deletePost = async (postId: string) => {
    if (!uid) return;
    try {
      await deleteDoc(doc(db, 'posts', postId));
      setExtraPosts((prev) => prev.filter((p) => p.id !== postId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `posts/${postId}`);
    }
  };

  const toggleLikePost = async (postId: string) => {
    if (!uid) return;
    const targetPost = posts.find((p) => p.id === postId);
    if (!targetPost) return;

    const isCurrentlyLiked = Boolean(targetPost.isLiked);
    const nextLikes = isCurrentlyLiked ? Math.max(0, targetPost.likes - 1) : targetPost.likes + 1;
    setExtraPosts((prev) =>
      prev.map((p) =>
        p.id === postId ? { ...p, isLiked: !isCurrentlyLiked, likes: nextLikes } : p
      )
    );
    try {
      await updateDoc(doc(db, 'posts', postId), {
        likesCount: nextLikes,
        likedBy: isCurrentlyLiked ? arrayRemove(uid) : arrayUnion(uid),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `posts/${postId}`);
    }
  };

  const addPostComment = async (postId: string, text: string) => {
    if (!uid || !user) return;
    const cleanText = text.trim().slice(0, 1000);
    if (!cleanText) return;
    const nowIso = new Date().toISOString();
    const nowMs = Date.now();
    const commentRef = doc(collection(db, 'postComments'));
    const safeAvatar =
      user.avatar && user.avatar.length <= 250_000 ? user.avatar : DEFAULT_AVATAR;

    try {
      const batch = writeBatch(db);
      batch.set(commentRef, {
        postId,
        authorId: uid,
        authorName: user.name,
        authorAvatar: safeAvatar,
        text: cleanText,
        createdAt: nowIso,
        createdAtMs: nowMs,
      });
      batch.update(doc(db, 'posts', postId), {
        commentsCount: increment(1),
      });
      await batch.commit();

      const newComment: PostComment = {
        id: commentRef.id,
        postId,
        authorId: uid,
        authorName: user.name,
        authorAvatar: safeAvatar,
        text: cleanText,
        createdAt: new Date(nowIso).toLocaleTimeString('ar-SA', { hour: '2-digit', minute: '2-digit' }),
        createdAtMs: nowMs,
      };
      setPostComments((prev) => ({
        ...prev,
        [postId]: [...(prev[postId] || []), newComment],
      }));
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'postComments');
    }
  };

  const incrementPostView = useCallback(
    async (postId: string) => {
      if (!uid || !postId || viewedPostsRef.current.has(postId)) return;
      viewedPostsRef.current.add(postId);
      try {
        await updateDoc(doc(db, 'posts', postId), {
          viewsCount: increment(1),
        });
      } catch {
        // passive view count
      }
    },
    [uid]
  );

  // Reels CRUD + Persistent Reel Comments
  const addReel = async (data: {
    videoBlob?: Blob;
    videoUrl?: string;
    caption: string;
    musicTitle?: string;
    tags?: string[];
    onProgress?: (percent: number) => void;
  }) => {
    if (!uid || !user) return;
    const safeUid = uid.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 8) || 'user';
    const reelId = `reel_${safeUid}_${Date.now()}`;
    const safeAuthorName = (user.name || 'مستخدم وصول').trim().slice(0, 120) || 'مستخدم وصول';
    const safeAuthorHandle = (user.handle || '@user').trim().slice(0, 60) || '@user';
    const safeAuthorAvatar =
      user.avatar && user.avatar.length <= 250_000 ? user.avatar : DEFAULT_AVATAR;
    const musicTitle = (data.musicTitle || `الصوت الأصلي - ${safeAuthorName}`).slice(0, 160);
    const tags = (data.tags && data.tags.length > 0 ? data.tags : ['ريلز']).slice(0, 10);
    const nowMs = Date.now();
    const nowIso = new Date().toISOString();

    let cloudVideoUrl = (data.videoUrl || '').trim();
    if (cloudVideoUrl.startsWith('blob:')) {
      cloudVideoUrl = '';
    }

    if (data.videoBlob) {
      cloudVideoUrl = await uploadSharedVideoToCloud(data.videoBlob, uid, data.onProgress);
    }

    if (!cloudVideoUrl) {
      throw new Error('يرجى اختيار مقطع فيديو صالح قبل النشر');
    }

    syncedLocalReelIdsRef.current.add(reelId);

    try {
      await setDoc(doc(db, 'reels', reelId), {
        authorId: uid,
        authorName: safeAuthorName,
        authorHandle: safeAuthorHandle,
        authorAvatar: safeAuthorAvatar,
        videoUrl: cloudVideoUrl,
        musicTitle,
        caption: (data.caption || 'فيديو جديد').slice(0, 1000),
        likesCount: 0,
        likedBy: [],
        commentsCount: 0,
        sharesCount: 0,
        viewsCount: 1,
        tags,
        createdAt: nowIso,
        createdAtMs: nowMs,
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `reels/${reelId}`);
    }

    if (data.videoBlob) {
      const localObjectUrl = URL.createObjectURL(data.videoBlob);
      const stored: StoredReel = {
        id: reelId,
        authorId: uid,
        authorName: safeAuthorName,
        authorHandle: safeAuthorHandle,
        authorAvatar: safeAuthorAvatar,
        videoBlob: data.videoBlob,
        caption: data.caption,
        musicTitle,
        likes: 0,
        comments: 0,
        shares: 0,
        tags,
        createdAt: nowMs,
      };
      await saveReelToDB(stored).catch(() => {});

      const newLocalReel: Reel = {
        id: reelId,
        author: {
          id: uid,
          name: safeAuthorName,
          handle: safeAuthorHandle,
          avatar: safeAuthorAvatar,
        },
        videoUrl: localObjectUrl,
        mediaRef: isChunkedMediaUri(cloudVideoUrl) ? cloudVideoUrl : undefined,
        videoPlaceholder: DEFAULT_COVER,
        musicTitle,
        caption: data.caption,
        likes: 0,
        isLiked: false,
        likedBy: [],
        comments: 0,
        shares: 0,
        viewsCount: 1,
        tags,
        isUserUploaded: true,
        isFollowing: false,
        createdAt: 'الآن',
        createdAtMs: nowMs,
      };
      setLocalDeviceReels((prev) => [newLocalReel, ...prev]);
    }
  };

  const deleteReel = async (reelId: string) => {
    const targetReel =
      cloudReelsMeta.find((r) => r.id === reelId) ||
      localDeviceReels.find((r) => r.id === reelId);
    syncedLocalReelIdsRef.current.delete(reelId);
    try {
      await deleteReelFromDB(reelId);
    } catch (e) {
      console.warn('Error deleting local reel:', e);
    }
    setLocalDeviceReels((prev) => prev.filter((r) => r.id !== reelId));
    setExtraReelsMeta((prev) => prev.filter((r) => r.id !== reelId));
    if (!uid) return;
    try {
      await deleteDoc(doc(db, 'reels', reelId));
      await deleteSharedMediaAsset(targetReel?.mediaRef || targetReel?.videoUrl);
    } catch {
      // ignore if local only
    }
  };

  const toggleLikeReel = async (reelId: string) => {
    if (!uid) return;
    const target = reels.find((r) => r.id === reelId);
    if (!target) return;
    const isLiked = Boolean(target.isLiked);
    const nextLikes = isLiked ? Math.max(0, target.likes - 1) : target.likes + 1;
    setExtraReelsMeta((prev) =>
      prev.map((r) => (r.id === reelId ? { ...r, isLiked: !isLiked, likes: nextLikes } : r))
    );
    try {
      await updateDoc(doc(db, 'reels', reelId), {
        likesCount: nextLikes,
        likedBy: isLiked ? arrayRemove(uid) : arrayUnion(uid),
      });
    } catch {
      // Ignore if reel metadata not in cloud
    }
  };

  const incrementReelView = useCallback(
    async (reelId: string) => {
      if (!uid || !reelId || viewedReelsRef.current.has(reelId)) return;
      viewedReelsRef.current.add(reelId);
      try {
        await updateDoc(doc(db, 'reels', reelId), {
          viewsCount: increment(1),
        });
      } catch {
        // passive view tracking
      }
    },
    [uid]
  );

  const addReelComment = async (reelId: string, text: string) => {
    if (!uid || !user) return;
    const cleanText = text.trim().slice(0, 1000);
    if (!cleanText) return;
    const nowIso = new Date().toISOString();
    const nowMs = Date.now();
    const commentRef = doc(collection(db, 'reelComments'));
    const safeAvatar =
      user.avatar && user.avatar.length <= 250_000 ? user.avatar : DEFAULT_AVATAR;

    try {
      const batch = writeBatch(db);
      batch.set(commentRef, {
        reelId,
        authorId: uid,
        authorName: user.name,
        authorHandle: user.handle,
        authorAvatar: safeAvatar,
        text: cleanText,
        likesCount: 0,
        likedBy: [],
        createdAt: nowIso,
        createdAtMs: nowMs,
      });
      batch.update(doc(db, 'reels', reelId), {
        commentsCount: increment(1),
      });
      await batch.commit();

      const newComment: ReelComment = {
        id: commentRef.id,
        reelId,
        authorId: uid,
        authorName: user.name,
        authorHandle: user.handle,
        authorAvatar: safeAvatar,
        text: cleanText,
        likes: 0,
        isLiked: false,
        likedBy: [],
        createdAt: new Date(nowIso).toLocaleTimeString('ar-SA', { hour: '2-digit', minute: '2-digit' }),
        createdAtMs: nowMs,
      };
      setReelComments((prev) => ({
        ...prev,
        [reelId]: [newComment, ...(prev[reelId] || [])],
      }));
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'reelComments');
    }
  };

  const toggleLikeReelComment = async (commentId: string) => {
    if (!uid) return;
    let found: ReelComment | undefined;
    for (const list of Object.values(reelComments)) {
      const match = list.find((c) => c.id === commentId);
      if (match) {
        found = match;
        break;
      }
    }
    if (!found) return;

    const isLiked = found.isLiked;
    const nextLikes = isLiked ? Math.max(0, found.likes - 1) : found.likes + 1;
    setReelComments((prev) => ({
      ...prev,
      [found!.reelId]: (prev[found!.reelId] || []).map((c) =>
        c.id === commentId ? { ...c, isLiked: !isLiked, likes: nextLikes } : c
      ),
    }));
    try {
      await updateDoc(doc(db, 'reelComments', commentId), {
        likesCount: nextLikes,
        likedBy: isLiked ? arrayRemove(uid) : arrayUnion(uid),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `reelComments/${commentId}`);
    }
  };

  const toggleFollowReelAuthor = async (authorId: string) => {
    await toggleFollowUser(authorId);
  };

  // Messages (Text + Real Audio Data)
  const sendEncryptedMessage = async (payload: {
    text?: string;
    audioData?: string;
    audioDuration?: number;
    recipientId: string;
  }): Promise<Message | null> => {
    if (!uid || !user) return null;
    const cleanText = (payload.text || '').trim().slice(0, 3000);
    const cleanAudio = payload.audioData || '';
    const durationVal = Math.min(300, Math.max(0, Number(payload.audioDuration) || 0));
    const recId = payload.recipientId;
    if (!recId || recId === uid || (!cleanText && !cleanAudio)) return null;
    if (cleanAudio.length > 900000) return null;

    const safeSenderName = (user.name || 'مستخدم وصول').trim().slice(0, 100);
    const sortedParticipants = [uid, recId].sort();
    const sortedChatId = sortedParticipants.join('_');
    const nowIso = new Date().toISOString();
    const nowMs = Date.now();

    const msgDoc = {
      senderId: uid,
      senderName: safeSenderName,
      recipientId: recId,
      chatId: sortedChatId,
      participants: sortedParticipants,
      text: cleanText,
      audioData: cleanAudio,
      audioDuration: durationVal,
      isEncrypted: true,
      createdAt: nowIso,
      createdAtMs: nowMs,
    };

    try {
      const ref = await addDoc(collection(db, 'messages'), msgDoc);
      const savedMessage: Message = {
        id: ref.id,
        senderId: uid,
        senderName: safeSenderName,
        recipientId: recId,
        chatId: sortedChatId,
        participants: sortedParticipants,
        text: cleanText,
        audioData: cleanAudio,
        audioDuration: durationVal,
        isEncrypted: true,
        timestamp: new Date(nowIso).toLocaleTimeString('ar-SA', { hour: '2-digit', minute: '2-digit' }),
        createdAtMs: nowMs,
        status: 'sent',
      };
      seenMsgIdsRef.current.add(ref.id);
      setLiveMessages((prev) => {
        if (prev.some((m) => m.id === savedMessage.id)) return prev;
        return [savedMessage, ...prev];
      });
      return savedMessage;
    } catch (error) {
      reportAsyncFirestoreError(error, OperationType.CREATE, 'messages');
      return null;
    }
  };

  // Group Chats (Create, Send, Delete Message, Edit Info, Manage Members & Admins, Leave, Delete)
  const createChatGroup = async (payload: {
    name: string;
    description?: string;
    memberIds: string[];
  }): Promise<ChatGroup | null> => {
    if (!uid || !user) return null;
    const cleanName = payload.name.trim().slice(0, 80);
    const cleanDesc = (payload.description || '').trim().slice(0, 300);
    if (!cleanName) return null;

    const uniqueMembers = Array.from(
      new Set([uid, ...payload.memberIds.filter((id) => typeof id === 'string' && id.trim().length > 0)])
    ).slice(0, 100);

    const nowIso = new Date().toISOString();
    const nowMs = Date.now();
    const groupDoc = {
      name: cleanName,
      description: cleanDesc,
      creatorId: uid,
      memberIds: uniqueMembers,
      adminIds: [uid],
      lastMessageText: '',
      lastMessageSender: '',
      lastMessageAtMs: nowMs,
      createdAt: nowIso,
      createdAtMs: nowMs,
      updatedAt: nowIso,
    };

    try {
      const ref = await addDoc(collection(db, 'chatGroups'), groupDoc);
      const created: ChatGroup = { id: ref.id, ...groupDoc };
      setChatGroups((prev) => [created, ...prev.filter((g) => g.id !== ref.id)]);
      return created;
    } catch (error) {
      reportAsyncFirestoreError(error, OperationType.CREATE, 'chatGroups');
      return null;
    }
  };

  const sendGroupMessage = async (payload: {
    groupId: string;
    text?: string;
    audioData?: string;
    audioDuration?: number;
  }): Promise<GroupMessage | null> => {
    if (!uid || !user) return null;
    const groupId = payload.groupId;
    const cleanText = (payload.text || '').trim().slice(0, 3000);
    const cleanAudio = payload.audioData || '';
    const durationVal = Math.min(300, Math.max(0, Number(payload.audioDuration) || 0));
    if (!groupId || (!cleanText && !cleanAudio)) return null;
    if (cleanAudio.length > 900000) return null;

    const safeSenderName = (user.name || 'مستخدم وصول').trim().slice(0, 100);
    const safeSenderAvatar = typeof user.avatar === 'string' && user.avatar.length <= 1048576 ? user.avatar : '';
    const nowIso = new Date().toISOString();
    const nowMs = Date.now();
    const previewText = (cleanAudio ? 'رسالة صوتية' : cleanText).slice(0, 200);

    try {
      const msgRef = doc(collection(db, 'chatGroups', groupId, 'messages'));
      const groupRef = doc(db, 'chatGroups', groupId);
      const batch = writeBatch(db);
      batch.set(msgRef, {
        groupId,
        senderId: uid,
        senderName: safeSenderName,
        senderAvatar: safeSenderAvatar,
        text: cleanText,
        audioData: cleanAudio,
        audioDuration: durationVal,
        createdAt: nowIso,
        createdAtMs: nowMs,
      });
      batch.update(groupRef, {
        lastMessageText: previewText,
        lastMessageSender: safeSenderName,
        lastMessageAtMs: nowMs,
        updatedAt: nowIso,
      });
      await batch.commit();

      const savedMessage: GroupMessage = {
        id: msgRef.id,
        groupId,
        senderId: uid,
        senderName: safeSenderName,
        senderAvatar: safeSenderAvatar,
        text: cleanText,
        audioData: cleanAudio,
        audioDuration: durationVal,
        timestamp: new Date(nowIso).toLocaleTimeString('ar-SA', {
          hour: '2-digit',
          minute: '2-digit',
        }),
        createdAtMs: nowMs,
      };
      seenGroupMsgIdsRef.current.add(msgRef.id);
      setGroupMessages((prev) => {
        const current = prev[groupId] || [];
        if (current.some((m) => m.id === savedMessage.id)) return prev;
        return {
          ...prev,
          [groupId]: [...current, savedMessage],
        };
      });
      return savedMessage;
    } catch (error) {
      reportAsyncFirestoreError(error, OperationType.CREATE, `chatGroups/${groupId}/messages`);
      return null;
    }
  };

  const deleteGroupMessage = async (groupId: string, messageId: string): Promise<boolean> => {
    if (!uid || !groupId || !messageId) return false;
    try {
      await deleteDoc(doc(db, 'chatGroups', groupId, 'messages', messageId));
      setGroupMessages((prev) => ({
        ...prev,
        [groupId]: (prev[groupId] || []).filter((m) => m.id !== messageId),
      }));
      return true;
    } catch (error) {
      reportAsyncFirestoreError(error, OperationType.DELETE, `chatGroups/${groupId}/messages/${messageId}`);
      return false;
    }
  };

  const updateChatGroupInfo = async (
    groupId: string,
    payload: { name: string; description?: string }
  ): Promise<{ ok: boolean; error?: string }> => {
    if (!uid || !groupId) return { ok: false, error: 'يجب تسجيل الدخول أولاً.' };
    const cleanName = payload.name.trim().slice(0, 80);
    const cleanDesc = (payload.description || '').trim().slice(0, 300);
    if (!cleanName) return { ok: false, error: 'يرجى إدخال اسم للمجموعة.' };

    try {
      await updateDoc(doc(db, 'chatGroups', groupId), {
        name: cleanName,
        description: cleanDesc,
        updatedAt: new Date().toISOString(),
      });
      return { ok: true };
    } catch (error) {
      reportAsyncFirestoreError(error, OperationType.UPDATE, `chatGroups/${groupId}`);
      return { ok: false, error: 'ليس لديك صلاحية تعديل بيانات المجموعة.' };
    }
  };

  const addGroupMember = async (
    groupId: string,
    userId: string
  ): Promise<{ ok: boolean; error?: string }> => {
    if (!uid || !groupId || !userId) return { ok: false, error: 'بيانات غير مكتملة.' };
    const group = chatGroups.find((g) => g.id === groupId);
    if (!group) return { ok: false, error: 'المجموعة غير موجودة.' };
    if (!group.adminIds.includes(uid) && group.creatorId !== uid) {
      return { ok: false, error: 'إضافة الأعضاء متاحة للمشرفين فقط.' };
    }
    if (group.memberIds.includes(userId)) {
      return { ok: true };
    }
    if (group.memberIds.length >= 100) {
      return { ok: false, error: 'وصلت المجموعة للحد الأقصى (100 عضو).' };
    }

    try {
      await updateDoc(doc(db, 'chatGroups', groupId), {
        memberIds: Array.from(new Set([...group.memberIds, userId])),
        updatedAt: new Date().toISOString(),
      });
      return { ok: true };
    } catch (error) {
      reportAsyncFirestoreError(error, OperationType.UPDATE, `chatGroups/${groupId}`);
      return { ok: false, error: 'تعذر إضافة العضو. تحقق من صلاحياتك.' };
    }
  };

  const removeGroupMember = async (
    groupId: string,
    userId: string
  ): Promise<{ ok: boolean; error?: string }> => {
    if (!uid || !groupId || !userId) return { ok: false, error: 'بيانات غير مكتملة.' };
    const group = chatGroups.find((g) => g.id === groupId);
    if (!group) return { ok: false, error: 'المجموعة غير موجودة.' };
    if (!group.adminIds.includes(uid) && group.creatorId !== uid) {
      return { ok: false, error: 'إزالة الأعضاء متاحة للمشرفين فقط.' };
    }
    if (userId === group.creatorId) {
      return { ok: false, error: 'لا يمكن إزالة مؤسس المجموعة.' };
    }

    try {
      await updateDoc(doc(db, 'chatGroups', groupId), {
        memberIds: group.memberIds.filter((id) => id !== userId),
        adminIds: group.adminIds.filter((id) => id !== userId),
        updatedAt: new Date().toISOString(),
      });
      return { ok: true };
    } catch (error) {
      reportAsyncFirestoreError(error, OperationType.UPDATE, `chatGroups/${groupId}`);
      return { ok: false, error: 'تعذر إزالة العضو.' };
    }
  };

  const toggleGroupAdmin = async (
    groupId: string,
    userId: string
  ): Promise<{ ok: boolean; error?: string }> => {
    if (!uid || !groupId || !userId) return { ok: false, error: 'بيانات غير مكتملة.' };
    const group = chatGroups.find((g) => g.id === groupId);
    if (!group) return { ok: false, error: 'المجموعة غير موجودة.' };
    if (!group.adminIds.includes(uid) && group.creatorId !== uid) {
      return { ok: false, error: 'تعيين المشرفين متاح للمشرفين والمؤسس فقط.' };
    }
    if (userId === group.creatorId) {
      return { ok: false, error: 'مؤسس المجموعة يظل مشرفاً دائماً.' };
    }
    if (!group.memberIds.includes(userId)) {
      return { ok: false, error: 'يجب أن يكون المستخدم عضواً في المجموعة أولاً.' };
    }

    const isCurrentlyAdmin = group.adminIds.includes(userId);
    if (!isCurrentlyAdmin && group.adminIds.length >= 50) {
      return { ok: false, error: 'وصل عدد المشرفين للحد الأقصى (50 مشرف).' };
    }
    const nextAdminIds = isCurrentlyAdmin
      ? group.adminIds.filter((id) => id !== userId)
      : Array.from(new Set([...group.adminIds, userId]));

    try {
      await updateDoc(doc(db, 'chatGroups', groupId), {
        adminIds: nextAdminIds,
        updatedAt: new Date().toISOString(),
      });
      return { ok: true };
    } catch (error) {
      reportAsyncFirestoreError(error, OperationType.UPDATE, `chatGroups/${groupId}`);
      return { ok: false, error: 'تعذر تحديث صلاحية المشرف.' };
    }
  };

  const leaveChatGroup = async (groupId: string): Promise<{ ok: boolean; error?: string }> => {
    if (!uid || !groupId) return { ok: false, error: 'بيانات غير مكتملة.' };
    const group = chatGroups.find((g) => g.id === groupId);
    if (!group) return { ok: false, error: 'المجموعة غير موجودة.' };
    if (group.creatorId === uid) {
      return { ok: false, error: 'المؤسس لا يمكنه المغادرة. يمكنك حذف المجموعة بدلاً من ذلك.' };
    }

    try {
      await updateDoc(doc(db, 'chatGroups', groupId), {
        memberIds: group.memberIds.filter((id) => id !== uid),
        adminIds: group.adminIds.filter((id) => id !== uid),
        updatedAt: new Date().toISOString(),
      });
      if (activeChatGroupId === groupId) setActiveChatGroupId(null);
      return { ok: true };
    } catch (error) {
      reportAsyncFirestoreError(error, OperationType.UPDATE, `chatGroups/${groupId}`);
      return { ok: false, error: 'تعذر مغادرة المجموعة.' };
    }
  };

  const deleteChatGroup = async (groupId: string): Promise<{ ok: boolean; error?: string }> => {
    if (!uid || !groupId) return { ok: false, error: 'بيانات غير مكتملة.' };
    const group = chatGroups.find((g) => g.id === groupId);
    if (!group) return { ok: false, error: 'المجموعة غير موجودة.' };
    if (group.creatorId !== uid) {
      return { ok: false, error: 'حذف المجموعة متاح للمؤسس فقط.' };
    }

    try {
      await deleteDoc(doc(db, 'chatGroups', groupId));
      setChatGroups((prev) => prev.filter((g) => g.id !== groupId));
      if (activeChatGroupId === groupId) setActiveChatGroupId(null);
      return { ok: true };
    } catch (error) {
      reportAsyncFirestoreError(error, OperationType.DELETE, `chatGroups/${groupId}`);
      return { ok: false, error: 'تعذر حذف المجموعة.' };
    }
  };

  // Live Streams
  const createLiveStreamRecord = async (title: string, category: string): Promise<string | null> => {
    if (!uid || !user) return null;
    const nowIso = new Date().toISOString();
    const nowMs = Date.now();
    try {
      const docRef = await addDoc(collection(db, 'liveStreams'), {
        hostId: uid,
        hostName: user.name,
        hostHandle: user.handle,
        hostAvatar: user.avatar,
        title: title.trim().slice(0, 200) || `بث مباشر - ${user.name}`,
        category: category.slice(0, 60) || 'عام',
        status: 'live',
        viewersCount: 1,
        likesCount: 0,
        startedAt: nowIso,
        startedAtMs: nowMs,
      });
      return docRef.id;
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'liveStreams');
      return null;
    }
  };

  const endLiveStreamRecord = async (streamId: string) => {
    if (!uid || !streamId) return;
    try {
      await updateDoc(doc(db, 'liveStreams', streamId), {
        status: 'ended',
        endedAt: new Date().toISOString(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `liveStreams/${streamId}`);
    }
  };

  const addLiveComment = async (streamId: string, text: string) => {
    if (!uid || !user || !streamId) return;
    const cleanText = text.trim().slice(0, 500);
    if (!cleanText) return;
    try {
      await addDoc(collection(db, 'liveComments'), {
        streamId,
        authorId: uid,
        authorName: user.name,
        authorAvatar: user.avatar,
        text: cleanText,
        createdAt: new Date().toISOString(),
        createdAtMs: Date.now(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'liveComments');
    }
  };

  const likeLiveStreamRecord = async (streamId: string) => {
    if (!uid || !streamId) return;
    try {
      await updateDoc(doc(db, 'liveStreams', streamId), {
        likesCount: increment(1),
      });
    } catch {
      // ignore if stream already ended
    }
  };

  // Communities (update local state directly after writes since list is paginated via getDocs)
  const createCommunity = async (data: {
    name: string;
    description: string;
    isPrivate: boolean;
    category: string;
  }) => {
    if (!uid) return;
    const payload = {
      name: data.name.trim().slice(0, 120),
      description: data.description.trim().slice(0, 1000) || 'مجتمع لتبادل الأفكار والخبرات',
      category: data.category.slice(0, 60) || 'عام',
      isPrivate: data.isPrivate,
      membersCount: 1,
      members: [uid],
      coverImage: DEFAULT_COVER,
      rules: ['الاحترام المتبادل', 'منع المحتوى المزعج'],
      createdBy: uid,
      createdAt: new Date().toISOString(),
    };
    try {
      const ref = await addDoc(collection(db, 'communities'), payload);
      setCommunities((prev) => [{ id: ref.id, ...payload, isJoined: true }, ...prev]);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'communities');
    }
  };

  const toggleJoinCommunity = async (communityId: string) => {
    if (!uid) return;
    const comm = communities.find((c) => c.id === communityId);
    if (!comm) return;

    const isMember = Boolean(comm.isJoined);
    const nextCount = isMember ? Math.max(0, comm.membersCount - 1) : comm.membersCount + 1;
    const nextMembers = isMember
      ? (comm.members || []).filter((m) => m !== uid)
      : [...(comm.members || []), uid];

    setCommunities((prev) =>
      prev.map((c) =>
        c.id === communityId
          ? { ...c, isJoined: !isMember, membersCount: nextCount, members: nextMembers }
          : c
      )
    );

    try {
      await updateDoc(doc(db, 'communities', communityId), {
        membersCount: nextCount,
        members: isMember ? arrayRemove(uid) : arrayUnion(uid),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `communities/${communityId}`);
    }
  };

  // Auth: Google + Real Firebase Phone SMS OTP
  const loginWithGoogleReal = async () => {
    if (
      typeof window !== 'undefined' &&
      window.location.protocol !== 'http:' &&
      window.location.protocol !== 'https:'
    ) {
      throw {
        code: 'auth/operation-not-supported-in-this-environment',
        message: mapAuthErrorToArabic({ code: 'auth/operation-not-supported-in-this-environment' }),
      };
    }

    try {
      const result = await signInWithPopup(auth, googleProvider);
      const fbUser = result.user;
      setFirebaseAuthUser(fbUser);
    } catch (err: any) {
      throw new Error(mapAuthErrorToArabic(err));
    }
  };

  const sendPhoneSmsOtp = async (
    phoneNumber: string,
    containerId: string,
    mode: 'signin' | 'link'
  ): Promise<{ ok: boolean; error?: string; code?: string }> => {
    if (
      typeof window !== 'undefined' &&
      window.location.protocol !== 'http:' &&
      window.location.protocol !== 'https:'
    ) {
      return {
        ok: false,
        code: 'auth/operation-not-supported-in-this-environment',
        error: mapAuthErrorToArabic({ code: 'auth/operation-not-supported-in-this-environment' }),
      };
    }

    const formattedPhone = phoneNumber.trim().replace(/\s+/g, '');
    if (!/^\+[1-9]\d{6,14}$/.test(formattedPhone)) {
      return {
        ok: false,
        code: 'auth/invalid-phone-number',
        error: 'يرجى إدخال رقم الهاتف بالصيغة الدولية الصحيحة مع رمز الدولة (مثال: +966501234567).',
      };
    }

    const cleanupRecaptcha = () => {
      if (recaptchaVerifierRef.current) {
        try {
          recaptchaVerifierRef.current.clear();
        } catch {
          // ignore
        }
        recaptchaVerifierRef.current = null;
      }
      if (typeof document !== 'undefined') {
        const container = document.getElementById(containerId);
        if (container) container.innerHTML = '';
      }
    };

    try {
      cleanupRecaptcha();

      const verifier = new RecaptchaVerifier(auth, containerId, {
        size: 'invisible',
      });
      recaptchaVerifierRef.current = verifier;

      let confirmation: ConfirmationResult;
      if (mode === 'link' && auth.currentUser) {
        confirmation = await linkWithPhoneNumber(auth.currentUser, formattedPhone, verifier);
      } else {
        confirmation = await signInWithPhoneNumber(auth, formattedPhone, verifier);
      }
      smsConfirmationRef.current = confirmation;
      return { ok: true };
    } catch (err: any) {
      cleanupRecaptcha();
      const code = typeof err?.code === 'string' ? err.code : undefined;
      if (!code || !code.startsWith('auth/')) {
        console.warn('SMS OTP send warning:', err);
      }
      return { ok: false, code, error: mapAuthErrorToArabic(err) };
    }
  };

  const confirmPhoneSmsOtp = async (otpCode: string): Promise<{ ok: boolean; error?: string; code?: string }> => {
    const cleanOtp = otpCode.trim();
    if (!smsConfirmationRef.current) {
      return { ok: false, error: 'يرجى طلب إرسال رمز التحقق عبر SMS أولاً.' };
    }
    if (!/^\d{6}$/.test(cleanOtp)) {
      return { ok: false, error: 'أدخل رمز التحقق المكون من 6 أرقام.' };
    }

    try {
      const cred = await smsConfirmationRef.current.confirm(cleanOtp);
      const fbUser = cred.user;
      const verifiedPhone = fbUser.phoneNumber || '';

      if (fbUser.uid) {
        const nowIso = new Date().toISOString();
        const phoneBatch = writeBatch(db);
        phoneBatch.update(doc(db, 'users', fbUser.uid), {
          phoneVerified: true,
          updatedAt: nowIso,
        });
        phoneBatch.set(
          doc(db, 'users', fbUser.uid, 'private', 'settings'),
          {
            phoneNumber: verifiedPhone,
            updatedAt: nowIso,
          },
          { merge: true }
        );
        await phoneBatch.commit().catch(() => {});

        setUser((prev) =>
          prev
            ? {
                ...prev,
                phoneVerified: true,
                phoneNumber: verifiedPhone || prev.phoneNumber,
              }
            : prev
        );
      }

      smsConfirmationRef.current = null;
      return { ok: true };
    } catch (err: any) {
      const code = typeof err?.code === 'string' ? err.code : undefined;
      if (!code || !code.startsWith('auth/')) {
        console.warn('SMS OTP verify warning:', err);
      }
      return { ok: false, code, error: mapAuthErrorToArabic(err) };
    }
  };

  const logout = async () => {
    await releaseScreenWakeLock();
    updateAppBadge(0);
    await signOut(auth);
    setUser(null);
  };

  const reportContent = async (
    type: 'post' | 'reel' | 'user' | 'community',
    id: string,
    reason: string
  ) => {
    if (!uid) return;
    try {
      await addDoc(collection(db, 'reports'), {
        reporterId: uid,
        targetType: type,
        targetId: id,
        reason,
        createdAt: new Date().toISOString(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'reports');
    }

    setNotifications((prev) => [
      {
        id: `rep_${Date.now()}`,
        type: 'security',
        title: 'تم استلام البلاغ',
        content: `تم تسجيل البلاغ وإرساله للمراجعة.`,
        timestamp: 'الآن',
        read: false,
      },
      ...prev,
    ]);
  };

  const addStories = async (
    items: Array<{ blob: Blob; mediaType: 'image' | 'video'; caption?: string }>,
    onProgress?: (percent: number) => void
  ) => {
    if (!uid || !user || items.length === 0) return;

    const now = Date.now();
    const safeUid = uid.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 8) || 'user';

    const preparedPayloads: Array<{
      id: string;
      stored: StoredStory;
      cloudMediaUrl: string;
      createdAtMs: number;
      createdAtIso: string;
      expiresAtMs: number;
      caption?: string;
    }> = [];

    for (let idx = 0; idx < items.length; idx++) {
      const item = items[idx];
      const itemCreatedAtMs = now + idx * 10;
      const storyId = `st_${safeUid}_${now}_${idx}`;
      const cleanCaption = item.caption?.trim().slice(0, 500) || undefined;

      const basePct = Math.round((idx / items.length) * 100);
      const spanPct = Math.max(1, Math.round(100 / items.length));

      let cloudMediaUrl = '';
      if (item.mediaType === 'video') {
        cloudMediaUrl = await uploadSharedVideoToCloud(item.blob, uid, (p) => {
          onProgress?.(Math.min(99, basePct + Math.round((p / 100) * spanPct)));
        });
      } else {
        cloudMediaUrl = await compressStoryImageToDataUrl(item.blob);
        onProgress?.(Math.min(99, basePct + spanPct));
      }

      preparedPayloads.push({
        id: storyId,
        stored: {
          id: storyId,
          authorId: uid,
          authorName: user.name,
          authorAvatar: user.avatar,
          mediaBlob: item.blob,
          mediaType: item.mediaType,
          caption: cleanCaption,
          createdAt: itemCreatedAtMs,
          seen: true,
        },
        cloudMediaUrl,
        createdAtMs: itemCreatedAtMs,
        createdAtIso: new Date(itemCreatedAtMs).toISOString(),
        expiresAtMs: itemCreatedAtMs + 24 * 60 * 60 * 1000,
        caption: cleanCaption,
      });
    }

    await saveMultipleStoriesToDB(preparedPayloads.map((p) => p.stored));

    const newLocalStories: Story[] = preparedPayloads.map((p) => ({
      id: p.id,
      author: {
        id: p.stored.authorId,
        name: p.stored.authorName,
        avatar: p.stored.authorAvatar,
      },
      mediaUrl: URL.createObjectURL(p.stored.mediaBlob),
      mediaRef: isChunkedMediaUri(p.cloudMediaUrl) ? p.cloudMediaUrl : undefined,
      mediaType: p.stored.mediaType,
      caption: p.caption,
      seen: true,
      createdAt: new Date(p.createdAtMs).toLocaleTimeString('ar-SA', {
        hour: '2-digit',
        minute: '2-digit',
      }),
      createdAtMs: p.createdAtMs,
      expiresAtMs: p.expiresAtMs,
    }));

    setLocalDeviceStories((prev) => [...newLocalStories, ...prev]);

    try {
      const safeAvatar =
        user.avatar && user.avatar.length <= 250_000 ? user.avatar : DEFAULT_AVATAR;
      const authorName = (user.name || 'مستخدم وصول').trim().slice(0, 120);
      const batch = writeBatch(db);
      preparedPayloads.forEach((p) => {
        batch.set(doc(db, 'stories', p.id), {
          authorId: uid,
          authorName,
          authorAvatar: safeAvatar,
          mediaUrl: p.cloudMediaUrl,
          mediaType: p.stored.mediaType,
          ...(p.caption ? { caption: p.caption } : {}),
          viewedBy: [uid],
          createdAt: p.createdAtIso,
          createdAtMs: p.createdAtMs,
          expiresAtMs: p.expiresAtMs,
        });
      });
      await batch.commit();
      onProgress?.(100);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'stories');
    }
  };

  const markStorySeen = useCallback(
    async (storyId: string) => {
      if (!uid || !storyId) return;
      const target = cloudStoriesMeta.find((s) => s.id === storyId);
      if (!target || target.seen) return;
      try {
        await updateDoc(doc(db, 'stories', storyId), {
          viewedBy: arrayUnion(uid),
        });
      } catch {
        // ignore passive seen tracking errors
      }
    },
    [uid, cloudStoriesMeta]
  );

  const deleteStory = async (storyId: string) => {
    const targetStory =
      cloudStoriesMeta.find((s) => s.id === storyId) ||
      localDeviceStories.find((s) => s.id === storyId);
    try {
      await deleteStoryFromDB(storyId);
    } catch (e) {
      console.warn('Delete story error:', e);
    }
    setLocalDeviceStories((prev) => prev.filter((s) => s.id !== storyId));
    if (!uid) return;
    try {
      await deleteDoc(doc(db, 'stories', storyId));
      await deleteSharedMediaAsset(targetStory?.mediaRef || targetStory?.mediaUrl);
    } catch {
      // ignore if local only
    }
  };

  const unreadNotifsCount = notifications.filter((n) => !n.read).length;

  useEffect(() => {
    if (user?.id) {
      updateAppBadge(unreadNotifsCount);
    } else {
      updateAppBadge(0);
    }
  }, [user?.id, unreadNotifsCount]);

  if (fatalError) {
    throw fatalError;
  }

  return (
    <SocialContext.Provider
      value={{
        lang,
        setLang,
        theme,
        setTheme,
        user,
        firebaseAuthUser,
        authLoading,
        settings,
        updateUserProfile,
        updateUserSettings,
        exportRealUserDataBackup,
        allUsers,
        hasMoreUsers,
        loadingMoreUsers,
        loadMoreUsers,
        refreshUsersDirectory,
        followingIds,
        followerIds,
        friendRequests,
        friendsIds,
        incomingFriendRequests,
        outgoingFriendRequests,
        toggleFollowUser,
        sendFriendRequest,
        acceptFriendRequest,
        declineFriendRequest,
        removeFriend,
        incrementProfileView,
        posts,
        hasMorePosts,
        loadingMorePosts,
        loadMorePosts,
        postComments,
        hasMorePostComments,
        loadingPostComments,
        loadPostComments,
        loadMorePostComments,
        addPost,
        deletePost,
        toggleLikePost,
        addPostComment,
        incrementPostView,
        stories,
        setStories,
        addStories,
        markStorySeen,
        deleteStory,
        reels,
        hasMoreReels,
        loadingMoreReels,
        loadMoreReels,
        reelComments,
        hasMoreReelComments,
        loadingReelComments,
        loadReelComments,
        loadMoreReelComments,
        addReel,
        deleteReel,
        toggleLikeReel,
        incrementReelView,
        addReelComment,
        toggleLikeReelComment,
        toggleFollowReelAuthor,
        messages,
        hasMoreMessages,
        loadingMoreMessages,
        loadOlderMessages,
        sendEncryptedMessage,
        chatGroups,
        groupMessages,
        subscribeGroupMessages,
        createChatGroup,
        sendGroupMessage,
        deleteGroupMessage,
        updateChatGroupInfo,
        addGroupMember,
        removeGroupMember,
        toggleGroupAdmin,
        leaveChatGroup,
        deleteChatGroup,
        liveStreams,
        liveComments,
        subscribeLiveComments,
        createLiveStreamRecord,
        endLiveStreamRecord,
        addLiveComment,
        likeLiveStreamRecord,
        ensureMediaResolved,
        communities,
        hasMoreCommunities,
        loadingMoreCommunities,
        loadMoreCommunities,
        refreshCommunities,
        createCommunity,
        toggleJoinCommunity,
        notifications,
        setNotifications,
        unreadNotifsCount,
        isAppInBackground,
        notificationPermission,
        requestBackgroundNotifications,
        sendTestBackgroundNotification,
        isOffline,
        searchQuery,
        setSearchQuery,
        loginWithGoogleReal,
        sendPhoneSmsOtp,
        confirmPhoneSmsOtp,
        logout,
        reportContent,
      }}
    >
      <div className={theme === 'dark' ? 'dark' : ''} dir={lang === 'ar' ? 'rtl' : 'ltr'}>
        {children}
      </div>
    </SocialContext.Provider>
  );
};

export const useSocial = () => {
  const context = useContext(SocialContext);
  if (!context) {
    throw new Error('useSocial must be used within a SocialProvider');
  }
  return context;
};
