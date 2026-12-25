import React, { useState } from 'react';
import { useSocial } from '../context/SocialContext';
import { translations } from '../utils/translations';
import {
  Bell,
  Search,
  Sun,
  Moon,
  Globe,
  ShieldCheck,
  Smartphone,
  Settings,
  User,
  CheckCircle,
  WifiOff,
  LogOut,
  UserCheck,
} from 'lucide-react';
import { PWAInstallButton } from './PWAInstallButton';
import { ZipDownloadButton } from './ZipDownloadButton';
import { DEFAULT_AVATAR } from '../utils/defaultAssets';

interface HeaderProps {
  onOpenAuth: () => void;
  onOpenPhoneVerify: () => void;
  onOpenNotifs: () => void;
  onOpenProfile: () => void;
  onOpenSettings: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  onOpenPhoneVerify,
  onOpenNotifs,
  onOpenProfile,
  onOpenSettings,
}) => {
  const {
    lang,
    setLang,
    theme,
    setTheme,
    user,
    firebaseAuthUser,
    loginWithGoogleReal,
    logout,
    searchQuery,
    setSearchQuery,
    unreadNotifsCount,
    isOffline,
  } = useSocial();
  const t = translations[lang];
  const [showProfileMenu, setShowProfileMenu] = useState(false);

  return (
    <header className="sticky top-0 z-40 w-full bg-white/95 dark:bg-black/95 backdrop-blur-md border-b border-slate-200/80 dark:border-zinc-800/80 transition-colors">
      {isOffline && (
        <div className="bg-amber-500/10 border-b border-amber-500/20 px-4 py-1.5 text-xs text-amber-600 dark:text-amber-400 flex items-center justify-center gap-2 font-medium">
          <WifiOff className="w-3.5 h-3.5" />
          <span>{t.offlineBanner}</span>
        </div>
      )}

      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
        {/* Brand */}
        <div className="flex items-center gap-3 shrink-0">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-blue-600 to-sky-500 flex items-center justify-center text-white font-bold text-lg shadow-md shadow-blue-600/20">
            W
          </div>
          <span className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">
            {t.appName}
          </span>
        </div>

        {/* Search Bar */}
        <div className="hidden md:flex flex-1 max-w-md mx-4">
          <div className="relative w-full">
            <Search className="absolute top-1/2 -translate-y-1/2 start-3 w-4 h-4 text-slate-400 pointer-events-none" />
            <input
              type="text"
              dir="auto"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t.searchPlaceholder}
              className="w-full h-10 ps-9 pe-4 text-sm bg-slate-100 dark:bg-zinc-900 border-none rounded-xl text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/50 transition-all"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute top-1/2 -translate-y-1/2 end-3 text-xs text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                ✕
              </button>
            )}
          </div>
        </div>

        {/* Actions */}
        <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
          <ZipDownloadButton variant="header" />
          <PWAInstallButton variant="header" />

          <button
            onClick={() => setLang(lang === 'ar' ? 'en' : 'ar')}
            className="p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-zinc-900 rounded-lg transition-colors flex items-center gap-1.5 text-xs font-semibold"
            title={t.switchLanguage}
          >
            <Globe className="w-4 h-4" />
            <span className="hidden sm:inline">{lang === 'ar' ? 'EN' : 'عربي'}</span>
          </button>

          <button
            onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
            className="p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-zinc-900 rounded-lg transition-colors"
            title={theme === 'dark' ? t.lightMode : t.darkMode}
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>

          <button
            onClick={onOpenSettings}
            className="md:hidden p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-zinc-900 rounded-lg transition-colors"
            title={t.settings}
          >
            <Settings className="w-5 h-5" />
          </button>

          <button
            onClick={onOpenNotifs}
            className="relative p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-zinc-900 rounded-lg transition-colors"
            title={t.notifications}
          >
            <Bell className="w-5 h-5" />
            {unreadNotifsCount > 0 && (
              <span className="absolute top-1.5 end-1.5 w-4 h-4 rounded-full bg-rose-500 text-white text-[10px] font-bold flex items-center justify-center">
                {unreadNotifsCount}
              </span>
            )}
          </button>

          {user && !user.phoneVerified && (
            <button
              onClick={onOpenPhoneVerify}
              className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 rounded-lg hover:bg-amber-100 dark:hover:bg-amber-900/60 transition-colors whitespace-nowrap"
            >
              <Smartphone className="w-3.5 h-3.5" />
              <span>{t.phoneVerification}</span>
            </button>
          )}

          {user && firebaseAuthUser ? (
            <div className="relative">
              <button
                onClick={() => setShowProfileMenu(!showProfileMenu)}
                className="flex items-center gap-2 p-1 rounded-xl hover:bg-slate-100 dark:hover:bg-zinc-900 transition-colors"
              >
                <div className="relative">
                  <img
                    src={user.avatar || DEFAULT_AVATAR}
                    alt={user.name}
                    referrerPolicy="no-referrer"
                    onError={(e) => {
                      if (e.currentTarget.src !== DEFAULT_AVATAR) {
                        e.currentTarget.src = DEFAULT_AVATAR;
                      }
                    }}
                    className="w-8 h-8 rounded-full object-cover ring-2 ring-blue-500"
                  />
                  {user.isVerified && (
                    <CheckCircle className="w-3.5 h-3.5 text-blue-500 bg-white dark:bg-black rounded-full absolute -bottom-0.5 -end-0.5" />
                  )}
                </div>
                <span className="hidden lg:inline text-sm font-semibold text-slate-800 dark:text-slate-200">
                  {user.name}
                </span>
              </button>

              {showProfileMenu && (
                <div className="absolute end-0 mt-2 w-64 bg-white dark:bg-[#0d0d10] rounded-2xl shadow-xl border border-slate-200 dark:border-zinc-800 py-2 z-50">
                  <div className="px-4 py-3 border-b border-slate-100 dark:border-zinc-800">
                    <p className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                      <span>{user.name}</span>
                      {user.isVerified && <ShieldCheck className="w-4 h-4 text-blue-500" />}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate" dir="ltr">
                      {user.email || user.phoneNumber || user.handle}
                    </p>
                  </div>

                  <div className="px-2 py-1 space-y-0.5">
                    <button
                      onClick={() => {
                        setShowProfileMenu(false);
                        onOpenProfile();
                      }}
                      className="w-full flex items-center gap-2 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-zinc-900 rounded-lg"
                    >
                      <User className="w-4 h-4 text-blue-500" />
                      <span>{t.profile}</span>
                    </button>

                    <button
                      onClick={() => {
                        setShowProfileMenu(false);
                        onOpenSettings();
                      }}
                      className="w-full flex items-center gap-2 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-zinc-900 rounded-lg"
                    >
                      <Settings className="w-4 h-4 text-zinc-400" />
                      <span>{t.settings}</span>
                    </button>

                    <button
                      onClick={() => {
                        setShowProfileMenu(false);
                        onOpenPhoneVerify();
                      }}
                      className="w-full flex items-center justify-between px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-zinc-900 rounded-lg"
                    >
                      <span className="flex items-center gap-2">
                        <Smartphone className="w-4 h-4 text-emerald-500" />
                        <span>{user.phoneVerified ? t.phoneVerifiedBadge : t.phoneVerification}</span>
                      </span>
                      {user.phoneVerified && <CheckCircle className="w-4 h-4 text-emerald-500" />}
                    </button>

                    <button
                      onClick={() => {
                        setShowProfileMenu(false);
                        logout();
                      }}
                      className="w-full flex items-center gap-2 px-3 py-2 text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 rounded-lg mt-1"
                    >
                      <LogOut className="w-4 h-4" />
                      <span>{t.logout}</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <button
              onClick={() => {
                loginWithGoogleReal().catch(() => {});
              }}
              className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl shadow-sm flex items-center gap-2"
            >
              <UserCheck className="w-4 h-4" />
              <span>{t.googleAuth}</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
};
