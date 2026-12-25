import React, { useMemo } from 'react';
import { useSocial } from '../context/SocialContext';
import { useRealtime } from '../context/RealtimeContext';
import { translations } from '../utils/translations';
import { Sparkles, UserPlus, Check, Users, MessageSquare, Clock } from 'lucide-react';

interface AIRecommendationsWidgetProps {
  onStartChat?: (friend: any) => void;
  onOpenProfile?: (userId: string) => void;
}

export const AIRecommendationsWidget: React.FC<AIRecommendationsWidgetProps> = ({
  onStartChat,
  onOpenProfile,
}) => {
  const {
    lang,
    user,
    allUsers,
    followingIds,
    friendsIds,
    outgoingFriendRequests,
    toggleFollowUser,
    sendFriendRequest,
  } = useSocial();
  const { onlineUsers } = useRealtime();
  const t = translations[lang];

  const suggestions = useMemo(() => {
    const myInterests = new Set((user?.interests || []).map((i) => i.toLowerCase()));
    const outgoingTargetIds = new Set(outgoingFriendRequests.map((r) => r.toId));

    return allUsers
      .filter((u) => u.id !== user?.id && !friendsIds.includes(u.id))
      .map((u) => {
        const shared = (u.interests || []).filter((it) => myInterests.has(it.toLowerCase()));
        const isOnline = onlineUsers.some((p) => p.userId === u.id);
        const matchScore = Math.min(99, 60 + shared.length * 15 + (isOnline ? 10 : 0));
        return {
          ...u,
          sharedInterests: shared,
          matchScore,
          isOnline,
          isRequestSent: outgoingTargetIds.has(u.id),
        };
      })
      .sort((a, b) => b.matchScore - a.matchScore)
      .slice(0, 6);
  }, [allUsers, user?.id, user?.interests, friendsIds, outgoingFriendRequests, onlineUsers]);

  return (
    <div className="w-full bg-white dark:bg-[#0d0d10] border border-slate-200/80 dark:border-zinc-800/80 rounded-2xl p-4 shadow-sm mb-6">
      <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-zinc-800">
        <div className="flex items-center gap-2">
          <div className="p-1.5 rounded-lg bg-blue-50 dark:bg-blue-500/10 text-blue-600 dark:text-blue-400">
            <Sparkles className="w-4 h-4" />
          </div>
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            {t.suggestedFriends}
          </h3>
        </div>
      </div>

      <div className="divide-y divide-slate-100 dark:divide-zinc-800/60 mt-2">
        {suggestions.length > 0 ? (
          suggestions.map((friend) => {
            const isFollowing = followingIds.includes(friend.id);
            return (
              <div key={friend.id} className="py-3 flex items-start justify-between gap-2.5">
                <button
                  type="button"
                  onClick={() => onOpenProfile && onOpenProfile(friend.id)}
                  className="flex items-start gap-2.5 min-w-0 text-start"
                >
                  <div className="relative shrink-0">
                    <img
                      src={friend.avatar}
                      alt={friend.name}
                      className="w-10 h-10 rounded-full object-cover ring-1 ring-slate-200 dark:ring-zinc-700"
                    />
                    {friend.isOnline && (
                      <span className="absolute bottom-0 end-0 w-2.5 h-2.5 bg-emerald-500 border-2 border-white dark:border-[#0d0d10] rounded-full" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-900 dark:text-white leading-tight truncate">
                      {friend.name}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mb-1 truncate" dir="ltr">
                      {friend.handle}
                    </p>
                    <div className="flex items-center gap-1.5 text-[11px]">
                      <span className="text-emerald-600 dark:text-emerald-400 font-bold tabular-nums">
                        {friend.matchScore}% توافق
                      </span>
                      {friend.sharedInterests.length > 0 && (
                        <>
                          <span>·</span>
                          <span className="text-slate-500 dark:text-slate-400 truncate max-w-[110px]">
                            {friend.sharedInterests.join('، ')}
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                </button>

                <div className="flex items-center gap-1 shrink-0">
                  {onStartChat && (
                    <button
                      onClick={() =>
                        onStartChat({
                          userId: friend.id,
                          name: friend.name,
                          handle: friend.handle,
                          avatar: friend.avatar,
                          socketId: '',
                          isVerified: friend.isVerified,
                          phoneVerified: friend.phoneVerified,
                          interests: friend.interests,
                        })
                      }
                      className="p-2 bg-slate-100 hover:bg-blue-50 dark:bg-zinc-900 dark:hover:bg-blue-500/15 text-slate-600 dark:text-zinc-300 hover:text-blue-600 rounded-xl transition-colors"
                      title="مراسلة خاصة"
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                    </button>
                  )}

                  {friend.isRequestSent ? (
                    <span className="text-[11px] px-2.5 py-1.5 rounded-xl bg-zinc-900 text-zinc-400 font-bold flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      <span>أُرسل</span>
                    </span>
                  ) : (
                    <button
                      onClick={() =>
                        sendFriendRequest({
                          id: friend.id,
                          name: friend.name,
                          handle: friend.handle,
                          avatar: friend.avatar,
                        })
                      }
                      className="text-[11px] px-2.5 py-1.5 rounded-xl font-bold bg-blue-600 hover:bg-blue-700 text-white shadow-sm flex items-center gap-1"
                    >
                      <UserPlus className="w-3 h-3" />
                      <span>إضافة</span>
                    </button>
                  )}

                  <button
                    onClick={() => toggleFollowUser(friend.id)}
                    className={`p-2 rounded-xl text-xs font-bold transition-colors ${
                      isFollowing
                        ? 'bg-emerald-500/15 text-emerald-500'
                        : 'bg-slate-100 dark:bg-zinc-900 text-slate-500 hover:text-blue-500'
                    }`}
                    title={isFollowing ? t.following : t.follow}
                  >
                    {isFollowing ? <Check className="w-3.5 h-3.5" /> : <Users className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>
            );
          })
        ) : (
          <div className="py-5 text-center text-xs text-slate-500 dark:text-zinc-400">
            <Users className="w-5 h-5 mx-auto text-slate-400 mb-1" />
            <p>لا توجد اقتراحات جديدة حالياً.</p>
          </div>
        )}
      </div>
    </div>
  );
};
