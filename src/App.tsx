import React, { useState, useMemo } from 'react';
import { SocialProvider, useSocial } from './context/SocialContext';
import { RealtimeProvider } from './context/RealtimeContext';
import { LiveCallOverlay } from './components/LiveCallOverlay';
import { MandatoryAuthScreen } from './components/MandatoryAuthScreen';
import { Header } from './components/Header';
import { Navigation, NavigationTab } from './components/Navigation';
import { StoriesBar } from './components/StoriesBar';
import { CreatePostCard } from './components/CreatePostCard';
import { PostCard } from './components/PostCard';
import { AIRecommendationsWidget } from './components/AIRecommendationsWidget';
import { ReelsView } from './components/ReelsView';
import { LiveStreamsView } from './components/LiveStreamsView';
import { EncryptedChatView } from './components/EncryptedChatView';
import { UsersDirectoryView } from './components/UsersDirectoryView';
import { CommunitiesView } from './components/CommunitiesView';
import { ProfileView } from './components/ProfileView';
import { SettingsView } from './components/SettingsView';
import { AnalyticsView } from './components/AnalyticsView';
import { AppModals } from './components/AppModals';
import { PWAInstallButton } from './components/PWAInstallButton';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Shield, TrendingUp, Loader2 } from 'lucide-react';

