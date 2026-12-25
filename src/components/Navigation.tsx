import React from 'react';
import { useSocial } from '../context/SocialContext';
import { useRealtime } from '../context/RealtimeContext';
import { translations } from '../utils/translations';
import {
  Home,
  User,
  Film,
  Radio,
  MessageSquare,
  Users,
  Compass,
  BarChart3,
  Settings,
  PlusCircle,
  UserCheck,
} from 'lucide-react';
import { PWAInstallButton } from './PWAInstallButton';

export type NavigationTab =
  | 'feed'
  | 'profile'
  | 'reels'
  | 'live'
  | 'messages'
  | 'users'
  | 'communities'
  | 'explore'
  | 'analytics'
  | 'settings';

interface NavigationProps {
  currentTab: NavigationTab;
  onSelectTab: (tab: NavigationTab) => void;
  onOpenCreatePost: () => void;
}

export const Navigation: React.FC<NavigationProps> = ({
  currentTab,
  onSelectTab,
  onOpenCreatePost,
}) => {
  const { lang, incomingFriendRequests, liveStreams } = useSocial();
  const { liveRooms } = useRealtime();
  const t = translations[lang];

  const hasLiveNow = liveStreams.length > 0 || liveRooms.length > 0;
  const requestsCount = incomingFriendRequests.length;

  const navItems = [
    { id: 'feed' as NavigationTab, label: t.feed, icon: Home },
    { id: 'profile' as NavigationTab, label: t.profile, icon: User },
    { id: 'reels' as NavigationTab, label: t.reels, icon: Film },
    { id: 'live' as NavigationTab, label: t.live, icon: Radio, liveDot: hasLiveNow },
    { id: 'messages' as NavigationTab, label: t.messages, icon: MessageSquare },
    { id: 'users' as NavigationTab, label: t.friends, icon: UserCheck, badge: requestsCount },
    { id: 'communities' as NavigationTab, label: t.communities, icon: Users },
    { id: 'explore' as NavigationTab, label: t.explore, icon: Compass },
    { id: 'analytics' as NavigationTab, label: t.analytics, icon: BarChart3 },
    { id: 'settings' as NavigationTab, label: t.settings, icon: Settings },
  ];

  const mobileTabs = [
    { id: 'feed' as NavigationTab, label: t.feed, icon: Home },
    { id: 'reels' as NavigationTab, label: t.reels, icon: Film },
    { id: 'live' as NavigationTab, label: t.live, icon: Radio, liveDot: hasLiveNow },
    { id: 'messages' as NavigationTab, label: t.messages, icon: MessageSquare },
    { id: 'users' as NavigationTab, label: t.friends, icon: UserCheck, badge: requestsCount },
    { id: 'profile' as NavigationTab, label: 'صفحتي', icon: User },
  ];

  return (
    <>
      {/* Desktop & Tablet Sidebar */}
      <aside className="hidden md:flex flex-col w-64 shrink-0 p-4 border-e border-slate-200/80 dark:border-zinc-800/80 bg-white/80 dark:bg-black/95 backdrop-blur-sm sticky top-16 h-[calc(100vh-4rem)]">
        <div className="space-y-1.5 flex-1 overflow-y-auto scrollbar-none">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = currentTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => onSelectTab(item.id)}
                className={`w-full flex items-center justify-between gap-2 px-4 py-3 rounded-xl text-sm font-semibold transition-all whitespace-nowrap ${
                  isActive
                    ? 'bg-blue-600 text-white shadow-sm shadow-blue-600/20'
                    : 'text-slate-600 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-zinc-900'
                }`}
              >
                <span className="flex items-center gap-3.5 min-w-0">
                  <Icon
                    className={`w-5 h-5 shrink-0 ${
                      isActive ? 'text-white' : 'text-slate-500 dark:text-zinc-400'
                    }`}
                  />
                  <span className="truncate">{item.label}</span>
                </span>

                {item.badge && item.badge > 0 ? (
                  <span className="px-2 py-0.5 rounded-full bg-rose-500 text-white text-[10px] font-bold tabular-nums">
                    {item.badge}
                  </span>
                ) : item.liveDot ? (
                  <span className="w-2.5 h-2.5 rounded-full bg-rose-500 animate-ping shrink-0" />
                ) : null}
              </button>
            );
          })}
        </div>

        <div className="pt-3 border-t border-slate-200/80 dark:border-zinc-800/80">
          <PWAInstallButton variant="sidebar" />
        </div>

        <div className="pt-2">
          <button
            onClick={onOpenCreatePost}
            className="w-full flex items-center justify-center gap-2 py-3 px-4 bg-gradient-to-r from-blue-600 to-sky-600 hover:from-blue-700 hover:to-sky-700 text-white text-sm font-bold rounded-xl shadow-md shadow-blue-600/20 active:scale-[0.98] transition-all whitespace-nowrap"
          >
            <PlusCircle className="w-5 h-5 shrink-0" />
            <span className="truncate">{t.publish}</span>
          </button>
        </div>
      </aside>

      {/* Mobile Bottom Tab Bar */}
      <nav
        className={`md:hidden fixed bottom-0 left-0 right-0 z-40 h-16 px-1 flex items-center justify-around pb-safe transition-colors ${
          currentTab === 'reels'
            ? 'bg-black/95 backdrop-blur-xl border-t border-white/10 text-white'
            : 'bg-white/95 dark:bg-black/95 backdrop-blur-md border-t border-slate-200/80 dark:border-zinc-800/80'
        }`}
      >
        {mobileTabs.map((item) => {
          const Icon = item.icon;
          const isActive = currentTab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => onSelectTab(item.id)}
              className={`relative flex-1 min-w-0 flex flex-col items-center justify-center min-h-[48px] py-1 focus:outline-none transition-all ${
                currentTab === 'reels'
                  ? isActive
                    ? 'text-white'
                    : 'text-zinc-400 hover:text-zinc-200'
                  : isActive
                  ? 'text-blue-600 dark:text-blue-400'
                  : 'text-slate-500 dark:text-zinc-400'
              }`}
            >
              <div className="relative">
                <Icon
                  className={`w-5 h-5 transition-transform ${
                    isActive
                      ? currentTab === 'reels'
                        ? 'text-white scale-110'
                        : 'text-blue-600 dark:text-blue-400 scale-110'
                      : ''
                  }`}
                />
                {item.badge && item.badge > 0 ? (
                  <span className="absolute -top-1.5 -end-2 w-4 h-4 rounded-full bg-rose-500 text-white text-[9px] font-bold flex items-center justify-center tabular-nums">
                    {item.badge}
                  </span>
                ) : item.liveDot ? (
                  <span className="absolute -top-0.5 -end-1 w-2 h-2 rounded-full bg-rose-500 animate-ping" />
                ) : null}
              </div>
              <span
                className={`text-[10px] mt-1 font-medium truncate max-w-[58px] whitespace-nowrap ${
                  isActive ? 'font-bold' : ''
                }`}
              >
                {item.label}
              </span>
            </button>
          );
        })}
      </nav>
    </>
  );
};
