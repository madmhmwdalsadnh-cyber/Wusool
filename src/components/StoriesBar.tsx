import React, { useState, useRef, useEffect, ChangeEvent, useMemo } from 'react';
import { useSocial, Story } from '../context/SocialContext';
import { translations } from '../utils/translations';
import { DEFAULT_AVATAR } from '../utils/defaultAssets';
import {
  Plus,
  X,
  Upload,
  Image as ImageIcon,
  Video as VideoIcon,
  Play,
  Pause,
  Volume2,
  VolumeX,
  ChevronLeft,
  ChevronRight,
  Trash2,
  CheckCircle2,
  Clock,
  Sparkles,
  Layers,
  Film,
  Eye,
  Loader2,
  AlertCircle,
} from 'lucide-react';

interface QueuedMediaItem {
  id: string;
  url: string;
  blob: Blob;
  type: 'image' | 'video';
  file: File;
  caption: string;
}

interface UserStoryGroup {
  authorId: string;
  authorName: string;
  authorAvatar: string;
  isCurrentUser: boolean;
  stories: Story[];
  hasUnseen: boolean;
  totalDuration?: number;
}

export const StoriesBar: React.FC = () => {
  const { lang, stories, user, addStories, markStorySeen, deleteStory, ensureMediaResolved } =
    useSocial();
  const t = translations[lang];

  // Viewer State
  // activeGroupIdx: which author's story group is open
  const [activeGroupIdx, setActiveGroupIdx] = useState<number | null>(null);
  // activeSlideIdx: which slide inside the active group is playing
  const [activeSlideIdx, setActiveSlideIdx] = useState<number>(0);
  const [isViewerPaused, setIsViewerPaused] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [storyProgress, setStoryProgress] = useState(0); // 0 to 100
  // Continuous mode: treat ALL stories across all users as one single uninterrupted story
  const [continuousAllMode, setContinuousAllMode] = useState(false);

  // Device Media Upload Modal State
  const [showQueueModal, setShowQueueModal] = useState(false);
  const [queuedItems, setQueuedItems] = useState<QueuedMediaItem[]>([]);
  const [previewIdx, setPreviewIdx] = useState(0);
  const [isPublishing, setIsPublishing] = useState(false);
  const [publishProgress, setPublishProgress] = useState(0);
  const [publishError, setPublishError] = useState<string | null>(null);
  const [publishSuccessMessage, setPublishSuccessMessage] = useState<string | null>(null);
  const [confirmDeleteSlideId, setConfirmDeleteSlideId] = useState<string | null>(null);
  const [isDeletingSlide, setIsDeletingSlide] = useState(false);

  // Hidden File Input
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const videoPlayerRef = useRef<HTMLVideoElement | null>(null);
  const progressTimerRef = useRef<any>(null);

  // 1. Group ALL stories into single unified stories per author
  // This guarantees "all stories of a person are consolidated in ONE single story"
  const storyGroups: UserStoryGroup[] = useMemo(() => {
    const groupsMap = new Map<string, UserStoryGroup>();

    stories.forEach((story) => {
      const authorId = story.author.id;
      const isCurrentUser = !!(user && authorId === user.id);

      if (!groupsMap.has(authorId)) {
        groupsMap.set(authorId, {
          authorId,
          authorName: isCurrentUser ? (user?.name || 'أنت') : story.author.name,
          authorAvatar: isCurrentUser ? (user?.avatar || story.author.avatar) : story.author.avatar,
          isCurrentUser,
          stories: [],
          hasUnseen: false,
        });
      }

      const grp = groupsMap.get(authorId)!;
      grp.stories.push(story);
      if (!story.seen) {
        grp.hasUnseen = true;
      }
    });

    const result = Array.from(groupsMap.values());

    // Sort: Current user group first if it exists, then others with unseen first
    return result.sort((a, b) => {
      if (a.isCurrentUser) return -1;
      if (b.isCurrentUser) return 1;
      if (a.hasUnseen && !b.hasUnseen) return -1;
      if (!a.hasUnseen && b.hasUnseen) return 1;
      return 0;
    });
  }, [stories, user]);

  // Current user's unified story group (if exists)
  const currentUserGroup = useMemo(
    () => storyGroups.find((g) => g.isCurrentUser) || null,
    [storyGroups]
  );

  // Other users' unified story groups
  const otherStoryGroups = useMemo(
    () => storyGroups.filter((g) => !g.isCurrentUser),
    [storyGroups]
  );

  // Active Story Group & Active Story Item
  const activeGroup = activeGroupIdx !== null ? storyGroups[activeGroupIdx] : null;
  const currentStoryItem =
    activeGroup && activeGroup.stories[activeSlideIdx]
      ? activeGroup.stories[activeSlideIdx]
      : null;

  // Flattened all stories for continuous playback
  const allStoriesFlat = useMemo(() => {
    return storyGroups.flatMap((g) => g.stories);
  }, [storyGroups]);

  // Trigger device file picker
  const triggerDeviceFilePicker = () => {
    if (fileInputRef.current) {
      fileInputRef.current.click();
    }
  };

  // Handle media files selected from device
  const handleDeviceFilesSelected = (e: ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    const newItems: QueuedMediaItem[] = [];

    Array.from(files).forEach((file) => {
      const isVideo = file.type.startsWith('video');
      const isImage = file.type.startsWith('image');
      if (isImage || isVideo) {
        const objectUrl = URL.createObjectURL(file);
        newItems.push({
          id: `media_${Date.now()}_${Math.random().toString(36).substring(5)}`,
          url: objectUrl,
          blob: file,
          type: isVideo ? 'video' : 'image',
          file,
          caption: '',
        });
      }
    });

    if (newItems.length > 0) {
      setPublishError(null);
      setQueuedItems((prev) => {
        const updated = [...prev, ...newItems];
        if (prev.length === 0) setPreviewIdx(0);
        return updated;
      });
      setShowQueueModal(true);
    }

    // Reset input so re-selecting same files triggers change
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  // Remove single item from staged queue
  const handleRemoveQueuedItem = (id: string) => {
    setPublishError(null);
    setQueuedItems((prev) => {
      const filtered = prev.filter((item) => item.id !== id);
      if (previewIdx >= filtered.length) {
        setPreviewIdx(Math.max(0, filtered.length - 1));
      }
      return filtered;
    });
  };

  // Update caption for a queued item
  const handleUpdateCaption = (id: string, text: string) => {
    setQueuedItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, caption: text } : item))
    );
  };

  // Publish all queued media into the user's unified story (synced across all users via Firestore)
  const handlePublishAllQueuedStories = async () => {
    if (queuedItems.length === 0 || !user || isPublishing) return;
    setIsPublishing(true);
    setPublishProgress(5);
    setPublishError(null);

    try {
      const count = queuedItems.length;
      await addStories(
        queuedItems.map((item) => ({
          blob: item.blob,
          mediaType: item.type,
          caption: item.caption.trim() || undefined,
        })),
        (pct) => setPublishProgress(pct)
      );

      setPublishSuccessMessage(
        `تم نشر ${count} ${count === 1 ? 'مشهد' : 'مشاهد'} في قصتك لجميع المستخدمين بنجاح!`
      );
      setTimeout(() => setPublishSuccessMessage(null), 4500);

      // Reset modal
      setQueuedItems([]);
      setShowQueueModal(false);
      setPublishProgress(0);
    } catch (err: any) {
      setPublishError(
        err?.message || 'تعذر نشر القصة الآن، تأكد من الاتصال وحجم الفيديو ثم حاول مجدداً.'
      );
    } finally {
      setIsPublishing(false);
    }
  };

  // Delete a specific slide from story after inline confirmation
  const handleConfirmDeleteSlide = async (storyId: string) => {
    if (isDeletingSlide) return;
    setIsDeletingSlide(true);
    try {
      await deleteStory(storyId);
      setConfirmDeleteSlideId(null);
      if (activeGroup) {
        if (activeGroup.stories.length <= 1) {
          setActiveGroupIdx(null);
          setActiveSlideIdx(0);
        } else if (activeSlideIdx >= activeGroup.stories.length - 1) {
          setActiveSlideIdx(Math.max(0, activeSlideIdx - 1));
          setStoryProgress(0);
        } else {
          setStoryProgress(0);
        }
      }
    } finally {
      setIsDeletingSlide(false);
    }
  };

  // Open viewer for a specific group
  const handleOpenGroup = (groupIdx: number) => {
    setActiveGroupIdx(groupIdx);
    setActiveSlideIdx(0);
    setStoryProgress(0);
  };

  // Open viewer for all stories continuously
  const handleOpenAllInOneStory = () => {
    if (storyGroups.length === 0) return;
    setActiveGroupIdx(0);
    setActiveSlideIdx(0);
    setStoryProgress(0);
    setContinuousAllMode(true);
  };

  // Navigate to Next Slide / Next Group
  const handleNextSlide = () => {
    if (!activeGroup) return;

    if (activeSlideIdx < activeGroup.stories.length - 1) {
      // Advance to next slide inside this unified story
      setActiveSlideIdx(activeSlideIdx + 1);
      setStoryProgress(0);
    } else {
      // Completed all slides of this user's story
      if (activeGroupIdx !== null && activeGroupIdx < storyGroups.length - 1) {
        // Move seamlessly to the next author's story
        setActiveGroupIdx(activeGroupIdx + 1);
        setActiveSlideIdx(0);
        setStoryProgress(0);
      } else {
        // Done with all stories
        setActiveGroupIdx(null);
        setActiveSlideIdx(0);
        setStoryProgress(0);
        setContinuousAllMode(false);
      }
    }
  };

  // Navigate to Previous Slide / Previous Group
  const handlePrevSlide = () => {
    if (!activeGroup) return;

    if (activeSlideIdx > 0) {
      // Go back to previous slide in this story
      setActiveSlideIdx(activeSlideIdx - 1);
      setStoryProgress(0);
    } else {
      // At the first slide of this group, go to previous group if available
      if (activeGroupIdx !== null && activeGroupIdx > 0) {
        const prevGroup = storyGroups[activeGroupIdx - 1];
        setActiveGroupIdx(activeGroupIdx - 1);
        setActiveSlideIdx(Math.max(0, prevGroup.stories.length - 1));
        setStoryProgress(0);
      }
    }
  };

  // Mark viewed slide as seen in Firestore and resolve chunked video media on demand
  useEffect(() => {
    if (activeGroupIdx !== null && currentStoryItem?.id) {
      markStorySeen(currentStoryItem.id);
      ensureMediaResolved(currentStoryItem.mediaRef);
      const nextSlide = activeGroup?.stories[activeSlideIdx + 1];
      if (nextSlide?.mediaRef) {
        ensureMediaResolved(nextSlide.mediaRef);
      }
    }
  }, [
    activeGroupIdx,
    activeSlideIdx,
    activeGroup,
    currentStoryItem?.id,
    currentStoryItem?.mediaRef,
    markStorySeen,
    ensureMediaResolved,
  ]);

  // Automated progression timer for images
  useEffect(() => {
    if (activeGroupIdx === null || !currentStoryItem || isViewerPaused) {
      if (progressTimerRef.current) clearInterval(progressTimerRef.current);
      return;
    }

    if (currentStoryItem.mediaType === 'image') {
      const stepInterval = 40; // update progress every 40ms
      const totalDuration = 4500; // 4.5 seconds per image
      const stepIncrement = (stepInterval / totalDuration) * 100;

      progressTimerRef.current = setInterval(() => {
        setStoryProgress((prev) => {
          if (prev >= 100) {
            clearInterval(progressTimerRef.current);
            handleNextSlide();
            return 0;
          }
          return prev + stepIncrement;
        });
      }, stepInterval);

      return () => {
        if (progressTimerRef.current) clearInterval(progressTimerRef.current);
      };
    }
  }, [activeGroupIdx, activeSlideIdx, isViewerPaused, currentStoryItem?.id]);

  // Video time update listener
  const handleVideoTimeUpdate = () => {
    if (videoPlayerRef.current) {
      const currentTime = videoPlayerRef.current.currentTime;
      const duration = videoPlayerRef.current.duration;
      if (duration > 0) {
        setStoryProgress((currentTime / duration) * 100);
      }
    }
  };

  return (
    <div className="w-full bg-white dark:bg-[#0d0d10] border border-slate-200/80 dark:border-zinc-800/80 rounded-2xl p-4 shadow-sm mb-6 transition-all">
      {/* Hidden File Input for Device Files (Supports both image and video, multiple at once) */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*,video/*"
        multiple
        className="hidden"
        onChange={handleDeviceFilesSelected}
      />

      {/* Success Notification Banner */}
      {publishSuccessMessage && (
        <div className="mb-3 px-3.5 py-2.5 bg-emerald-500/10 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 rounded-xl text-xs font-semibold flex items-center justify-between gap-2 animate-in fade-in">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{publishSuccessMessage}</span>
          </div>
          <button
            onClick={() => setPublishSuccessMessage(null)}
            className="text-emerald-500 hover:text-emerald-700"
          >
            ✕
          </button>
        </div>
      )}

      {/* Stories Bar Controls & Header */}
      <div className="flex items-center justify-between mb-3.5 px-1">
        <span className="text-sm font-bold text-slate-900 dark:text-white">
          القصص
        </span>

        {/* Action: Watch all stories in one sequence */}
        {stories.length > 0 && (
          <button
            onClick={handleOpenAllInOneStory}
            className="flex items-center gap-1.5 text-xs text-blue-600 dark:text-blue-400 hover:text-blue-700 font-bold px-2.5 py-1.5 rounded-xl hover:bg-blue-50 dark:hover:bg-blue-500/10 transition-colors"
            title="تشغيل جميع القصص في قصة واحدة متتابعة"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            <span>عرض الكل</span>
          </button>
        )}
      </div>

      {/* Stories Bar Row: Large Vertical Story Preview Cards */}
      <div className="flex items-stretch gap-3 overflow-x-auto pb-1.5 scrollbar-none">
        {/* 1. CURRENT USER'S LARGE STORY CARD ("قصتك") */}
        <div
          onClick={() => {
            if (currentUserGroup && currentUserGroup.stories.length > 0) {
              const idx = storyGroups.findIndex((g) => g.isCurrentUser);
              if (idx !== -1) handleOpenGroup(idx);
            } else {
              triggerDeviceFilePicker();
            }
          }}
          className="relative w-32 h-52 sm:w-36 sm:h-56 rounded-2xl overflow-hidden shrink-0 cursor-pointer group select-none border border-slate-200/80 dark:border-slate-700/80 bg-slate-100 dark:bg-slate-800 shadow-sm"
        >
          {currentUserGroup && currentUserGroup.stories.length > 0 ? (
            <>
              {currentUserGroup.stories[0].mediaType === 'video' ? (
                currentUserGroup.stories[0].mediaUrl ? (
                  <video
                    src={currentUserGroup.stories[0].mediaUrl}
                    muted
                    playsInline
                    preload="metadata"
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  />
                ) : (
                  <div className="relative w-full h-full bg-zinc-900 flex items-center justify-center">
                    <img
                      src={user?.avatar || DEFAULT_AVATAR}
                      alt={currentUserGroup.authorName}
                      className="w-full h-full object-cover opacity-55 blur-[1px]"
                    />
                    <div className="absolute w-9 h-9 rounded-full bg-black/60 border border-white/25 flex items-center justify-center text-white">
                      <Play className="w-4 h-4 fill-white" />
                    </div>
                  </div>
                )
              ) : (
                <img
                  src={currentUserGroup.stories[0].mediaUrl || user?.avatar || DEFAULT_AVATAR}
                  alt={currentUserGroup.authorName}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                />
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/15 to-black/30" />

              {/* Top Avatar */}
              <div className="absolute top-2.5 start-2.5 w-10 h-10 rounded-full p-0.5 bg-gradient-to-tr from-blue-600 to-sky-400 shadow">
                <img
                  src={user?.avatar || DEFAULT_AVATAR}
                  alt="You"
                  className="w-full h-full rounded-full object-cover border-2 border-white dark:border-slate-900"
                />
              </div>

              {/* Quick Add Scene Button */}
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  triggerDeviceFilePicker();
                }}
                className="absolute top-2.5 end-2.5 w-8 h-8 rounded-full bg-blue-600 hover:bg-blue-700 text-white flex items-center justify-center shadow-md border border-white/20 transition-transform hover:scale-110"
                title="إضافة مشهد آخر إلى قصتك"
              >
                <Plus className="w-4 h-4" />
              </button>

              {/* Bottom Info */}
              <div className="absolute bottom-2.5 start-2.5 end-2.5 text-white">
                <p className="text-xs font-bold truncate">
                  قصتك ({currentUserGroup.stories.length})
                </p>
                <p className="text-[10px] text-white/75">اضغط للمشاهدة</p>
              </div>
            </>
          ) : (
            <div className="w-full h-full flex flex-col">
              <div className="relative h-[68%] w-full overflow-hidden bg-slate-200 dark:bg-slate-800">
                <img
                  src={user?.avatar || DEFAULT_AVATAR}
                  alt="You"
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                />
              </div>
              <div className="relative flex-1 bg-white dark:bg-zinc-950 flex flex-col items-center justify-end pb-3 px-2">
                <div className="absolute -top-4 w-8 h-8 rounded-full bg-blue-600 group-hover:bg-blue-700 text-white flex items-center justify-center shadow-md border-2 border-white dark:border-zinc-950 transition-transform group-hover:scale-110">
                  <Plus className="w-4 h-4" />
                </div>
                <span className="text-xs font-bold text-slate-900 dark:text-white text-center">
                  إضافة قصة
                </span>
              </div>
            </div>
          )}
        </div>

        {/* 2. OTHER REAL USERS' LARGE STORY CARDS */}
        {otherStoryGroups.map((group) => {
          const groupIdx = storyGroups.findIndex((g) => g.authorId === group.authorId);
          const leadStory = group.stories[0];
          return (
            <div
              key={group.authorId}
              onClick={() => handleOpenGroup(groupIdx)}
              className="relative w-32 h-52 sm:w-36 sm:h-56 rounded-2xl overflow-hidden shrink-0 cursor-pointer group select-none border border-slate-200/80 dark:border-zinc-800 bg-black shadow-sm"
            >
              {leadStory?.mediaType === 'video' ? (
                leadStory.mediaUrl ? (
                  <video
                    src={leadStory.mediaUrl}
                    muted
                    playsInline
                    preload="metadata"
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  />
                ) : (
                  <div className="relative w-full h-full bg-zinc-900 flex items-center justify-center">
                    <img
                      src={group.authorAvatar || DEFAULT_AVATAR}
                      alt={group.authorName}
                      className="w-full h-full object-cover opacity-55 blur-[1px]"
                    />
                    <div className="absolute w-9 h-9 rounded-full bg-black/60 border border-white/25 flex items-center justify-center text-white">
                      <Play className="w-4 h-4 fill-white" />
                    </div>
                  </div>
                )
              ) : (
                <img
                  src={leadStory?.mediaUrl || group.authorAvatar}
                  alt={group.authorName}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                />
              )}

              {/* Contrast Scrim */}
              <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/15 to-black/35" />

              {/* Top-start Author Avatar */}
              <div
                className={`absolute top-2.5 start-2.5 w-10 h-10 rounded-full p-[2px] shadow ${
                  group.hasUnseen
                    ? 'bg-gradient-to-tr from-blue-600 via-sky-500 to-cyan-400'
                    : 'bg-white/40'
                }`}
              >
                <img
                  src={group.authorAvatar}
                  alt={group.authorName}
                  className="w-full h-full rounded-full object-cover border-2 border-slate-950/60"
                />
              </div>

              {/* Top-end count or video badge */}
              <div className="absolute top-2.5 end-2.5 flex items-center gap-1">
                {leadStory?.mediaType === 'video' && (
                  <span className="bg-black/60 backdrop-blur-sm rounded-full p-1 text-white">
                    <VideoIcon className="w-3 h-3" />
                  </span>
                )}
                {group.stories.length > 1 && (
                  <span className="bg-blue-600 text-white text-[10px] font-bold px-1.5 py-0.5 rounded-full shadow">
                    {group.stories.length}
                  </span>
                )}
              </div>

              {/* Bottom Author Name */}
              <div className="absolute bottom-2.5 start-2.5 end-2.5 text-white">
                <p className="text-xs sm:text-sm font-bold truncate leading-tight">
                  {group.authorName}
                </p>
                {leadStory?.createdAt && (
                  <p className="text-[10px] text-white/75 mt-0.5 truncate">
                    {leadStory.createdAt}
                  </p>
                )}
              </div>
            </div>
          );
        })}

        {/* 3. Empty State Invitation Card if no stories exist yet */}
        {stories.length === 0 && (
          <div
            onClick={triggerDeviceFilePicker}
            className="flex-1 min-w-[220px] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 p-4 bg-blue-50/70 dark:bg-blue-500/10 border border-dashed border-blue-200 dark:border-blue-500/30 rounded-2xl cursor-pointer hover:border-blue-500 transition-all"
          >
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-xl bg-blue-600 text-white flex items-center justify-center shadow-sm shrink-0">
                <Upload className="w-5 h-5" />
              </div>
              <div>
                <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
                  شارك لحظاتك في قصة كبيرة وواضحة
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  فيديو أو صورة، اختر من جهازك لنشرها مباشرة
                </p>
              </div>
            </div>
            <button className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold shadow-sm whitespace-nowrap">
              اختيار من جهازك
            </button>
          </div>
        )}
      </div>

      {/* Modal: Device Media Selection & Multi-Scene Story Queue */}
      {showQueueModal && (
        <div className="fixed inset-0 z-[60] bg-black/85 backdrop-blur-md flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white dark:bg-[#0d0d10] border border-slate-200 dark:border-zinc-800 rounded-3xl p-5 sm:p-6 w-full max-w-lg shadow-2xl animate-in zoom-in-95 flex flex-col max-h-[90dvh]">
            {/* Modal Header */}
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-blue-600 text-white flex items-center justify-center font-bold text-xs shadow-sm">
                  <Layers className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                    <span>نشر القصة</span>
                    <span className="text-[10px] bg-blue-50 dark:bg-blue-500/15 text-blue-600 dark:text-blue-400 font-bold px-2 py-0.5 rounded-full">
                      {queuedItems.length} مشاهد
                    </span>
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    سيتم عرض الصور والفيديوهات معاً داخل قصتك
                  </p>
                </div>
              </div>
              <button
                onClick={() => {
                  setQueuedItems([]);
                  setShowQueueModal(false);
                }}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-white p-1 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {queuedItems.length > 0 ? (
              <div className="flex-1 overflow-y-auto py-3.5 space-y-4">
                {/* Active Item Preview */}
                <div className="relative rounded-2xl overflow-hidden bg-black h-72 sm:h-80 w-full flex items-center justify-center border border-slate-800 shadow-md">
                  {queuedItems[previewIdx]?.type === 'video' ? (
                    <video
                      src={queuedItems[previewIdx]?.url}
                      controls
                      autoPlay
                      muted
                      playsInline
                      className="w-full h-full object-contain"
                    />
                  ) : (
                    <img
                      src={queuedItems[previewIdx]?.url}
                      alt="Story Preview"
                      className="w-full h-full object-contain"
                    />
                  )}

                  <span className="absolute top-3 start-3 bg-black/70 backdrop-blur-md text-white text-[11px] font-bold px-2.5 py-1 rounded-full flex items-center gap-1.5 border border-white/10">
                    <Film className="w-3.5 h-3.5 text-blue-400" />
                    <span>
                      المشهد {previewIdx + 1} من {queuedItems.length}
                    </span>
                  </span>

                  <span className="absolute bottom-3 start-3 bg-black/60 backdrop-blur-md text-white text-[10px] px-2 py-0.5 rounded truncate max-w-[200px]">
                    {queuedItems[previewIdx]?.file.name}
                  </span>

                  <button
                    onClick={() => handleRemoveQueuedItem(queuedItems[previewIdx]?.id)}
                    className="absolute top-3 end-3 bg-rose-600/85 hover:bg-rose-600 text-white p-2 rounded-full shadow transition-all hover:scale-110"
                    title="حذف هذا المشهد"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                {/* Caption Input for Current Scene */}
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                    نص المشهد #{previewIdx + 1} (اختياري)
                  </label>
                  <input
                    type="text"
                    dir="auto"
                    value={queuedItems[previewIdx]?.caption || ''}
                    onChange={(e) =>
                      handleUpdateCaption(queuedItems[previewIdx]?.id, e.target.value)
                    }
                    placeholder="اكتب وصفاً أو تعليقاً على هذا المشهد..."
                    className="w-full p-3 bg-slate-50 dark:bg-slate-800/80 rounded-xl text-xs text-slate-900 dark:text-white border border-slate-200 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                {/* Thumbnails of All Scenes in this Story */}
                <div className="bg-slate-50 dark:bg-slate-800/40 p-3 rounded-2xl border border-slate-100 dark:border-slate-800">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[11px] font-bold text-slate-600 dark:text-slate-400">
                      مشاهد القصة ({queuedItems.length})
                    </span>
                    <button
                      type="button"
                      onClick={triggerDeviceFilePicker}
                      className="text-xs text-blue-600 dark:text-blue-400 font-bold hover:underline flex items-center gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>إضافة مشهد آخر</span>
                    </button>
                  </div>

                  <div className="flex items-center gap-2.5 overflow-x-auto pb-1 scrollbar-none">
                    {queuedItems.map((item, i) => (
                      <div
                        key={item.id}
                        onClick={() => setPreviewIdx(i)}
                        className={`relative w-16 h-16 rounded-xl overflow-hidden shrink-0 cursor-pointer border-2 transition-all ${
                          previewIdx === i
                            ? 'border-blue-600 ring-2 ring-blue-500/30 scale-105'
                            : 'border-slate-200 dark:border-slate-700 opacity-75 hover:opacity-100'
                        }`}
                      >
                        {item.type === 'video' ? (
                          <div className="w-full h-full bg-slate-900 flex items-center justify-center">
                            <VideoIcon className="w-5 h-5 text-blue-400" />
                          </div>
                        ) : (
                          <img
                            src={item.url}
                            alt="thumb"
                            className="w-full h-full object-cover"
                          />
                        )}
                        <span className="absolute bottom-1 end-1 bg-black/80 text-white text-[9px] font-bold px-1 rounded">
                          {i + 1}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              <div className="py-12 text-center space-y-3">
                <Upload className="w-12 h-12 text-blue-500 mx-auto" />
                <p className="text-xs text-slate-500">لم يتم اختيار أي ملفات من جهازك بعد.</p>
                <button
                  onClick={triggerDeviceFilePicker}
                  className="px-4 py-2.5 bg-blue-600 text-white rounded-xl text-xs font-bold shadow-sm hover:bg-blue-700 transition-all"
                >
                  اختر صوراً أو فيديوهات من جهازك
                </button>
              </div>
            )}

            {/* Publish Error / Progress */}
            {publishError && (
              <div className="mt-2 px-3 py-2 bg-rose-500/10 border border-rose-500/30 text-rose-500 dark:text-rose-400 rounded-xl text-xs font-semibold flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{publishError}</span>
              </div>
            )}

            {isPublishing && publishProgress > 0 && (
              <div className="mt-2 space-y-1">
                <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                  <span>جاري رفع ومشاركة القصة...</span>
                  <span className="font-bold text-blue-500 tabular-nums">{publishProgress}%</span>
                </div>
                <div className="w-full h-1.5 bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-blue-600 rounded-full transition-all"
                    style={{ width: `${Math.max(5, publishProgress)}%` }}
                  />
                </div>
              </div>
            )}

            {/* Bottom Actions */}
            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex gap-2 mt-2">
              <button
                type="button"
                disabled={isPublishing}
                onClick={() => {
                  setQueuedItems([]);
                  setPublishError(null);
                  setShowQueueModal(false);
                }}
                className="flex-1 py-2.5 text-xs font-bold text-slate-600 dark:text-slate-400 bg-slate-100 dark:bg-slate-800 rounded-xl hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors disabled:opacity-50"
              >
                إلغاء
              </button>
              <button
                type="button"
                onClick={handlePublishAllQueuedStories}
                disabled={queuedItems.length === 0 || isPublishing}
                className="flex-[2] py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl text-xs shadow-sm active:scale-95 transition-all disabled:opacity-50 flex items-center justify-center gap-2"
              >
                {isPublishing ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>جاري النشر... {publishProgress}%</span>
                  </>
                ) : (
                  <>
                    <Upload className="w-4 h-4" />
                    <span>نشر القصة ({queuedItems.length})</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* FULLSCREEN ENLARGED UNIFIED STORY VIEWER */}
      {activeGroup && currentStoryItem && (
        <div className="fixed inset-0 z-50 bg-black/95 backdrop-blur-md flex items-center justify-center p-0 md:p-4 select-none animate-in fade-in duration-200">
          <div className="relative w-full h-[100dvh] md:max-w-2xl md:h-[94vh] md:max-h-[900px] bg-black rounded-none md:rounded-3xl overflow-hidden shadow-2xl flex flex-col justify-between border-0 md:border md:border-slate-800">
            {/* Top Multi-Segment Progress Bars */}
            <div className="absolute top-0 left-0 right-0 p-4 z-30 bg-gradient-to-b from-black/85 via-black/40 to-transparent">
              <div className="flex items-center gap-1.5 w-full">
                {activeGroup.stories.map((s, idx) => (
                  <div
                    key={s.id}
                    className="flex-1 h-1.5 bg-white/25 rounded-full overflow-hidden"
                  >
                    <div
                      className="h-full bg-white transition-all duration-75 rounded-full"
                      style={{
                        width:
                          idx === activeSlideIdx
                            ? `${storyProgress}%`
                            : idx < activeSlideIdx
                            ? '100%'
                            : '0%',
                      }}
                    />
                  </div>
                ))}
              </div>

              {/* Author Info & Interactive Controls */}
              <div className="flex items-center justify-between mt-3.5 text-white">
                <div className="flex items-center gap-3">
                  <img
                    src={activeGroup.authorAvatar}
                    alt={activeGroup.authorName}
                    className="w-11 h-11 rounded-full object-cover ring-2 ring-blue-500"
                  />
                  <div>
                    <p className="text-sm font-bold leading-tight flex items-center gap-2">
                      <span>{activeGroup.authorName}</span>
                      {activeGroup.isCurrentUser && (
                        <span className="text-[11px] bg-blue-600/90 px-2 py-0.5 rounded-md text-white">
                          أنت
                        </span>
                      )}
                    </p>
                    <p className="text-xs text-white/75 flex items-center gap-1 mt-0.5">
                      <Clock className="w-3 h-3" />
                      <span>{currentStoryItem.createdAt}</span>
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  {activeGroup.isCurrentUser && (
                    <button
                      onClick={() => triggerDeviceFilePicker()}
                      className="p-2 text-white/85 hover:text-white bg-black/45 backdrop-blur rounded-full hover:bg-black/70 transition-colors"
                      title="إضافة مشهد آخر من جهازك إلى هذه القصة"
                    >
                      <Plus className="w-5 h-5" />
                    </button>
                  )}

                  <button
                    onClick={() => setIsViewerPaused(!isViewerPaused)}
                    className="p-2 text-white/85 hover:text-white bg-black/45 backdrop-blur rounded-full hover:bg-black/70 transition-colors"
                    title={isViewerPaused ? 'تشغيل' : 'إيقاف مؤقت'}
                  >
                    {isViewerPaused ? (
                      <Play className="w-5 h-5" />
                    ) : (
                      <Pause className="w-5 h-5" />
                    )}
                  </button>

                  {currentStoryItem.mediaType === 'video' && (
                    <button
                      onClick={() => setIsMuted(!isMuted)}
                      className="p-2 text-white/85 hover:text-white bg-black/45 backdrop-blur rounded-full hover:bg-black/70 transition-colors"
                      title={isMuted ? 'تشغيل الصوت' : 'كتم الصوت'}
                    >
                      {isMuted ? (
                        <VolumeX className="w-5 h-5 text-rose-400" />
                      ) : (
                        <Volume2 className="w-5 h-5 text-emerald-400" />
                      )}
                    </button>
                  )}

                  {activeGroup.isCurrentUser && (
                    <button
                      onClick={() => {
                        setIsViewerPaused(true);
                        setConfirmDeleteSlideId(currentStoryItem.id);
                      }}
                      className="p-2 text-rose-400 hover:text-rose-300 bg-black/45 backdrop-blur rounded-full hover:bg-black/70 transition-colors"
                      title="حذف هذا المشهد"
                    >
                      <Trash2 className="w-5 h-5" />
                    </button>
                  )}

                  <button
                    onClick={() => {
                      setConfirmDeleteSlideId(null);
                      setActiveGroupIdx(null);
                      setActiveSlideIdx(0);
                      setStoryProgress(0);
                      setContinuousAllMode(false);
                    }}
                    className="p-2 text-white/85 hover:text-white bg-black/45 backdrop-blur rounded-full hover:bg-black/70 transition-colors"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>

              {confirmDeleteSlideId === currentStoryItem.id && (
                <div className="mt-3 p-3 bg-zinc-950/95 border border-rose-500/40 rounded-2xl flex items-center justify-between gap-3 text-xs text-white shadow-xl">
                  <span className="font-semibold">هل تريد حذف هذا المشهد من قصتك؟</span>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={isDeletingSlide}
                      onClick={() => {
                        setConfirmDeleteSlideId(null);
                        setIsViewerPaused(false);
                      }}
                      className="px-3 py-1.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 font-bold text-zinc-200"
                    >
                      إلغاء
                    </button>
                    <button
                      type="button"
                      disabled={isDeletingSlide}
                      onClick={() => handleConfirmDeleteSlide(currentStoryItem.id)}
                      className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 font-bold text-white disabled:opacity-50"
                    >
                      {isDeletingSlide ? 'جاري الحذف...' : 'تأكيد الحذف'}
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Media Content Area */}
            <div className="w-full h-full flex items-center justify-center bg-black relative">
              {currentStoryItem.mediaType === 'video' ? (
                currentStoryItem.mediaUrl ? (
                  <video
                    ref={videoPlayerRef}
                    key={`${currentStoryItem.id}_${currentStoryItem.mediaUrl}`}
                    src={currentStoryItem.mediaUrl}
                    autoPlay
                    playsInline
                    controlsList="nodownload"
                    onContextMenu={(e) => e.preventDefault()}
                    muted={isMuted}
                    onTimeUpdate={handleVideoTimeUpdate}
                    onEnded={handleNextSlide}
                    className="w-full h-full object-contain"
                  />
                ) : (
                  <div className="flex flex-col items-center gap-2 text-white/80 text-xs">
                    <Loader2 className="w-8 h-8 text-blue-400 animate-spin" />
                    <span>جاري تحميل الفيديو...</span>
                  </div>
                )
              ) : (
                <img
                  src={currentStoryItem.mediaUrl}
                  alt={currentStoryItem.caption || 'Story'}
                  className="w-full h-full object-contain"
                />
              )}
            </div>

            {/* Navigation Click Tap Zones */}
            <div
              onClick={handlePrevSlide}
              className="absolute start-0 top-20 bottom-24 w-1/3 z-20 cursor-pointer"
              title="المشهد السابق"
            />
            <div
              onClick={handleNextSlide}
              className="absolute end-0 top-20 bottom-24 w-1/3 z-20 cursor-pointer"
              title="المشهد التالي"
            />

            {/* Bottom Caption & Scene Index Bar */}
            <div className="absolute bottom-0 left-0 right-0 p-5 bg-gradient-to-t from-black/95 via-black/60 to-transparent z-30 text-white space-y-2.5">
              {currentStoryItem.caption && (
                <p dir="auto" className="text-sm sm:text-base font-medium text-center leading-relaxed">
                  {currentStoryItem.caption}
                </p>
              )}

              <div className="flex items-center justify-between text-xs text-white/75 pt-2 border-t border-white/10">
                <span>
                  المشهد {activeSlideIdx + 1} من {activeGroup.stories.length}
                </span>
                <span className="text-[11px] bg-white/15 px-2.5 py-0.5 rounded-full">
                  {currentStoryItem.mediaType === 'video' ? 'فيديو' : 'صورة'}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
