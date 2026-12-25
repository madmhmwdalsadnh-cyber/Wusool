import React, { useState, useMemo, useEffect, useRef } from 'react';
import { useSocial } from '../context/SocialContext';
import { useRealtime, OnlinePeer } from '../context/RealtimeContext';
import { translations } from '../utils/translations';
import { CreatePostCard } from './CreatePostCard';
import { PostCard } from './PostCard';
import {
  Eye,
  Users,
  UserPlus,
  UserCheck,
  Check,
  CheckCircle,
  Smartphone,
  Edit3,
  Camera,
  MessageSquare,
  Phone,
  Video,
  Settings,
  Film,
  FileText,
  X,
  ArrowRight,
  UserMinus,
  Clock,
} from 'lucide-react';

interface ProfileViewProps {
  viewedUserId?: string | null;
  onSelectUserId?: (userId: string | null) => void;
  onStartChatWithUser: (peer: OnlinePeer) => void;
  onOpenReport: (postId: string) => void;
  onOpenSettings?: () => void;
  onOpenPhoneVerify?: () => void;
}

import { DEFAULT_AVATAR, DEFAULT_COVER } from '../utils/defaultAssets';

function compressImageToDataUrl(file: File, maxDim: number): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', 0.82));
      };
      img.onerror = () => reject(new Error('Invalid image'));
      img.src = String(reader.result);
    };
    reader.onerror = () => reject(new Error('Failed reading file'));
    reader.readAsDataURL(file);
  });
}

