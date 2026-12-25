import React, { useMemo } from 'react';
import { useSocial } from '../context/SocialContext';
import { translations } from '../utils/translations';
import { TrendingUp, Eye, Heart, Users, ArrowUpRight, BarChart3 } from 'lucide-react';

export const AnalyticsView: React.FC = () => {
  const { lang, user, posts, reels, friendsIds, followerIds } = useSocial();
  const t = translations[lang];

  const stats = useMemo(() => {
    const uid = user?.id || '';
    const myPosts = posts.filter((p) => p.author.id === uid);
    const myReels = reels.filter((r) => r.author.id === uid);

    const totalViews =
      (user?.viewsCount || 0) +
      myPosts.reduce((sum, p) => sum + (p.viewsCount || 0), 0) +
      myReels.reduce((sum, r) => sum + (r.viewsCount || 0), 0);

    const totalInteractions =
      myPosts.reduce((sum, p) => sum + p.likes + p.commentsCount + p.sharesCount, 0) +
      myReels.reduce((sum, r) => sum + r.likes + r.comments + r.shares, 0);

    const totalAudience = Math.max(user?.followersCount || 0, followerIds.length) + friendsIds.length;

    const engagementRate =
      totalViews > 0 ? Math.min(100, (totalInteractions / totalViews) * 100).toFixed(1) : '0.0';

    // Real view bars from user's latest posts & reels
    const recentItems = [
      ...myPosts.map((p) => ({
        label: p.content.slice(0, 14) || 'منشور',
        views: p.viewsCount || 0,
      })),
      ...myReels.map((r) => ({
        label: r.caption.slice(0, 14) || 'ريلز',
        views: r.viewsCount || 0,
      })),
    ].slice(0, 7);

    const maxBarViews = Math.max(1, ...recentItems.map((i) => i.views));

    // Real tag distribution from user's content
    const tagCounts = new Map<string, number>();
    [...myPosts, ...myReels].forEach((item) => {
      (item.tags || []).forEach((tag) => {
        tagCounts.set(tag, (tagCounts.get(tag) || 0) + 1);
      });
    });
    const totalTagOccurrences = Array.from(tagCounts.values()).reduce((a, b) => a + b, 0);
    const topTags = Array.from(tagCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([name, count]) => ({
        name: `#${name}`,
        count,
        percent: totalTagOccurrences > 0 ? Math.round((count / totalTagOccurrences) * 100) : 0,
      }));

    return {
      totalViews,
      totalInteractions,
      totalAudience,
      engagementRate,
      postsCount: myPosts.length + myReels.length,
      recentItems,
      maxBarViews,
      topTags,
    };
  }, [user, posts, reels, friendsIds.length, followerIds.length]);

  return (
    <div className="w-full max-w-5xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-slate-200 dark:border-zinc-800">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">{t.analyticsTitle}</h2>
          <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
            إحصاءات حقيقية وفعلية لمشاهدات صفحتك ومنشوراتك ومقاطع الريلز
          </p>
        </div>

        <div className="flex items-center gap-2 text-xs font-semibold text-slate-600 dark:text-zinc-300 bg-white dark:bg-[#0d0d10] border border-slate-200 dark:border-zinc-800 rounded-xl px-3 py-1.5">
          <BarChart3 className="w-3.5 h-3.5 text-blue-500" />
          <span className="tabular-nums">{stats.postsCount} منشورات وريلز</span>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-[#0d0d10] border border-slate-200 dark:border-zinc-800 rounded-2xl p-4 shadow-sm">
          <div className="flex items-center justify-between text-slate-500 dark:text-zinc-400 mb-2">
            <span className="text-xs font-medium">{t.yourViews}</span>
            <Eye className="w-4 h-4 text-blue-500" />
          </div>
          <div className="text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
            {stats.totalViews.toLocaleString()}
          </div>
          <div className="flex items-center gap-1 text-[11px] text-emerald-600 dark:text-emerald-400 font-bold mt-1">
            <ArrowUpRight className="w-3.5 h-3.5" />
            <span>مشاهدات صفحتك ومحتواك</span>
          </div>
        </div>

        <div className="bg-white dark:bg-[#0d0d10] border border-slate-200 dark:border-zinc-800 rounded-2xl p-4 shadow-sm">
          <div className="flex items-center justify-between text-slate-500 dark:text-zinc-400 mb-2">
            <span className="text-xs font-medium">{t.engagementRate}</span>
            <TrendingUp className="w-4 h-4 text-emerald-500" />
          </div>
          <div className="text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
            {stats.engagementRate}%
          </div>
          <div className="flex items-center gap-1 text-[11px] text-emerald-600 dark:text-emerald-400 font-bold mt-1">
            <ArrowUpRight className="w-3.5 h-3.5" />
            <span>نسبة التفاعل للمشاهدات</span>
          </div>
        </div>

        <div className="bg-white dark:bg-[#0d0d10] border border-slate-200 dark:border-zinc-800 rounded-2xl p-4 shadow-sm">
          <div className="flex items-center justify-between text-slate-500 dark:text-zinc-400 mb-2">
            <span className="text-xs font-medium">{t.activeAudience}</span>
            <Users className="w-4 h-4 text-violet-500" />
          </div>
          <div className="text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
            {stats.totalAudience.toLocaleString()}
          </div>
          <div className="flex items-center gap-1 text-[11px] text-emerald-600 dark:text-emerald-400 font-bold mt-1">
            <ArrowUpRight className="w-3.5 h-3.5" />
            <span>الأصدقاء والمتابعون</span>
          </div>
        </div>

        <div className="bg-white dark:bg-[#0d0d10] border border-slate-200 dark:border-zinc-800 rounded-2xl p-4 shadow-sm">
          <div className="flex items-center justify-between text-slate-500 dark:text-zinc-400 mb-2">
            <span className="text-xs font-medium">إجمالي التفاعلات</span>
            <Heart className="w-4 h-4 text-rose-500" />
          </div>
          <div className="text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
            {stats.totalInteractions.toLocaleString()}
          </div>
          <div className="flex items-center gap-1 text-[11px] text-emerald-600 dark:text-emerald-400 font-bold mt-1">
            <ArrowUpRight className="w-3.5 h-3.5" />
            <span>إعجابات وتعليقات ومشاركات</span>
          </div>
        </div>
      </div>

      {/* Real Content Performance & Real Tags */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white dark:bg-[#0d0d10] border border-slate-200 dark:border-zinc-800 rounded-2xl p-5 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              مشاهدات منشوراتك ومقاطعك الأخيرة
            </h3>
            <span className="text-xs text-blue-500 font-semibold">بيانات حقيقية</span>
          </div>

          {stats.recentItems.length > 0 ? (
            <div className="h-52 flex items-end justify-between gap-3 pt-6 px-2 border-b border-slate-100 dark:border-zinc-800">
              {stats.recentItems.map((item, idx) => {
                const heightPct = Math.max(10, Math.round((item.views / stats.maxBarViews) * 100));
                return (
                  <div key={idx} className="flex-1 flex flex-col items-center gap-2 min-w-0">
                    <span className="text-[10px] font-bold text-slate-500 dark:text-zinc-400 tabular-nums">
                      {item.views}
                    </span>
                    <div
                      style={{ height: `${heightPct}%` }}
                      className="w-full max-w-[38px] bg-blue-500 hover:bg-blue-600 rounded-t-lg transition-all"
                    />
                    <span className="text-[10px] text-slate-400 truncate max-w-full">
                      {item.label}
                    </span>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="h-44 flex items-center justify-center text-xs text-slate-400">
              انشر أول منشور أو ريلز لعرض مخطط المشاهدات الحقيقي هنا.
            </div>
          )}
        </div>

        <div className="bg-white dark:bg-[#0d0d10] border border-slate-200 dark:border-zinc-800 rounded-2xl p-5 shadow-sm space-y-4">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">{t.topInterests}</h3>

          {stats.topTags.length > 0 ? (
            <div className="space-y-3">
              {stats.topTags.map((cat, i) => (
                <div key={i} className="space-y-1">
                  <div className="flex justify-between text-xs text-slate-700 dark:text-slate-300">
                    <span>{cat.name}</span>
                    <span className="font-bold tabular-nums">{cat.percent}%</span>
                  </div>
                  <div className="h-2 w-full bg-slate-100 dark:bg-zinc-900 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-blue-600 rounded-full"
                      style={{ width: `${cat.percent}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-slate-400 py-6 text-center">
              لا توجد وسوم مستخدمة في منشوراتك بعد.
            </p>
          )}
        </div>
      </div>
    </div>
  );
};
