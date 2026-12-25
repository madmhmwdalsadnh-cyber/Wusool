import React, { useState, useMemo } from 'react';
import { useSocial, DirectoryUser } from '../context/SocialContext';
import { useRealtime, OnlinePeer } from '../context/RealtimeContext';
import { translations } from '../utils/translations';
import {
  Users,
  Search,
  MessageSquare,
  Phone,
  Video,
  CheckCircle,
  UserPlus,
  UserCheck,
  UserMinus,
  Sparkles,
  Check,
  X,
  Clock,
  Loader2,
} from 'lucide-react';

interface UsersDirectoryViewProps {
  onStartChatWithUser: (user: OnlinePeer) => void;
  onOpenProfile?: (userId: string) => void;
}

export const UsersDirectoryView: React.FC<UsersDirectoryViewProps> = ({
  onStartChatWithUser,
  onOpenProfile,
}) => {
  const {
    lang,
    user,
    allUsers,
    hasMoreUsers,
    loadingMoreUsers,
    loadMoreUsers,
    followingIds,
    followerIds,
    friendsIds,
    incomingFriendRequests,
    outgoingFriendRequests,
    toggleFollowUser,
    sendFriendRequest,
    acceptFriendRequest,
    declineFriendRequest,
    removeFriend,
  } = useSocial();
  const { onlineUsers, startCall } = useRealtime();
  const t = translations[lang];

  const [searchQuery, setSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState<
    'friends' | 'requests' | 'suggestions' | 'followers' | 'all'
  >('friends');

  const toOnlinePeer = (u: DirectoryUser): OnlinePeer => {
    const onlineMatch = onlineUsers.find((p) => p.userId === u.id);
    return {
      userId: u.id,
      name: u.name,
      handle: u.handle,
      avatar: u.avatar,
      socketId: onlineMatch?.socketId || '',
      isVerified: u.isVerified,
      phoneVerified: u.phoneVerified,
      interests: u.interests,
    };
  };

  const otherUsers = useMemo(
    () => allUsers.filter((u) => u.id !== user?.id),
    [allUsers, user?.id]
  );

  // Suggested friends ranked by shared interests + online activity, excluding current friends & pending
  const suggestedUsers = useMemo(() => {
    const myInterests = new Set((user?.interests || []).map((i) => i.toLowerCase()));
    const outgoingTargetIds = new Set(outgoingFriendRequests.map((r) => r.toId));
    const incomingSenderIds = new Set(incomingFriendRequests.map((r) => r.fromId));

    return otherUsers
      .filter(
        (u) =>
          !friendsIds.includes(u.id) &&
          !outgoingTargetIds.has(u.id) &&
          !incomingSenderIds.has(u.id)
      )
      .map((u) => {
        const shared = (u.interests || []).filter((it) => myInterests.has(it.toLowerCase()));
        const isOnline = onlineUsers.some((p) => p.userId === u.id);
        const score = shared.length * 20 + (isOnline ? 10 : 0) + (u.phoneVerified ? 5 : 0);
        return { user: u, shared, score };
      })
      .sort((a, b) => b.score - a.score);
  }, [
    otherUsers,
    user?.interests,
    friendsIds,
    outgoingFriendRequests,
    incomingFriendRequests,
    onlineUsers,
  ]);

  const filterBySearch = (u: DirectoryUser) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      u.name.toLowerCase().includes(q) ||
      u.handle.toLowerCase().includes(q) ||
      (u.interests || []).some((it) => it.toLowerCase().includes(q))
    );
  };

  const friendsList = otherUsers.filter((u) => friendsIds.includes(u.id) && filterBySearch(u));
  const followersAndFollowing = otherUsers.filter(
    (u) => (followerIds.includes(u.id) || followingIds.includes(u.id)) && filterBySearch(u)
  );
  const allFiltered = otherUsers.filter(filterBySearch);

  const renderUserCard = (target: DirectoryUser, sharedInterests?: string[]) => {
    const peer = toOnlinePeer(target);
    const isUserOnline = onlineUsers.some((p) => p.userId === target.id);
    const isFriend = friendsIds.includes(target.id);
    const isFollowing = followingIds.includes(target.id);
    const incoming = incomingFriendRequests.find((r) => r.fromId === target.id);
    const outgoing = outgoingFriendRequests.find((r) => r.toId === target.id);

    return (
      <div
        key={target.id}
        className="bg-white dark:bg-[#0d0d10] border border-slate-200/80 dark:border-zinc-800/80 rounded-2xl p-4 shadow-sm flex flex-col justify-between space-y-4"
      >
        <div className="flex items-start gap-3">
          <button
            type="button"
            onClick={() => onOpenProfile && onOpenProfile(target.id)}
            className="relative shrink-0"
          >
            <img
              src={target.avatar}
              alt={target.name}
              className="w-12 h-12 rounded-2xl object-cover ring-2 ring-slate-100 dark:ring-zinc-800"
            />
            {isUserOnline && (
              <span className="absolute -bottom-0.5 -end-0.5 w-3.5 h-3.5 bg-emerald-500 border-2 border-white dark:border-[#0d0d10] rounded-full" />
            )}
          </button>

          <div className="min-w-0 flex-1">
            <button
              type="button"
              onClick={() => onOpenProfile && onOpenProfile(target.id)}
              className="flex items-center gap-1.5 text-start hover:underline"
            >
              <h4 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                {target.name}
              </h4>
              {target.isVerified && <CheckCircle className="w-3.5 h-3.5 text-blue-500 shrink-0" />}
            </button>
            <p className="text-xs text-slate-400 truncate" dir="ltr">
              {target.handle}
            </p>

            {sharedInterests && sharedInterests.length > 0 && (
              <p className="text-[11px] text-emerald-500 font-semibold mt-1">
                اهتمامات مشتركة: {sharedInterests.join('، ')}
              </p>
            )}

            {target.interests && target.interests.length > 0 && (
              <div className="flex flex-wrap gap-1 mt-2">
                {target.interests.slice(0, 3).map((it, idx) => (
                  <span
                    key={idx}
                    className="text-[10px] bg-slate-100 dark:bg-zinc-900 text-slate-600 dark:text-zinc-300 px-2 py-0.5 rounded-lg"
                  >
                    #{it}
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Friend & Follow Row */}
        <div className="flex items-center gap-2">
          {isFriend ? (
            <button
              onClick={() => removeFriend(target.id)}
              className="flex-1 min-h-[38px] py-1.5 px-3 bg-emerald-500/15 hover:bg-rose-500/15 text-emerald-500 hover:text-rose-500 border border-emerald-500/30 hover:border-rose-500/30 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-colors"
            >
              <UserCheck className="w-3.5 h-3.5" />
              <span>{t.isFriend}</span>
            </button>
          ) : incoming ? (
            <button
              onClick={() => acceptFriendRequest(incoming.id)}
              className="flex-1 min-h-[38px] py-1.5 px-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5"
            >
              <Check className="w-3.5 h-3.5" />
              <span>{t.acceptFriend}</span>
            </button>
          ) : outgoing ? (
            <span className="flex-1 min-h-[38px] py-1.5 px-3 bg-zinc-900 text-zinc-400 border border-zinc-800 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5">
              <Clock className="w-3.5 h-3.5" />
              <span>{t.friendRequestSent}</span>
            </span>
          ) : (
            <button
              onClick={() =>
                sendFriendRequest({
                  id: target.id,
                  name: target.name,
                  handle: target.handle,
                  avatar: target.avatar,
                })
              }
              className="flex-1 min-h-[38px] py-1.5 px-3 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>{t.addFriend}</span>
            </button>
          )}

          <button
            onClick={() => toggleFollowUser(target.id)}
            className={`min-h-[38px] py-1.5 px-3 rounded-xl text-xs font-bold transition-colors ${
              isFollowing
                ? 'bg-slate-100 dark:bg-zinc-900 text-slate-700 dark:text-zinc-200 border border-zinc-700'
                : 'bg-slate-100 dark:bg-zinc-900 hover:bg-zinc-800 text-slate-700 dark:text-zinc-200'
            }`}
          >
            {isFollowing ? t.following : t.follow}
          </button>
        </div>

        {/* Message & Call Row */}
        <div className="flex items-center gap-2 pt-2 border-t border-slate-100 dark:border-zinc-800/80">
          <button
            onClick={() => onStartChatWithUser(peer)}
            className="flex-1 min-h-[38px] py-1.5 px-3 bg-slate-100 dark:bg-zinc-900 hover:bg-blue-600 hover:text-white text-slate-800 dark:text-zinc-200 text-xs font-bold rounded-xl transition-colors flex items-center justify-center gap-1.5"
          >
            <MessageSquare className="w-3.5 h-3.5" />
            <span>مراسلة</span>
          </button>

          <button
            onClick={() => startCall(peer, 'audio')}
            className="w-10 h-10 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-zinc-900 rounded-xl transition-colors"
            title={t.audioCall}
          >
            <Phone className="w-4 h-4 text-emerald-500" />
          </button>

          <button
            onClick={() => startCall(peer, 'video')}
            className="w-10 h-10 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-zinc-900 rounded-xl transition-colors"
            title={t.videoCall}
          >
            <Video className="w-4 h-4 text-blue-500" />
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="w-full max-w-5xl mx-auto space-y-6">
      <div className="bg-gradient-to-r from-zinc-950 via-[#0d0d10] to-black rounded-3xl p-6 sm:p-8 text-white shadow-lg border border-zinc-800/80">
        <div className="max-w-xl space-y-2">
          <div className="flex items-center gap-2 text-sky-300 text-xs font-semibold">
            <Users className="w-4 h-4" />
            <span>الأصدقاء والمتابعة والاقتراحات</span>
          </div>
          <h2 className="text-xl sm:text-2xl font-bold tracking-tight">
            أضف أصدقاءك وتابع من يشاركك نفس الاهتمامات
          </h2>
          <p className="text-xs sm:text-sm text-zinc-400 leading-relaxed">
            أرسل طلبات الصداقة، اقبل الطلبات الواردة، وتصفّح اقتراحات الصداقة المخصصة لك.
          </p>
        </div>
      </div>

      {/* Tabs + Search */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-white dark:bg-[#0d0d10] p-3 rounded-2xl border border-slate-200/80 dark:border-zinc-800/80">
        <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none">
          {[
            { id: 'friends', label: `أصدقائي (${friendsList.length})` },
            {
              id: 'requests',
              label: `الطلبات (${incomingFriendRequests.length})`,
            },
            { id: 'suggestions', label: 'اقتراحات الصداقة' },
            { id: 'followers', label: 'المتابَعة والمتابِعون' },
            { id: 'all', label: `جميع الأعضاء (${otherUsers.length})` },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              className={`min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-bold transition-colors whitespace-nowrap ${
                activeTab === tab.id
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-600 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-zinc-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full lg:w-64 shrink-0">
          <Search className="absolute top-1/2 -translate-y-1/2 start-3 w-4 h-4 text-slate-400" />
          <input
            type="text"
            dir="auto"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="بحث بالاسم أو الاهتمام..."
            className="w-full h-10 ps-9 pe-3 text-xs bg-slate-100 dark:bg-zinc-900 rounded-xl text-slate-900 dark:text-white border-none focus:outline-none focus:ring-2 focus:ring-blue-500/40"
          />
        </div>
      </div>

      {/* Requests Tab */}
      {activeTab === 'requests' && (
        <div className="space-y-4">
          <div className="bg-white dark:bg-[#0d0d10] border border-zinc-800/80 rounded-2xl p-4 space-y-3">
            <h3 className="text-xs font-bold text-slate-900 dark:text-white">
              طلبات صداقة واردة ({incomingFriendRequests.length})
            </h3>
            {incomingFriendRequests.length > 0 ? (
              <div className="space-y-3">
                {incomingFriendRequests.map((req) => (
                  <div
                    key={req.id}
                    className="flex flex-wrap items-center justify-between gap-3 p-3 bg-slate-50 dark:bg-zinc-950 rounded-xl border border-zinc-800/70"
                  >
                    <button
                      onClick={() => onOpenProfile && onOpenProfile(req.fromId)}
                      className="flex items-center gap-3 text-start"
                    >
                      <img
                        src={req.fromAvatar}
                        alt={req.fromName}
                        className="w-11 h-11 rounded-full object-cover"
                      />
                      <div>
                        <p className="text-xs font-bold text-slate-900 dark:text-white">
                          {req.fromName}
                        </p>
                        <p className="text-[11px] text-zinc-400" dir="ltr">
                          {req.fromHandle}
                        </p>
                      </div>
                    </button>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => acceptFriendRequest(req.id)}
                        className="min-h-[38px] px-4 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold flex items-center gap-1"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>{t.acceptFriend}</span>
                      </button>
                      <button
                        onClick={() => declineFriendRequest(req.id)}
                        className="min-h-[38px] px-3 py-1.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 rounded-xl text-xs font-bold flex items-center gap-1"
                      >
                        <X className="w-3.5 h-3.5" />
                        <span>{t.declineFriend}</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-zinc-500">لا توجد طلبات صداقة واردة حالياً.</p>
            )}
          </div>

          {outgoingFriendRequests.length > 0 && (
            <div className="bg-white dark:bg-[#0d0d10] border border-zinc-800/80 rounded-2xl p-4 space-y-3">
              <h3 className="text-xs font-bold text-slate-900 dark:text-white">
                طلبات أرسلتها ({outgoingFriendRequests.length})
              </h3>
              <div className="space-y-2.5">
                {outgoingFriendRequests.map((req) => (
                  <div
                    key={req.id}
                    className="flex items-center justify-between gap-3 p-3 bg-slate-50 dark:bg-zinc-950 rounded-xl"
                  >
                    <div className="flex items-center gap-3">
                      <img
                        src={req.toAvatar}
                        alt={req.toName}
                        className="w-10 h-10 rounded-full object-cover"
                      />
                      <div>
                        <p className="text-xs font-bold text-slate-900 dark:text-white">
                          {req.toName}
                        </p>
                        <p className="text-[11px] text-zinc-400">بانتظار الموافقة</p>
                      </div>
                    </div>
                    <button
                      onClick={() => declineFriendRequest(req.id)}
                      className="px-3 py-1.5 bg-zinc-800 text-zinc-300 rounded-xl text-xs font-bold"
                    >
                      إلغاء الطلب
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Friends / Suggestions / Followers / All Grids */}
      {activeTab === 'friends' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {friendsList.length > 0 ? (
            friendsList.map((u) => renderUserCard(u))
          ) : (
            <div className="col-span-full py-12 text-center bg-white dark:bg-[#0d0d10] rounded-3xl border border-zinc-800/80 space-y-3">
              <Users className="w-8 h-8 text-zinc-500 mx-auto" />
              <p className="text-xs text-zinc-400">
                لا يوجد أصدقاء مضافون بعد. انتقل إلى اقتراحات الصداقة أو جميع الأعضاء لإضافة أصدقائك.
              </p>
              <button
                onClick={() => setActiveTab('suggestions')}
                className="px-4 py-2 bg-blue-600 text-white rounded-xl text-xs font-bold"
              >
                عرض اقتراحات الصداقة
              </button>
            </div>
          )}
        </div>
      )}

      {activeTab === 'suggestions' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {suggestedUsers.length > 0 ? (
            suggestedUsers
              .filter(({ user: u }) => filterBySearch(u))
              .map(({ user: u, shared }) => renderUserCard(u, shared))
          ) : (
            <div className="col-span-full py-12 text-center bg-white dark:bg-[#0d0d10] rounded-3xl border border-zinc-800/80 space-y-2">
              <Sparkles className="w-8 h-8 text-blue-500 mx-auto" />
              <p className="text-xs text-zinc-400">
                لا توجد اقتراحات جديدة حالياً. كل الأعضاء المتاحين إما أصدقاؤك بالفعل أو تم إرسال طلب لهم.
              </p>
            </div>
          )}
        </div>
      )}

      {activeTab === 'followers' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {followersAndFollowing.length > 0 ? (
            followersAndFollowing.map((u) => renderUserCard(u))
          ) : (
            <div className="col-span-full py-12 text-center bg-white dark:bg-[#0d0d10] rounded-3xl border border-zinc-800/80 text-xs text-zinc-400">
              لا توجد متابعات حتى الآن.
            </div>
          )}
        </div>
      )}

      {activeTab === 'all' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {allFiltered.length > 0 ? (
            allFiltered.map((u) => renderUserCard(u))
          ) : (
            <div className="col-span-full py-12 text-center bg-white dark:bg-[#0d0d10] rounded-3xl border border-zinc-800/80 text-xs text-zinc-400">
              لا يوجد أعضاء يطابقون بحثك.
            </div>
          )}
        </div>
      )}

      {activeTab !== 'requests' && hasMoreUsers && (
        <div className="flex justify-center pt-2">
          <button
            type="button"
            onClick={loadMoreUsers}
            disabled={loadingMoreUsers}
            className="px-6 py-2.5 bg-white dark:bg-[#0d0d10] hover:bg-slate-50 dark:hover:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-2xl text-xs font-bold text-blue-600 dark:text-blue-400 shadow-sm disabled:opacity-50 flex items-center gap-2"
          >
            {loadingMoreUsers && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>{loadingMoreUsers ? 'جاري التحميل...' : 'عرض المزيد من الأعضاء'}</span>
          </button>
        </div>
      )}
    </div>
  );
};