const MainAppContent: React.FC = () => {
  const {
    posts,
    hasMorePosts,
    loadingMorePosts,
    loadMorePosts,
    reels,
    searchQuery,
    setSearchQuery,
    user,
    authLoading,
  } = useSocial();

  const [currentTab, setCurrentTab] = useState<NavigationTab>('feed');
  const [selectedChatContact, setSelectedChatContact] = useState<any>(null);
  const [viewedProfileId, setViewedProfileId] = useState<string | null>(null);

  const [reportModal, setReportModal] = useState<{ open: boolean; targetId: string } | null>(null);
  const [phoneModalOpen, setPhoneModalOpen] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [notifsModalOpen, setNotifsModalOpen] = useState(false);

  const handleStartChatWithUser = (targetUser: any) => {
    setSelectedChatContact(targetUser);
    setCurrentTab('messages');
  };

  const handleOpenProfile = (userId: string) => {
    setViewedProfileId(userId === user?.id ? null : userId);
    setCurrentTab('profile');
  };

  // Real dynamic hashtags aggregated from actual published posts and reels
  const trendingHashtags = useMemo(() => {
    const counts = new Map<string, number>();
    [...posts, ...reels].forEach((item) => {
      (item.tags || []).forEach((tag) => {
        const clean = tag.replace(/^#/, '').trim();
        if (clean) counts.set(clean, (counts.get(clean) || 0) + 1);
      });
    });
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 12)
      .map(([tag, count]) => ({ tag, count }));
  }, [posts, reels]);

  if (authLoading) {
    return (
      <div className="min-h-screen bg-black flex flex-col items-center justify-center p-4 text-white">
        <div className="w-12 h-12 rounded-2xl bg-blue-600 animate-pulse flex items-center justify-center text-xl font-bold shadow-xl shadow-blue-600/30">
          W
        </div>
        <p className="text-xs text-zinc-400 mt-4 font-semibold">جاري الاتصال والتحقق من الحساب...</p>
      </div>
    );
  }

  if (!user) {
    return <MandatoryAuthScreen />;
  }

  const filteredPosts = posts.filter(
    (p) =>
      p.content.toLowerCase().includes(searchQuery.toLowerCase()) ||
      p.author.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      p.tags.some((tag) => tag.toLowerCase().includes(searchQuery.toLowerCase()))
  );

  const isEdgeToEdgeTab = currentTab === 'reels' || currentTab === 'messages';

  return (
    <div className="min-h-screen bg-[#f4f6f9] dark:bg-black text-slate-900 dark:text-slate-100 transition-colors">
      <div className={currentTab === 'reels' ? 'hidden md:block' : 'block'}>
        <Header
          onOpenAuth={() => setAuthModalOpen(true)}
          onOpenPhoneVerify={() => setPhoneModalOpen(true)}
          onOpenNotifs={() => setNotifsModalOpen(true)}
          onOpenProfile={() => {
            setViewedProfileId(null);
            setCurrentTab('profile');
          }}
          onOpenSettings={() => setCurrentTab('settings')}
        />
      </div>

      <div
        className={`${
          isEdgeToEdgeTab
            ? 'w-full max-w-full mx-auto flex flex-col md:flex-row pb-16 md:pb-0'
            : 'max-w-7xl mx-auto flex flex-col md:flex-row pb-20 md:pb-8'
        }`}
      >
        <Navigation
          currentTab={currentTab}
          onSelectTab={(tab) => {
            if (tab === 'profile') setViewedProfileId(null);
            setCurrentTab(tab);
          }}
          onOpenCreatePost={() => setCurrentTab('feed')}
        />

        <main
          className={`flex-1 min-w-0 ${
            isEdgeToEdgeTab ? 'p-0 max-w-full' : 'p-4 sm:p-6 max-w-4xl'
          }`}
        >
          {currentTab === 'feed' && (
            <div>
              <div className="md:hidden -mx-4 sm:mx-0 mb-3">
                <PWAInstallButton variant="banner" />
              </div>

              <StoriesBar />
              <CreatePostCard />

              <div className="space-y-4">
                {filteredPosts.length > 0 ? (
                  filteredPosts.map((post) => (
                    <PostCard
                      key={post.id}
                      post={post}
                      onOpenReport={(id) => setReportModal({ open: true, targetId: id })}
                      onStartChat={handleStartChatWithUser}
                      onOpenProfile={handleOpenProfile}
                    />
                  ))
                ) : (
                  <div className="text-center py-12 bg-white dark:bg-[#0d0d10] rounded-2xl border border-slate-200/80 dark:border-zinc-800/80">
                    <p className="text-slate-500 dark:text-zinc-400 text-sm">
                      لا توجد منشورات تطابق بحثك حالياً. انشر أول منشور لك!
                    </p>
                  </div>
                )}

                {hasMorePosts && (
                  <div className="pt-2 flex justify-center">
                    <button
                      type="button"
                      onClick={loadMorePosts}
                      disabled={loadingMorePosts}
                      className="px-6 py-2.5 bg-white dark:bg-[#0d0d10] hover:bg-slate-50 dark:hover:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-2xl text-xs font-bold text-blue-600 dark:text-blue-400 shadow-sm disabled:opacity-50 flex items-center gap-2"
                    >
                      {loadingMorePosts && <Loader2 className="w-4 h-4 animate-spin" />}
                      <span>{loadingMorePosts ? 'جاري التحميل...' : 'تحميل المزيد من المنشورات'}</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          {currentTab === 'profile' && (
            <ProfileView
              viewedUserId={viewedProfileId}
              onSelectUserId={(uid) => setViewedProfileId(uid)}
              onStartChatWithUser={handleStartChatWithUser}
              onOpenReport={(id) => setReportModal({ open: true, targetId: id })}
              onOpenSettings={() => setCurrentTab('settings')}
              onOpenPhoneVerify={() => setPhoneModalOpen(true)}
            />
          )}

          {currentTab === 'reels' && (
            <div className="w-full h-full">
              <ReelsView
                onOpenReport={(id) => setReportModal({ open: true, targetId: id })}
                onOpenProfile={handleOpenProfile}
              />
            </div>
          )}

          {currentTab === 'live' && <LiveStreamsView />}

          {currentTab === 'messages' && (
            <EncryptedChatView
              initialContact={selectedChatContact}
              onGoToFriends={() => setCurrentTab('users')}
              onOpenProfile={handleOpenProfile}
            />
          )}

          {currentTab === 'users' && (
            <UsersDirectoryView
              onStartChatWithUser={handleStartChatWithUser}
              onOpenProfile={handleOpenProfile}
            />
          )}

          {currentTab === 'communities' && <CommunitiesView />}

          {currentTab === 'explore' && (
            <div className="space-y-6">
              <div className="bg-white dark:bg-[#0d0d10] border border-slate-200/80 dark:border-zinc-800/80 rounded-3xl p-6 shadow-sm">
                <div className="flex items-center gap-2 mb-4">
                  <TrendingUp className="w-5 h-5 text-blue-600 dark:text-blue-400" />
                  <h3 className="font-bold text-base text-slate-900 dark:text-white">
                    الوسوم النشطة من منشورات الأعضاء
                  </h3>
                </div>
                {trendingHashtags.length > 0 ? (
                  <div className="flex flex-wrap gap-2.5">
                    {trendingHashtags.map((item) => (
                      <button
                        key={item.tag}
                        onClick={() => {
                          setSearchQuery(item.tag);
                          setCurrentTab('feed');
                        }}
                        className="px-3 py-1.5 bg-slate-100 dark:bg-zinc-900 text-slate-700 dark:text-zinc-300 rounded-xl text-xs font-semibold hover:bg-blue-50 dark:hover:bg-blue-500/10 hover:text-blue-600 dark:hover:text-blue-400 transition-colors"
                      >
                        #{item.tag} ({item.count})
                      </button>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-slate-400">
                    ستظهر الوسوم المتداولة تلقائياً هنا بمجرد نشر منشورات أو مقاطع ريلز تحتوي على وسوم.
                  </p>
                )}
              </div>

              <AIRecommendationsWidget
                onStartChat={handleStartChatWithUser}
                onOpenProfile={handleOpenProfile}
              />

              <div className="space-y-4">
                <h4 className="font-bold text-sm text-slate-700 dark:text-slate-300">
                  أحدث المنشورات
                </h4>
                {posts.map((post) => (
                  <PostCard
                    key={post.id}
                    post={post}
                    onOpenReport={(id) => setReportModal({ open: true, targetId: id })}
                    onStartChat={handleStartChatWithUser}
                    onOpenProfile={handleOpenProfile}
                  />
                ))}
                {hasMorePosts && (
                  <div className="pt-2 flex justify-center">
                    <button
                      type="button"
                      onClick={loadMorePosts}
                      disabled={loadingMorePosts}
                      className="px-6 py-2.5 bg-white dark:bg-[#0d0d10] hover:bg-slate-50 dark:hover:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-2xl text-xs font-bold text-blue-600 dark:text-blue-400 shadow-sm disabled:opacity-50 flex items-center gap-2"
                    >
                      {loadingMorePosts && <Loader2 className="w-4 h-4 animate-spin" />}
                      <span>{loadingMorePosts ? 'جاري التحميل...' : 'تحميل المزيد من المنشورات'}</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          {currentTab === 'analytics' && <AnalyticsView />}

          {currentTab === 'settings' && (
            <SettingsView
              onOpenProfile={() => {
                setViewedProfileId(null);
                setCurrentTab('profile');
              }}
              onOpenPhoneVerify={() => setPhoneModalOpen(true)}
            />
          )}
        </main>

        {currentTab === 'feed' && (
          <aside className="hidden lg:block w-80 shrink-0 p-4 space-y-4">
            <AIRecommendationsWidget
              onStartChat={handleStartChatWithUser}
              onOpenProfile={handleOpenProfile}
            />

            <div className="bg-white dark:bg-[#0d0d10] border border-slate-200/80 dark:border-zinc-800/80 rounded-2xl p-4 shadow-sm text-xs text-slate-600 dark:text-zinc-400 space-y-2">
              <div className="flex items-center gap-2 font-bold text-slate-900 dark:text-white">
                <Shield className="w-4 h-4 text-blue-500" />
                <span>تواصل حقيقي ومباشر</span>
              </div>
              <p className="leading-relaxed text-[11px]">
                جميع الحسابات والمحادثات والمكالمات والبثوث المباشرة تعمل ببيانات حقيقية وموثقة برسائل SMS أو Google.
              </p>
            </div>
          </aside>
        )}
      </div>

      <AppModals
        reportModal={reportModal}
        onCloseReport={() => setReportModal(null)}
        phoneModalOpen={phoneModalOpen}
        onClosePhoneModal={() => setPhoneModalOpen(false)}
        authModalOpen={authModalOpen}
        onCloseAuthModal={() => setAuthModalOpen(false)}
        notifsModalOpen={notifsModalOpen}
        onCloseNotifsModal={() => setNotifsModalOpen(false)}
      />

      <LiveCallOverlay />
    </div>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <SocialProvider>
        <RealtimeProvider>
          <MainAppContent />
        </RealtimeProvider>
      </SocialProvider>
    </ErrorBoundary>
  );
}