export const ProfileView: React.FC<ProfileViewProps> = ({
  viewedUserId,
  onSelectUserId,
  onStartChatWithUser,
  onOpenReport,
  onOpenSettings,
  onOpenPhoneVerify,
}) => {
  const {
    lang,
    user,
    allUsers,
    posts,
    reels,
    followingIds,
    followerIds,
    friendsIds,
    incomingFriendRequests,
    outgoingFriendRequests,
    updateUserProfile,
    toggleFollowUser,
    sendFriendRequest,
    acceptFriendRequest,
    removeFriend,
    incrementProfileView,
  } = useSocial();
  const { onlineUsers, startCall } = useRealtime();
  const t = translations[lang];

  const isOwnProfile = !viewedUserId || viewedUserId === user?.id;

  const targetProfile = useMemo(() => {
    if (isOwnProfile) return user;
    return allUsers.find((u) => u.id === viewedUserId) || null;
  }, [isOwnProfile, user, allUsers, viewedUserId]);

  const [activeSubTab, setActiveSubTab] = useState<'posts' | 'reels' | 'network'>('posts');
  const [showEditModal, setShowEditModal] = useState(false);

  // Edit profile form states
  const [editName, setEditName] = useState('');
  const [editHandle, setEditHandle] = useState('');
  const [editBio, setEditBio] = useState('');
  const [editInterests, setEditInterests] = useState('');
  const [editAvatar, setEditAvatar] = useState('');
  const [editCover, setEditCover] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const avatarFileRef = useRef<HTMLInputElement | null>(null);
  const coverFileRef = useRef<HTMLInputElement | null>(null);

  // Increment real profile view when viewing someone else's personal profile
  useEffect(() => {
    if (!isOwnProfile && targetProfile?.id) {
      incrementProfileView(targetProfile.id);
    }
  }, [isOwnProfile, targetProfile?.id, incrementProfileView]);

  const openEditProfile = () => {
    if (!user) return;
    setEditName(user.name);
    setEditHandle(user.handle);
    setEditBio(user.bio || '');
    setEditInterests((user.interests || []).join('، '));
    setEditAvatar(user.avatar);
    setEditCover(user.coverImage || DEFAULT_COVER);
    setShowEditModal(true);
  };

  const handleImagePick = async (
    e: React.ChangeEvent<HTMLInputElement>,
    kind: 'avatar' | 'cover'
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressImageToDataUrl(file, kind === 'avatar' ? 400 : 1000);
      if (kind === 'avatar') setEditAvatar(dataUrl);
      else setEditCover(dataUrl);
    } catch {
      // ignore invalid image
    }
  };

  const handleSaveProfile = async () => {
    if (!editName.trim()) return;
    setIsSaving(true);
    const parsedInterests = editInterests
      .split(/[,،]+/)
      .map((s) => s.trim())
      .filter(Boolean);

    await updateUserProfile({
      name: editName,
      handle: editHandle.startsWith('@') ? editHandle : `@${editHandle}`,
      bio: editBio,
      interests: parsedInterests,
      avatar: editAvatar,
      coverImage: editCover,
    });
    setIsSaving(false);
    setShowEditModal(false);
  };

  if (!targetProfile) {
    return (
      <div className="w-full max-w-4xl mx-auto bg-white dark:bg-[#0d0d10] border border-zinc-800 rounded-3xl p-10 text-center space-y-3">
        <p className="text-sm font-bold text-slate-900 dark:text-white">
          تعذر العثور على هذا الحساب الشخصي
        </p>
        {onSelectUserId && (
          <button
            onClick={() => onSelectUserId(null)}
            className="px-4 py-2 bg-blue-600 text-white rounded-xl text-xs font-bold"
          >
            العودة إلى صفحتي الشخصية
          </button>
        )}
      </div>
    );
  }

  const profilePosts = posts.filter((p) => p.author.id === targetProfile.id);
  const profileReels = reels.filter((r) => r.author.id === targetProfile.id);

  // Real aggregated views across profile + posts + reels
  const totalRealViews =
    (targetProfile.viewsCount || 0) +
    profilePosts.reduce((sum, p) => sum + (p.viewsCount || 0), 0) +
    profileReels.reduce((sum, r) => sum + (r.viewsCount || 0), 0);

  const isFollowing = followingIds.includes(targetProfile.id);
  const isFriend = friendsIds.includes(targetProfile.id);
  const incomingReq = incomingFriendRequests.find((r) => r.fromId === targetProfile.id);
  const outgoingReq = outgoingFriendRequests.find((r) => r.toId === targetProfile.id);
  const isPeerOnline = onlineUsers.some((p) => p.userId === targetProfile.id);

  const peerObj: OnlinePeer = {
    userId: targetProfile.id,
    name: targetProfile.name,
    handle: targetProfile.handle,
    avatar: targetProfile.avatar,
    socketId: '',
    isVerified: targetProfile.isVerified,
    phoneVerified: targetProfile.phoneVerified,
    interests: targetProfile.interests || [],
  };

  const myFriendsList = allUsers.filter((u) => friendsIds.includes(u.id));
  const myFollowingList = allUsers.filter((u) => followingIds.includes(u.id));
  const myFollowersList = allUsers.filter((u) => followerIds.includes(u.id));

  return (
    <div className="w-full max-w-4xl mx-auto space-y-6">
      {/* Return to own profile button when viewing someone else */}
      {!isOwnProfile && onSelectUserId && (
        <button
          onClick={() => onSelectUserId(null)}
          className="inline-flex items-center gap-2 text-xs font-bold text-slate-600 dark:text-zinc-300 hover:text-blue-500 transition-colors"
        >
          <ArrowRight className="w-4 h-4 rtl:rotate-180" />
          <span>العودة إلى صفحتي الشخصية</span>
        </button>
      )}

      {/* Profile Header Card */}
      <div className="bg-white dark:bg-[#0d0d10] border border-slate-200/80 dark:border-zinc-800/80 rounded-3xl overflow-hidden shadow-sm">
        {/* Cover Banner */}
        <div className="h-40 sm:h-52 w-full relative bg-zinc-900">
          <img
            src={targetProfile.coverImage || DEFAULT_COVER}
            alt={targetProfile.name}
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent" />
          {isOwnProfile && (
            <button
              onClick={openEditProfile}
              className="absolute top-3 end-3 px-3 py-1.5 bg-black/65 hover:bg-black/85 backdrop-blur-md text-white rounded-xl text-xs font-bold flex items-center gap-1.5 border border-white/15"
            >
              <Camera className="w-3.5 h-3.5" />
              <span>تعديل الغلاف والصورة</span>
            </button>
          )}
        </div>

        <div className="px-5 pb-6">
          {/* Avatar & Action Buttons Row */}
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 -mt-12 relative z-10">
            <div className="relative w-24 h-24 shrink-0">
              <img
                src={targetProfile.avatar || DEFAULT_AVATAR}
                alt={targetProfile.name}
                className="w-24 h-24 rounded-full object-cover ring-4 ring-white dark:ring-[#0d0d10] bg-zinc-900 shadow-xl"
              />
              {isPeerOnline && !isOwnProfile && (
                <span className="absolute bottom-1 end-1 w-4 h-4 bg-emerald-500 border-2 border-white dark:border-[#0d0d10] rounded-full" />
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {isOwnProfile ? (
                <>
                  <button
                    onClick={openEditProfile}
                    className="min-h-[42px] px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-sm"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>{t.editProfile}</span>
                  </button>
                  {!targetProfile.phoneVerified && onOpenPhoneVerify && (
                    <button
                      onClick={onOpenPhoneVerify}
                      className="min-h-[42px] px-3.5 py-2 bg-amber-500/15 hover:bg-amber-500/25 text-amber-600 dark:text-amber-400 border border-amber-500/30 rounded-xl text-xs font-bold flex items-center gap-1.5"
                    >
                      <Smartphone className="w-3.5 h-3.5" />
                      <span>توثيق SMS</span>
                    </button>
                  )}
                  {onOpenSettings && (
                    <button
                      onClick={onOpenSettings}
                      className="min-h-[42px] px-3.5 py-2 bg-slate-100 dark:bg-zinc-900 hover:bg-slate-200 dark:hover:bg-zinc-800 text-slate-700 dark:text-zinc-200 rounded-xl text-xs font-bold flex items-center gap-1.5"
                    >
                      <Settings className="w-3.5 h-3.5" />
                      <span>{t.settings}</span>
                    </button>
                  )}
                </>
              ) : (
                <>
                  {/* Follow Toggle */}
                  <button
                    onClick={() => toggleFollowUser(targetProfile.id)}
                    className={`min-h-[42px] px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors ${
                      isFollowing
                        ? 'bg-slate-100 dark:bg-zinc-900 text-slate-800 dark:text-white border border-zinc-700'
                        : 'bg-blue-600 hover:bg-blue-700 text-white'
                    }`}
                  >
                    {isFollowing ? <Check className="w-3.5 h-3.5" /> : <UserPlus className="w-3.5 h-3.5" />}
                    <span>{isFollowing ? t.following : t.follow}</span>
                  </button>

                  {/* Friend Request / Accept / Friend Status */}
                  {isFriend ? (
                    <button
                      onClick={() => removeFriend(targetProfile.id)}
                      className="min-h-[42px] px-3.5 py-2 bg-emerald-500/15 hover:bg-rose-500/15 text-emerald-500 hover:text-rose-500 border border-emerald-500/30 hover:border-rose-500/30 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors"
                      title={t.removeFriend}
                    >
                      <UserCheck className="w-3.5 h-3.5" />
                      <span>{t.isFriend}</span>
                    </button>
                  ) : incomingReq ? (
                    <button
                      onClick={() => acceptFriendRequest(incomingReq.id)}
                      className="min-h-[42px] px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>{t.acceptFriend}</span>
                    </button>
                  ) : outgoingReq ? (
                    <span className="min-h-[42px] px-3.5 py-2 bg-zinc-900 text-zinc-400 border border-zinc-800 rounded-xl text-xs font-bold flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5" />
                      <span>{t.friendRequestSent}</span>
                    </span>
                  ) : (
                    <button
                      onClick={() =>
                        sendFriendRequest({
                          id: targetProfile.id,
                          name: targetProfile.name,
                          handle: targetProfile.handle,
                          avatar: targetProfile.avatar,
                        })
                      }
                      className="min-h-[42px] px-4 py-2 bg-slate-100 dark:bg-zinc-900 hover:bg-blue-50 dark:hover:bg-blue-500/15 text-slate-800 dark:text-white rounded-xl text-xs font-bold flex items-center gap-1.5 border border-slate-200 dark:border-zinc-800"
                    >
                      <UserPlus className="w-3.5 h-3.5 text-blue-500" />
                      <span>{t.addFriend}</span>
                    </button>
                  )}

                  <button
                    onClick={() => onStartChatWithUser(peerObj)}
                    className="min-h-[42px] px-3.5 py-2 bg-slate-100 dark:bg-zinc-900 hover:bg-zinc-800 text-slate-800 dark:text-white rounded-xl text-xs font-bold flex items-center gap-1.5"
                  >
                    <MessageSquare className="w-3.5 h-3.5 text-blue-500" />
                    <span>مراسلة</span>
                  </button>

                  <button
                    onClick={() => startCall(peerObj, 'audio')}
                    className="w-10 h-10 flex items-center justify-center bg-slate-100 dark:bg-zinc-900 hover:bg-zinc-800 rounded-xl"
                    title={t.audioCall}
                  >
                    <Phone className="w-4 h-4 text-emerald-500" />
                  </button>

                  <button
                    onClick={() => startCall(peerObj, 'video')}
                    className="w-10 h-10 flex items-center justify-center bg-slate-100 dark:bg-zinc-900 hover:bg-zinc-800 rounded-xl"
                    title={t.videoCall}
                  >
                    <Video className="w-4 h-4 text-blue-500" />
                  </button>
                </>
              )}
            </div>
          </div>

          {/* Identity Info */}
          <div className="mt-4 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-xl font-extrabold text-slate-900 dark:text-white">
                {targetProfile.name}
              </h2>
              {targetProfile.isVerified && (
                <CheckCircle className="w-4 h-4 text-blue-500 shrink-0" />
              )}
              {targetProfile.phoneVerified && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-emerald-500/15 text-emerald-500 text-[10px] font-bold rounded-full border border-emerald-500/25">
                  <Smartphone className="w-3 h-3" />
                  <span>{t.phoneVerifiedBadge}</span>
                </span>
              )}
            </div>

            <p className="text-xs text-slate-500 dark:text-zinc-400" dir="ltr">
              {targetProfile.handle}
            </p>

            {targetProfile.bio ? (
              <p dir="auto" className="text-xs sm:text-sm text-slate-700 dark:text-zinc-300 leading-relaxed max-w-2xl">
                {targetProfile.bio}
              </p>
            ) : isOwnProfile ? (
              <button
                onClick={openEditProfile}
                className="text-xs text-blue-500 hover:underline"
              >
                + أضف نبذة تعريفية عنك في صفحتك الشخصية
              </button>
            ) : null}

            {targetProfile.interests && targetProfile.interests.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {targetProfile.interests.map((interest, idx) => (
                  <span
                    key={idx}
                    className="text-[11px] bg-slate-100 dark:bg-zinc-900 text-slate-700 dark:text-zinc-300 px-2.5 py-1 rounded-lg border border-slate-200/80 dark:border-zinc-800"
                  >
                    #{interest}
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Real Stats Strip including مشاهداتك */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 mt-5 pt-5 border-t border-slate-100 dark:border-zinc-800">
            <div className="bg-slate-50 dark:bg-zinc-950 rounded-2xl p-3 border border-slate-200/60 dark:border-zinc-800/80">
              <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-zinc-400">
                <Eye className="w-3.5 h-3.5 text-blue-500" />
                <span>{isOwnProfile ? t.yourViews : t.viewsCount}</span>
              </div>
              <div className="text-lg font-extrabold text-slate-900 dark:text-white tabular-nums mt-1">
                {totalRealViews.toLocaleString()}
              </div>
            </div>

            <div className="bg-slate-50 dark:bg-zinc-950 rounded-2xl p-3 border border-slate-200/60 dark:border-zinc-800/80">
              <div className="text-[11px] text-slate-500 dark:text-zinc-400">{t.friends}</div>
              <div className="text-lg font-extrabold text-slate-900 dark:text-white tabular-nums mt-1">
                {(isOwnProfile ? friendsIds.length : targetProfile.friendsCount || 0).toLocaleString()}
              </div>
            </div>

            <div className="bg-slate-50 dark:bg-zinc-950 rounded-2xl p-3 border border-slate-200/60 dark:border-zinc-800/80">
              <div className="text-[11px] text-slate-500 dark:text-zinc-400">{t.followersLabel}</div>
              <div className="text-lg font-extrabold text-slate-900 dark:text-white tabular-nums mt-1">
                {(isOwnProfile
                  ? Math.max(followerIds.length, targetProfile.followersCount || 0)
                  : targetProfile.followersCount || 0
                ).toLocaleString()}
              </div>
            </div>

            <div className="bg-slate-50 dark:bg-zinc-950 rounded-2xl p-3 border border-slate-200/60 dark:border-zinc-800/80">
              <div className="text-[11px] text-slate-500 dark:text-zinc-400">{t.followingLabel}</div>
              <div className="text-lg font-extrabold text-slate-900 dark:text-white tabular-nums mt-1">
                {(isOwnProfile
                  ? Math.max(followingIds.length, targetProfile.followingCount || 0)
                  : targetProfile.followingCount || 0
                ).toLocaleString()}
              </div>
            </div>

            <div className="col-span-2 sm:col-span-1 bg-slate-50 dark:bg-zinc-950 rounded-2xl p-3 border border-slate-200/60 dark:border-zinc-800/80">
              <div className="text-[11px] text-slate-500 dark:text-zinc-400">{t.postsLabel}</div>
              <div className="text-lg font-extrabold text-slate-900 dark:text-white tabular-nums mt-1">
                {profilePosts.length.toLocaleString()}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Composer directly on Personal Profile */}
      {isOwnProfile && <CreatePostCard />}

      {/* Sub-Tabs */}
      <div className="flex items-center gap-2 bg-white dark:bg-[#0d0d10] p-2 rounded-2xl border border-slate-200/80 dark:border-zinc-800/80">
        <button
          onClick={() => setActiveSubTab('posts')}
          className={`flex-1 min-h-[42px] px-3 py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-colors ${
            activeSubTab === 'posts'
              ? 'bg-blue-600 text-white'
              : 'text-slate-600 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-zinc-900'
          }`}
        >
          <FileText className="w-4 h-4" />
          <span>المنشورات ({profilePosts.length})</span>
        </button>

        <button
          onClick={() => setActiveSubTab('reels')}
          className={`flex-1 min-h-[42px] px-3 py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-colors ${
            activeSubTab === 'reels'
              ? 'bg-blue-600 text-white'
              : 'text-slate-600 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-zinc-900'
          }`}
        >
          <Film className="w-4 h-4" />
          <span>الريلز ({profileReels.length})</span>
        </button>

        {isOwnProfile && (
          <button
            onClick={() => setActiveSubTab('network')}
            className={`flex-1 min-h-[42px] px-3 py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-colors ${
              activeSubTab === 'network'
                ? 'bg-blue-600 text-white'
                : 'text-slate-600 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-zinc-900'
            }`}
          >
            <Users className="w-4 h-4" />
            <span>الأصدقاء والمتابعون</span>
          </button>
        )}
      </div>

      {/* Tab Content */}
      {activeSubTab === 'posts' && (
        <div className="space-y-4">
          {profilePosts.length > 0 ? (
            profilePosts.map((post) => (
              <PostCard
                key={post.id}
                post={post}
                onOpenReport={onOpenReport}
                onStartChat={onStartChatWithUser}
                onOpenProfile={(id) => onSelectUserId && onSelectUserId(id)}
              />
            ))
          ) : (
            <div className="bg-white dark:bg-[#0d0d10] border border-slate-200/80 dark:border-zinc-800/80 rounded-3xl p-10 text-center text-xs text-slate-500 dark:text-zinc-400">
              لا توجد منشورات في هذه الصفحة الشخصية حتى الآن.
            </div>
          )}
        </div>
      )}

      {activeSubTab === 'reels' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
          {profileReels.length > 0 ? (
            profileReels.map((reel) => (
              <div
                key={reel.id}
                className="bg-black border border-zinc-800 rounded-2xl overflow-hidden aspect-[9/14] relative group"
              >
                {reel.videoUrl ? (
                  <video
                    src={reel.videoUrl}
                    controls
                    controlsList="nodownload noplaybackrate"
                    disablePictureInPicture
                    onContextMenu={(e) => e.preventDefault()}
                    playsInline
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center gap-2 text-xs text-zinc-400 p-4 text-center">
                    <span>{reel.mediaRef ? 'جاري تحميل الفيديو...' : reel.caption}</span>
                  </div>
                )}
                <div className="p-2.5 bg-black/75 text-white text-xs flex items-center justify-between">
                  <span className="truncate">{reel.caption}</span>
                  <span className="flex items-center gap-1 text-[11px] text-zinc-300 tabular-nums shrink-0 ms-2">
                    <Eye className="w-3.5 h-3.5 text-blue-400" />
                    {reel.viewsCount || 0}
                  </span>
                </div>
              </div>
            ))
          ) : (
            <div className="col-span-full bg-white dark:bg-[#0d0d10] border border-slate-200/80 dark:border-zinc-800/80 rounded-3xl p-10 text-center text-xs text-slate-500 dark:text-zinc-400">
              لم يتم نشر مقاطع ريلز في هذا الحساب بعد.
            </div>
          )}
        </div>
      )}

      {activeSubTab === 'network' && isOwnProfile && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Confirmed Friends */}
          <div className="bg-white dark:bg-[#0d0d10] border border-slate-200/80 dark:border-zinc-800/80 rounded-2xl p-4 space-y-3">
            <h4 className="text-xs font-bold text-slate-900 dark:text-white flex items-center justify-between">
              <span>أصدقائي ({myFriendsList.length})</span>
            </h4>
            {myFriendsList.length > 0 ? (
              <div className="space-y-2.5">
                {myFriendsList.map((f) => (
                  <div key={f.id} className="flex items-center justify-between gap-2">
                    <button
                      onClick={() => onSelectUserId && onSelectUserId(f.id)}
                      className="flex items-center gap-2.5 min-w-0 text-start"
                    >
                      <img src={f.avatar} alt={f.name} className="w-9 h-9 rounded-full object-cover" />
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-slate-900 dark:text-white truncate">{f.name}</p>
                        <p className="text-[11px] text-zinc-400 truncate">{f.handle}</p>
                      </div>
                    </button>
                    <button
                      onClick={() => removeFriend(f.id)}
                      className="p-2 text-rose-500 hover:bg-rose-500/10 rounded-xl text-xs"
                      title={t.removeFriend}
                    >
                      <UserMinus className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-zinc-500">لم تقم بإضافة أصدقاء بعد.</p>
            )}
          </div>

          {/* Followers & Following */}
          <div className="bg-white dark:bg-[#0d0d10] border border-slate-200/80 dark:border-zinc-800/80 rounded-2xl p-4 space-y-3">
            <h4 className="text-xs font-bold text-slate-900 dark:text-white">
              من تتابعهم ({myFollowingList.length}) · من يتابعونك ({myFollowersList.length})
            </h4>
            {myFollowingList.length > 0 ? (
              <div className="space-y-2.5">
                {myFollowingList.map((f) => (
                  <div key={f.id} className="flex items-center justify-between gap-2">
                    <button
                      onClick={() => onSelectUserId && onSelectUserId(f.id)}
                      className="flex items-center gap-2.5 min-w-0 text-start"
                    >
                      <img src={f.avatar} alt={f.name} className="w-9 h-9 rounded-full object-cover" />
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-slate-900 dark:text-white truncate">{f.name}</p>
                        <p className="text-[11px] text-zinc-400 truncate">{f.handle}</p>
                      </div>
                    </button>
                    <button
                      onClick={() => toggleFollowUser(f.id)}
                      className="px-2.5 py-1 bg-zinc-900 text-zinc-300 rounded-lg text-[11px] font-semibold"
                    >
                      إلغاء المتابعة
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-zinc-500">لا تتابع أحداً حتى الآن.</p>
            )}
          </div>
        </div>
      )}

      {/* Edit Personal Profile Modal */}
      {showEditModal && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white dark:bg-[#0d0d10] border border-slate-200 dark:border-zinc-800 rounded-3xl p-6 w-full max-w-lg shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-zinc-800">
              <h3 className="font-bold text-slate-900 dark:text-white">{t.editProfile}</h3>
              <button onClick={() => setShowEditModal(false)} className="text-slate-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>

            <input
              ref={avatarFileRef}
              type="file"
              accept="image/*"
              onChange={(e) => handleImagePick(e, 'avatar')}
              className="hidden"
            />
            <input
              ref={coverFileRef}
              type="file"
              accept="image/*"
              onChange={(e) => handleImagePick(e, 'cover')}
              className="hidden"
            />

            {/* Cover + Avatar Picker Preview */}
            <div className="relative rounded-2xl overflow-hidden border border-zinc-800">
              <img src={editCover} alt="cover" className="w-full h-28 object-cover" />
              <button
                type="button"
                onClick={() => coverFileRef.current?.click()}
                className="absolute top-2 end-2 px-2.5 py-1 bg-black/75 text-white rounded-lg text-[11px] font-bold flex items-center gap-1"
              >
                <Camera className="w-3.5 h-3.5" />
                <span>تغيير الغلاف</span>
              </button>
              <div className="p-3 bg-zinc-950 flex items-center gap-3">
                <img
                  src={editAvatar}
                  alt="avatar"
                  className="w-14 h-14 rounded-full object-cover ring-2 ring-blue-500"
                />
                <button
                  type="button"
                  onClick={() => avatarFileRef.current?.click()}
                  className="px-3 py-1.5 bg-zinc-800 hover:bg-zinc-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5"
                >
                  <Camera className="w-3.5 h-3.5" />
                  <span>تغيير الصورة الشخصية</span>
                </button>
              </div>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-zinc-400 mb-1">
                  الاسم الكامل
                </label>
                <input
                  type="text"
                  dir="auto"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full h-10 px-3 bg-slate-100 dark:bg-zinc-900 rounded-xl text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/40"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-zinc-400 mb-1">
                  المعرّف (@handle)
                </label>
                <input
                  type="text"
                  dir="ltr"
                  value={editHandle}
                  onChange={(e) => setEditHandle(e.target.value)}
                  className="w-full h-10 px-3 bg-slate-100 dark:bg-zinc-900 rounded-xl text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/40"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-zinc-400 mb-1">
                  النبذة التعريفية
                </label>
                <textarea
                  dir="auto"
                  rows={3}
                  value={editBio}
                  onChange={(e) => setEditBio(e.target.value)}
                  placeholder="اكتب نبذة قصيرة عنك..."
                  className="w-full p-3 bg-slate-100 dark:bg-zinc-900 rounded-xl text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/40"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-zinc-400 mb-1">
                  الاهتمامات (مفصولة بفاصلة لاقتراح الأصدقاء)
                </label>
                <input
                  type="text"
                  dir="auto"
                  value={editInterests}
                  onChange={(e) => setEditInterests(e.target.value)}
                  placeholder="تقنية، تصميم، تصوير، ريادة"
                  className="w-full h-10 px-3 bg-slate-100 dark:bg-zinc-900 rounded-xl text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/40"
                />
              </div>
            </div>

            <div className="flex gap-2 pt-2">
              <button
                onClick={() => setShowEditModal(false)}
                className="flex-1 py-2.5 bg-slate-100 dark:bg-zinc-900 text-slate-700 dark:text-zinc-300 rounded-xl text-xs font-bold"
              >
                {t.cancel}
              </button>
              <button
                onClick={handleSaveProfile}
                disabled={isSaving || !editName.trim()}
                className="flex-1 py-2.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-40 text-white rounded-xl text-xs font-bold"
              >
                {isSaving ? 'جاري الحفظ...' : 'حفظ التغييرات'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
