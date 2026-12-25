import React, { useState, useRef, useEffect, useCallback, TouchEvent, WheelEvent, ChangeEvent } from 'react';
import { motion } from 'motion/react';
import { useSocial } from '../context/SocialContext';
import {
  ParticleBurst,
  createParticleBurst,
  ReactionParticlesOverlay,
} from './ReactionParticles';
import {
  Heart,
  MessageCircle,
  Send,
  Bookmark,
  MoreVertical,
  Music2,
  Volume2,
  VolumeX,
  Play,
  Pause,
  Plus,
  Camera,
  CheckCircle,
  Check,
  X,
  Flag,
  Trash2,
  Download,
  Share2,
  ChevronUp,
  ChevronDown,
  Sparkles,
  Maximize,
  Minimize,
  Loader2,
  ShieldCheck,
  Film,
  ExternalLink,
} from 'lucide-react';
import { exportVideoWithWatermark } from '../utils/watermarkVideo';
import { updateMediaSession, clearMediaSession } from '../utils/backgroundRuntime';
import { MAX_SHARED_VIDEO_BYTES } from '../utils/cloudMedia';
import { copyTextSafely } from '../utils/clipboard';
import { getShareableAppOrigin } from '../utils/shareUrl';

interface ReelsViewProps {
  onOpenReport: (reelId: string) => void;
  onOpenProfile?: (userId: string) => void;
}

export const ReelsView: React.FC<ReelsViewProps> = ({ onOpenReport, onOpenProfile }) => {
  const {
    user,
    settings,
    reels,
    hasMoreReels,
    loadingMoreReels,
    loadMoreReels,
    reelComments,
    hasMoreReelComments,
    loadingReelComments,
    loadReelComments,
    loadMoreReelComments,
    ensureMediaResolved,
    toggleLikeReel,
    incrementReelView,
    addReelComment,
    toggleLikeReelComment,
    addReel,
    deleteReel,
    toggleFollowReelAuthor,
  } = useSocial();

  const [currentIndex, setCurrentIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(settings.autoplayReels);
  const [isMuted, setIsMuted] = useState(false);
  const [videoProgress, setVideoProgress] = useState(0);
  const [isCaptionExpanded, setIsCaptionExpanded] = useState(false);

  const [particleBursts, setParticleBursts] = useState<ParticleBurst[]>([]);
  const burstTimeoutsRef = useRef<number[]>([]);
  const likeBtnRef = useRef<HTMLButtonElement>(null);

  const [feedbackSplash, setFeedbackSplash] = useState<'mute' | 'unmute' | 'play' | 'pause' | null>(null);

  const [showCommentsSheet, setShowCommentsSheet] = useState(false);
  const [showShareSheet, setShowShareSheet] = useState(false);
  const [showOptionsSheet, setShowOptionsSheet] = useState(false);
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [savedReels, setSavedReels] = useState<Record<string, boolean>>({});
  const [commentInput, setCommentInput] = useState('');

  // Upload Reel State
  const [uploadVideoFile, setUploadVideoFile] = useState<File | null>(null);
  const [uploadVideoPreview, setUploadVideoPreview] = useState<string | null>(null);
  const [uploadCaption, setUploadCaption] = useState('');
  const [uploadMusic, setUploadMusic] = useState('');
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Fullscreen
  const containerRef = useRef<HTMLDivElement>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Watermark Export (Mandatory)
  const [isWatermarking, setIsWatermarking] = useState(false);
  const [watermarkProgress, setWatermarkProgress] = useState(0);
  const [watermarkStatus, setWatermarkStatus] = useState('');
  const [watermarkError, setWatermarkError] = useState<string | null>(null);
  const [watermarkReady, setWatermarkReady] = useState<{
    downloadUrl: string;
    fileName: string;
    blob: Blob;
  } | null>(null);
  const [showWatermarkModal, setShowWatermarkModal] = useState(false);
  const watermarkAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      watermarkAbortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    const url = watermarkReady?.downloadUrl;
    return () => {
      if (url) {
        URL.revokeObjectURL(url);
      }
    };
  }, [watermarkReady]);

  const videoRef = useRef<HTMLVideoElement>(null);

  const touchStartY = useRef<number | null>(null);
  const touchStartX = useRef<number | null>(null);
  const lastTapTime = useRef<number>(0);
  const holdTimer = useRef<any>(null);
  const isTransitioning = useRef<boolean>(false);
  const lastWheelTime = useRef<number>(0);

  useEffect(() => {
    if (currentIndex >= reels.length && reels.length > 0) {
      setCurrentIndex(0);
    }
  }, [reels.length, currentIndex]);

  const currentReel = reels[currentIndex];

  // Track real view count and lazily resolve current + next reel chunked video media
  useEffect(() => {
    if (currentReel?.id) {
      incrementReelView(currentReel.id);
      ensureMediaResolved(currentReel.mediaRef);
    }
    const nextReel = reels[currentIndex + 1];
    if (nextReel?.mediaRef) {
      ensureMediaResolved(nextReel.mediaRef);
    }
    if (hasMoreReels && !loadingMoreReels && reels.length > 0 && currentIndex >= reels.length - 3) {
      loadMoreReels();
    }
  }, [
    currentReel?.id,
    currentReel?.mediaRef,
    currentIndex,
    reels,
    hasMoreReels,
    loadingMoreReels,
    loadMoreReels,
    ensureMediaResolved,
    incrementReelView,
  ]);

  // Load comments lazily when the comments drawer is open for a reel
  const currentReelHasCommentsLoaded = Boolean(
    currentReel?.id && Object.prototype.hasOwnProperty.call(reelComments, currentReel.id)
  );
  useEffect(() => {
    if (showCommentsSheet && currentReel?.id && !currentReelHasCommentsLoaded) {
      loadReelComments(currentReel.id);
    }
  }, [showCommentsSheet, currentReel?.id, currentReelHasCommentsLoaded, loadReelComments]);

  // Keep lock-screen / system media controls synchronized when background playback is enabled
  useEffect(() => {
    if (!currentReel || !settings.runInBackground) {
      clearMediaSession();
      return;
    }
    updateMediaSession({
      title: currentReel.caption || 'مقطع ريلز - وصول',
      artist: currentReel.author.name,
      album: currentReel.musicTitle || 'وصول ريلز',
      artworkUrl: currentReel.author.avatar,
      isPlaying,
      onPlay: () => {
        if (videoRef.current) {
          videoRef.current.play().catch(() => {});
          setIsPlaying(true);
        }
      },
      onPause: () => {
        if (videoRef.current) {
          videoRef.current.pause();
          setIsPlaying(false);
        }
      },
      onNext: reels.length > 1 ? () => goToNext() : undefined,
      onPrev: reels.length > 1 ? () => goToPrev() : undefined,
    });

    return () => {
      clearMediaSession();
    };
  }, [currentReel?.id, currentReel?.caption, currentReel?.author.name, currentReel?.author.avatar, currentReel?.musicTitle, isPlaying, reels.length, settings.runInBackground]);

  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullscreen(!!document.fullscreenElement);
    };
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    return () => {
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
      burstTimeoutsRef.current.forEach((id) => window.clearTimeout(id));
    };
  }, []);

  const spawnReelBurst = useCallback(
    (mode: 'doubleTap' | 'button', x: number, y: number) => {
      const burst = createParticleBurst(mode, 'like', x, y);
      setParticleBursts((prev) => [...prev.slice(-6), burst]);
      const tId = window.setTimeout(() => {
        setParticleBursts((prev) => prev.filter((b) => b.id !== burst.id));
      }, 1150);
      burstTimeoutsRef.current.push(tId);
    },
    []
  );

  const toggleFullscreen = () => {
    if (!document.fullscreenElement && !isFullscreen) {
      containerRef.current?.requestFullscreen?.().catch(() => {});
      setIsFullscreen(true);
    } else {
      document.exitFullscreen?.().catch(() => {});
      setIsFullscreen(false);
    }
  };

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 2200);
  };

  const goToNext = () => {
    if (reels.length <= 1 || isTransitioning.current) return;
    isTransitioning.current = true;
    setCurrentIndex((prev) => (prev < reels.length - 1 ? prev + 1 : 0));
    setVideoProgress(0);
    setIsCaptionExpanded(false);
    setTimeout(() => {
      isTransitioning.current = false;
    }, 300);
  };

  const goToPrev = () => {
    if (reels.length <= 1 || isTransitioning.current) return;
    isTransitioning.current = true;
    setCurrentIndex((prev) => (prev > 0 ? prev - 1 : reels.length - 1));
    setVideoProgress(0);
    setIsCaptionExpanded(false);
    setTimeout(() => {
      isTransitioning.current = false;
    }, 300);
  };

  useEffect(() => {
    if (!videoRef.current || !currentReel) return;
    videoRef.current.currentTime = 0;
    if (settings.autoplayReels) {
      setIsPlaying(true);
      const playPromise = videoRef.current.play();
      if (playPromise !== undefined) {
        playPromise.catch(() => {
          if (videoRef.current) {
            videoRef.current.muted = true;
            setIsMuted(true);
            videoRef.current.play().catch(() => {});
          }
        });
      }
    } else {
      videoRef.current.pause();
      setIsPlaying(false);
    }
  }, [currentIndex, currentReel?.id, currentReel?.videoUrl, settings.autoplayReels]);

  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.muted = isMuted;
    }
  }, [isMuted]);

  const handleTimeUpdate = () => {
    if (videoRef.current && videoRef.current.duration) {
      setVideoProgress((videoRef.current.currentTime / videoRef.current.duration) * 100);
    }
  };

  const toggleMute = () => {
    const nextMuted = !isMuted;
    setIsMuted(nextMuted);
    setFeedbackSplash(nextMuted ? 'mute' : 'unmute');
    setTimeout(() => setFeedbackSplash(null), 800);
  };

  const togglePlayPause = () => {
    if (!videoRef.current) return;
    if (videoRef.current.paused) {
      videoRef.current.play();
      setIsPlaying(true);
      setFeedbackSplash('play');
    } else {
      videoRef.current.pause();
      setIsPlaying(false);
      setFeedbackSplash('pause');
    }
    setTimeout(() => setFeedbackSplash(null), 800);
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (showCommentsSheet || showShareSheet || showOptionsSheet || showUploadModal || !currentReel) return;
      if (e.key === 'ArrowDown' || e.key === 'j') {
        goToNext();
      } else if (e.key === 'ArrowUp' || e.key === 'k') {
        goToPrev();
      } else if (e.key === ' ') {
        e.preventDefault();
        togglePlayPause();
      } else if (e.key === 'm') {
        toggleMute();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [showCommentsSheet, showShareSheet, showOptionsSheet, showUploadModal, reels.length, isPlaying, isMuted, currentReel]);

  const handleTouchStart = (e: TouchEvent<HTMLDivElement>) => {
    if (!currentReel) return;
    touchStartY.current = e.touches[0].clientY;
    touchStartX.current = e.touches[0].clientX;
    holdTimer.current = setTimeout(() => {
      if (videoRef.current && isPlaying) {
        videoRef.current.pause();
      }
    }, 450);
  };

  const handleTouchMove = (e: TouchEvent<HTMLDivElement>) => {
    if (touchStartY.current !== null) {
      const dist = Math.abs(e.touches[0].clientY - touchStartY.current);
      if (dist > 15 && holdTimer.current) clearTimeout(holdTimer.current);
    }
  };

  const handleTouchEnd = (e: TouchEvent<HTMLDivElement>) => {
    if (holdTimer.current) clearTimeout(holdTimer.current);
    if (videoRef.current && isPlaying && videoRef.current.paused) {
      videoRef.current.play().catch(() => {});
    }
    if (touchStartY.current === null || touchStartX.current === null) return;
    const deltaY = touchStartY.current - e.changedTouches[0].clientY;
    const deltaX = touchStartX.current - e.changedTouches[0].clientX;

    if (Math.abs(deltaY) > 50 && Math.abs(deltaY) > Math.abs(deltaX)) {
      if (deltaY > 0) goToNext();
      else goToPrev();
    }
    touchStartY.current = null;
    touchStartX.current = null;
  };

  const handleWheel = (e: WheelEvent<HTMLDivElement>) => {
    if (showCommentsSheet || showShareSheet || showOptionsSheet || showUploadModal || !currentReel) return;
    const now = Date.now();
    if (now - lastWheelTime.current < 450) return;
    if (e.deltaY > 30) {
      lastWheelTime.current = now;
      goToNext();
    } else if (e.deltaY < -30) {
      lastWheelTime.current = now;
      goToPrev();
    }
  };

  const handleScreenClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!currentReel) return;
    const now = Date.now();
    const timeDiff = now - lastTapTime.current;
    lastTapTime.current = now;

    if (timeDiff < 320) {
      const rect = e.currentTarget.getBoundingClientRect();
      spawnReelBurst('doubleTap', e.clientX - rect.left, e.clientY - rect.top);
      if (!currentReel.isLiked) {
        toggleLikeReel(currentReel.id);
      }
    } else {
      toggleMute();
    }
  };

  const toggleSaveReel = (id: string) => {
    const isSaved = !savedReels[id];
    setSavedReels((prev) => ({ ...prev, [id]: isSaved }));
    showToast(isSaved ? 'تم حفظ الريلز في مجموعتك' : 'تمت إزالة الريلز من المحفوظات');
  };

  const handleCopyLink = async () => {
    if (!currentReel) return;
    const copied = await copyTextSafely(`${getShareableAppOrigin()}/?reel=${currentReel.id}`);
    showToast(copied ? 'تم نسخ رابط الريلز بنجاح!' : 'تعذر نسخ الرابط تلقائياً');
    setShowShareSheet(false);
    setShowOptionsSheet(false);
  };

  const handleNativeShare = async () => {
    if (!currentReel) return;
    const shareUrl = `${getShareableAppOrigin()}/?reel=${currentReel.id}`;
    if (navigator.share) {
      try {
        await navigator.share({
          title: currentReel.caption,
          text: currentReel.caption,
          url: shareUrl,
        });
      } catch {
        handleCopyLink();
      }
    } else {
      handleCopyLink();
    }
  };

  const closeWatermarkModal = () => {
    watermarkAbortRef.current?.abort();
    setShowWatermarkModal(false);
    setIsWatermarking(false);
    setWatermarkError(null);
    setWatermarkReady(null);
  };

  const handleDownloadWithWatermark = async () => {
    if (!currentReel) return;
    if (!currentReel.videoUrl) {
      showToast('جاري تحميل الفيديو، يرجى المحاولة بعد لحظات...');
      return;
    }

    watermarkAbortRef.current?.abort();
    const controller = new AbortController();
    watermarkAbortRef.current = controller;

    setShowOptionsSheet(false);
    setShowShareSheet(false);
    setShowWatermarkModal(true);
    setIsWatermarking(true);
    setWatermarkError(null);
    setWatermarkReady(null);
    setWatermarkProgress(0);
    setWatermarkStatus('جاري تهيئة مشغل الفيديو...');

    try {
      const result = await exportVideoWithWatermark({
        videoUrl: currentReel.videoUrl,
        authorName: currentReel.author.name,
        authorHandle: currentReel.author.handle,
        signal: controller.signal,
        onProgress: (prog, text) => {
          setWatermarkProgress(prog);
          setWatermarkStatus(text);
        },
      });
      if (controller.signal.aborted) {
        URL.revokeObjectURL(result.downloadUrl);
        return;
      }

      setWatermarkReady(result);
      setIsWatermarking(false);

      // Attempt immediate download when not inside a restricted iframe
      const inIframe = typeof window !== 'undefined' && window.self !== window.top;
      if (!inIframe) {
        const a = document.createElement('a');
        a.href = result.downloadUrl;
        a.download = result.fileName;
        a.style.display = 'none';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
      }
      showToast('تم تجهيز الفيديو بالعلامة المائية!');
    } catch (err: any) {
      if (err?.name === 'AbortError' || controller.signal.aborted) return;
      setIsWatermarking(false);
      setWatermarkError(
        'تعذر إتمام معالجة العلامة المائية حالياً. التنزيل متاح بالعلامة المائية فقط لحماية حقوق النشر.'
      );
    }
  };

  const handleShareWatermarkedFile = async () => {
    if (!watermarkReady || typeof navigator === 'undefined' || !navigator.share) return;
    try {
      const file = new File([watermarkReady.blob], watermarkReady.fileName, {
        type: watermarkReady.blob.type || 'video/webm',
      });
      if (navigator.canShare && !navigator.canShare({ files: [file] })) {
        showToast('اضغط على زر «حفظ الفيديو في الجهاز» لتنزيله مباشرة.');
        return;
      }
      await navigator.share({
        files: [file],
        title: 'فيديو من منصة وصول',
      });
    } catch (err: any) {
      if (err?.name !== 'AbortError') {
        showToast('اضغط على زر «حفظ الفيديو في الجهاز» لتنزيله مباشرة.');
      }
    }
  };

  // Persistent Firestore reel comment submission
  const handleAddComment = async () => {
    if (!currentReel || !commentInput.trim()) return;
    const text = commentInput.trim();
    setCommentInput('');
    await addReelComment(currentReel.id, text);
    showToast('تم حفظ تعليقك على الفيديو');
  };

  const handleFileSelect = (e: ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (files && files[0]) {
      const file = files[0];
      if (file.size > MAX_SHARED_VIDEO_BYTES) {
        showToast('حجم الفيديو يتجاوز الحد المسموح (45 ميجابايت). يرجى اختيار مقطع أقصر.');
        if (fileInputRef.current) {
          fileInputRef.current.value = '';
        }
        return;
      }
      setUploadError(null);
      setUploadProgress(0);
      setUploadVideoFile(file);
      setUploadVideoPreview(URL.createObjectURL(file));
      setShowUploadModal(true);
    }
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handlePublishReel = async () => {
    if (!uploadVideoFile || isUploading) return;
    setIsUploading(true);
    setUploadProgress(5);
    setUploadError(null);
    try {
      await addReel({
        videoBlob: uploadVideoFile,
        caption: uploadCaption.trim() || 'فيديو جديد',
        musicTitle: uploadMusic.trim() || `الصوت الأصلي - ${user?.name || ''}`,
        tags: ['ريلز'],
        onProgress: (pct) => setUploadProgress(pct),
      });
      setIsUploading(false);
      setUploadProgress(0);
      setShowUploadModal(false);
      setUploadVideoFile(null);
      setUploadVideoPreview(null);
      setUploadCaption('');
      setUploadMusic('');
      setCurrentIndex(0);
      showToast('تم نشر الريلز ومشاركته مع الجميع بنجاح!');
    } catch (err: any) {
      setIsUploading(false);
      setUploadProgress(0);
      const msg = err?.message || 'حدث خطأ أثناء رفع الفيديو';
      setUploadError(msg);
      showToast(msg);
    }
  };

  const handleDeleteCurrentReel = async () => {
    if (!currentReel) return;
    await deleteReel(currentReel.id);
    setShowOptionsSheet(false);
    showToast('تم حذف الريلز بنجاح');
  };

  const currentComments = currentReel ? reelComments[currentReel.id] || [] : [];
  const quickEmojis = ['❤️', '🙌', '🔥', '👏', '😂', '😍', '😢', '😮'];

  return (
    <>
      <div
        ref={containerRef}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onWheel={handleWheel}
      className={`relative w-full mx-auto bg-black overflow-hidden flex items-center justify-center select-none transition-all duration-300 ${
        isFullscreen
          ? 'fixed inset-0 z-50 w-screen h-screen rounded-none'
          : 'fixed inset-0 pb-16 z-30 md:relative md:inset-auto md:pb-0 md:h-[calc(100vh-5rem)] md:max-w-[480px] lg:max-w-[540px] md:rounded-3xl shadow-2xl border border-zinc-900'
      }`}
    >
      <input
        type="file"
        ref={fileInputRef}
        accept="video/*"
        onChange={handleFileSelect}
        className="hidden"
      />

      {/* Empty State when no real reels uploaded yet */}
      {!currentReel ? (
        <div className="p-8 text-center text-white space-y-4 max-w-sm">
          <div className="w-16 h-16 rounded-2xl bg-zinc-900 border border-zinc-800 flex items-center justify-center mx-auto">
            <Film className="w-8 h-8 text-blue-500" />
          </div>
          <h3 className="text-lg font-bold">لا توجد مقاطع ريلز منشورة بعد</h3>
          <p className="text-xs text-zinc-400 leading-relaxed">
            ارفع أول مقطع فيديو حقيقي من جهازك ليظهر هنا مع دعم التعليقات الدائمة والإعجابات والمشاهدة.
          </p>
          <button
            onClick={() => fileInputRef.current?.click()}
            className="px-5 py-3 bg-blue-600 hover:bg-blue-700 text-white rounded-2xl text-xs font-bold inline-flex items-center gap-2 shadow-lg"
          >
            <Camera className="w-4 h-4" />
            <span>إضافة ريلز من جهازك</span>
          </button>
        </div>
      ) : (
        <>
          {/* Video Player */}
          <div
            onClick={handleScreenClick}
            className="relative w-full h-full bg-black cursor-pointer overflow-hidden flex items-center justify-center"
          >
            {currentReel.videoUrl ? (
              <video
                ref={videoRef}
                key={`${currentReel.id}_${currentReel.videoUrl}`}
                src={currentReel.videoUrl}
                poster={currentReel.videoPlaceholder}
                loop
                playsInline
                controlsList="nodownload noplaybackrate"
                disablePictureInPicture
                onContextMenu={(e) => e.preventDefault()}
                autoPlay={settings.autoplayReels}
                muted={isMuted}
                onTimeUpdate={handleTimeUpdate}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center gap-3 text-white/80 text-xs">
                <Loader2 className="w-9 h-9 text-blue-400 animate-spin" />
                <span>جاري تحميل الريلز...</span>
              </div>
            )}

            <div className="absolute inset-0 bg-gradient-to-b from-black/60 via-transparent to-black/90 pointer-events-none" />

            {feedbackSplash && (
              <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-30">
                <div className="p-4 bg-black/70 rounded-full text-white backdrop-blur-md shadow-2xl">
                  {feedbackSplash === 'mute' && <VolumeX className="w-10 h-10 text-rose-400" />}
                  {feedbackSplash === 'unmute' && <Volume2 className="w-10 h-10 text-emerald-400" />}
                  {feedbackSplash === 'play' && <Play className="w-10 h-10 fill-white" />}
                  {feedbackSplash === 'pause' && <Pause className="w-10 h-10 fill-white" />}
                </div>
              </div>
            )}

            <ReactionParticlesOverlay bursts={particleBursts} heroSize="lg" />
          </div>

          {/* Top Bar (No video counter pill!) */}
          <div className="absolute top-0 inset-x-0 p-4 pt-5 z-20 flex items-center justify-between text-white pointer-events-auto">
            <h2 className="text-xl font-extrabold tracking-wide drop-shadow-md">ريلز</h2>

            <div className="flex items-center gap-2">
              <button
                onClick={() => fileInputRef.current?.click()}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-white/20 hover:bg-white/30 text-white rounded-full backdrop-blur-md text-xs font-bold border border-white/20"
              >
                <Camera className="w-4 h-4" />
                <span className="hidden sm:inline">إضافة ريلز</span>
              </button>

              <button
                onClick={(e) => {
                  e.stopPropagation();
                  toggleFullscreen();
                }}
                className={`p-2.5 rounded-full backdrop-blur-md border ${
                  isFullscreen ? 'bg-amber-500/30 text-amber-300 border-amber-400/40' : 'bg-black/40 text-white border-white/10'
                }`}
              >
                {isFullscreen ? <Minimize className="w-4 h-4" /> : <Maximize className="w-4 h-4" />}
              </button>

              <button
                onClick={(e) => {
                  e.stopPropagation();
                  toggleMute();
                }}
                className="p-2.5 bg-black/40 hover:bg-black/60 rounded-full text-white backdrop-blur-md border border-white/10"
              >
                {isMuted ? <VolumeX className="w-4 h-4 text-rose-400" /> : <Volume2 className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {/* Right Vertical Actions */}
          <div className="absolute bottom-16 end-3 sm:end-4 z-20 flex flex-col items-center gap-4 text-white pointer-events-auto">
            <button
              ref={likeBtnRef}
              onClick={(e) => {
                e.stopPropagation();
                if (!currentReel.isLiked && containerRef.current && likeBtnRef.current) {
                  const cRect = containerRef.current.getBoundingClientRect();
                  const bRect = likeBtnRef.current.getBoundingClientRect();
                  spawnReelBurst(
                    'button',
                    bRect.left - cRect.left + bRect.width / 2,
                    bRect.top - cRect.top + bRect.height / 3
                  );
                }
                toggleLikeReel(currentReel.id);
              }}
              className="flex flex-col items-center gap-1 active:scale-90 transition-transform"
            >
              <motion.div
                key={currentReel.isLiked ? 'reel-liked' : 'reel-idle'}
                initial={currentReel.isLiked ? { scale: 0.65 } : { scale: 1 }}
                animate={{ scale: 1 }}
                transition={{ type: 'spring', stiffness: 520, damping: 18 }}
                className={`p-3 rounded-full backdrop-blur-md shadow-xl ${
                  currentReel.isLiked ? 'bg-rose-500/90 text-white' : 'bg-black/40 text-white'
                }`}
              >
                <Heart className={`w-7 h-7 ${currentReel.isLiked ? 'fill-white text-white' : ''}`} />
              </motion.div>
              <span className="text-xs font-bold tabular-nums">{currentReel.likes}</span>
            </button>

            <button
              onClick={(e) => {
                e.stopPropagation();
                setShowCommentsSheet(true);
              }}
              className="flex flex-col items-center gap-1 active:scale-90 transition-transform"
            >
              <div className="p-3 bg-black/40 rounded-full backdrop-blur-md shadow-xl">
                <MessageCircle className="w-7 h-7" />
              </div>
              <span className="text-xs font-bold tabular-nums">
                {Math.max(currentComments.length, currentReel.comments)}
              </span>
            </button>

            <button
              onClick={(e) => {
                e.stopPropagation();
                setShowShareSheet(true);
              }}
              className="flex flex-col items-center gap-1 active:scale-90 transition-transform"
            >
              <div className="p-3 bg-black/40 rounded-full backdrop-blur-md shadow-xl">
                <Send className="w-6 h-6 -rotate-45" />
              </div>
              <span className="text-xs font-bold tabular-nums">{currentReel.shares}</span>
            </button>

            <button
              onClick={(e) => {
                e.stopPropagation();
                toggleSaveReel(currentReel.id);
              }}
              className="flex flex-col items-center gap-1 active:scale-90 transition-transform"
            >
              <div
                className={`p-3 rounded-full backdrop-blur-md shadow-xl ${
                  savedReels[currentReel.id] ? 'bg-amber-500/90 text-white' : 'bg-black/40 text-white'
                }`}
              >
                <Bookmark className={`w-6 h-6 ${savedReels[currentReel.id] ? 'fill-white' : ''}`} />
              </div>
              <span className="text-[11px] font-bold">حفظ</span>
            </button>

            <button
              onClick={(e) => {
                e.stopPropagation();
                setShowOptionsSheet(true);
              }}
              className="p-2.5 bg-black/40 rounded-full backdrop-blur-md text-white"
            >
              <MoreVertical className="w-5 h-5" />
            </button>

            <div className="w-10 h-10 rounded-full bg-zinc-900 border-2 border-white/80 p-0.5 shadow-xl animate-[spin_4s_linear_infinite] overflow-hidden">
              <img
                src={currentReel.author.avatar}
                alt={currentReel.author.name}
                className="w-full h-full object-cover rounded-full"
              />
            </div>
          </div>

          {/* Creator Info */}
          <div className="absolute bottom-2 inset-x-0 p-4 pb-5 z-10 text-white pointer-events-none">
            <div className="max-w-[80%] pointer-events-auto">
              <div className="flex items-center gap-2.5 mb-2">
                <button
                  type="button"
                  onClick={() => onOpenProfile && onOpenProfile(currentReel.author.id)}
                  className="relative"
                >
                  <img
                    src={currentReel.author.avatar}
                    alt={currentReel.author.name}
                    className="w-10 h-10 rounded-full object-cover ring-2 ring-white/90"
                  />
                  {!currentReel.isFollowing && currentReel.author.id !== user?.id && (
                    <span
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleFollowReelAuthor(currentReel.author.id);
                      }}
                      className="absolute -bottom-1 -right-1 w-4 h-4 bg-rose-500 rounded-full flex items-center justify-center text-white"
                    >
                      <Plus className="w-3 h-3 stroke-[3]" />
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => onOpenProfile && onOpenProfile(currentReel.author.id)}
                  className="min-w-0 text-start"
                >
                  <div className="flex items-center gap-1.5">
                    <span className="font-bold text-sm truncate">{currentReel.author.name}</span>
                    <CheckCircle className="w-3.5 h-3.5 text-blue-400 shrink-0" />
                  </div>
                  <span className="text-[11px] text-white/80 truncate block" dir="ltr">
                    {currentReel.author.handle}
                  </span>
                </button>

                {currentReel.author.id !== user?.id && (
                  <button
                    onClick={() => toggleFollowReelAuthor(currentReel.author.id)}
                    className={`ms-2 px-3.5 py-1 text-xs font-bold rounded-lg ${
                      currentReel.isFollowing
                        ? 'bg-white/20 text-white border border-white/30'
                        : 'bg-white text-black'
                    }`}
                  >
                    {currentReel.isFollowing ? 'مُتابَع' : 'متابعة'}
                  </button>
                )}
              </div>

              <div className="mb-2.5">
                <p
                  onClick={() => setIsCaptionExpanded(!isCaptionExpanded)}
                  className={`text-xs text-white/95 leading-relaxed font-medium cursor-pointer ${
                    isCaptionExpanded ? 'line-clamp-none' : 'line-clamp-2'
                  }`}
                >
                  {currentReel.caption}
                </p>
              </div>

              <div className="flex items-center gap-2 text-xs text-white/90 bg-black/40 w-fit max-w-full px-3 py-1 rounded-full backdrop-blur-md border border-white/10">
                <Music2 className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate max-w-[220px]">{currentReel.musicTitle}</span>
              </div>
            </div>
          </div>

          {/* Progress Bar */}
          <div className="absolute bottom-0 inset-x-0 h-1 bg-white/20 z-20 pointer-events-none">
            <div className="h-full bg-white transition-all duration-100" style={{ width: `${videoProgress}%` }} />
          </div>

          {/* Desktop Navigation */}
          {reels.length > 1 && (
            <>
              <div className="hidden lg:flex absolute -end-16 top-1/2 -translate-y-1/2 z-30 flex-col gap-3">
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    goToPrev();
                  }}
                  aria-label="الريلز السابق"
                  className="p-3 bg-zinc-900/85 hover:bg-zinc-800 text-white rounded-full shadow-xl"
                >
                  <ChevronUp className="w-6 h-6" />
                </button>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    goToNext();
                  }}
                  aria-label="الريلز التالي"
                  className="p-3 bg-zinc-900/85 hover:bg-zinc-800 text-white rounded-full shadow-xl"
                >
                  <ChevronDown className="w-6 h-6" />
                </button>
              </div>

              {/* Mobile / Tablet Quick Switcher */}
              <div className="lg:hidden absolute top-16 end-3 z-20 flex flex-col gap-1.5 pointer-events-auto">
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    goToPrev();
                  }}
                  aria-label="الريلز السابق"
                  className="p-2 bg-black/45 hover:bg-black/65 text-white rounded-full backdrop-blur-md border border-white/10"
                >
                  <ChevronUp className="w-4 h-4" />
                </button>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    goToNext();
                  }}
                  aria-label="الريلز التالي"
                  className="p-2 bg-black/45 hover:bg-black/65 text-white rounded-full backdrop-blur-md border border-white/10"
                >
                  <ChevronDown className="w-4 h-4" />
                </button>
              </div>
            </>
          )}

          {/* Persistent Comments Bottom Sheet */}
          {showCommentsSheet && (
            <div
              onClick={(e) => e.stopPropagation()}
              className={`absolute inset-x-0 top-1/4 bg-zinc-950/95 backdrop-blur-2xl rounded-t-3xl border-t border-zinc-800 z-40 p-4 flex flex-col justify-between text-white shadow-2xl ${
                isFullscreen ? 'bottom-0' : 'bottom-16 md:bottom-0'
              }`}
            >
              <div>
                <div className="w-12 h-1.5 bg-zinc-700 rounded-full mx-auto mb-3" />
                <div className="flex items-center justify-between pb-3 border-b border-zinc-800">
                  <div className="flex items-center gap-2">
                    <MessageCircle className="w-4 h-4 text-blue-400" />
                    <h4 className="text-sm font-bold">
                      التعليقات ({currentComments.length})
                    </h4>
                  </div>
                  <button
                    onClick={() => setShowCommentsSheet(false)}
                    className="p-1 hover:bg-zinc-800 rounded-full text-zinc-400 hover:text-white"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto space-y-4 py-3 divide-y divide-zinc-800/60">
                {currentReel && loadingReelComments[currentReel.id] && currentComments.length === 0 ? (
                  <div className="py-12 flex flex-col items-center justify-center gap-2 text-zinc-400 text-xs">
                    <Loader2 className="w-6 h-6 animate-spin text-blue-400" />
                    <span>جاري تحميل التعليقات...</span>
                  </div>
                ) : currentComments.length > 0 ? (
                  <>
                    {currentComments.map((comm) => (
                      <div key={comm.id} className="pt-3 flex items-start justify-between gap-3 text-xs">
                        <div className="flex items-start gap-2.5 min-w-0 flex-1">
                          <img
                            src={comm.authorAvatar}
                            alt={comm.authorName}
                            className="w-8 h-8 rounded-full object-cover shrink-0 ring-1 ring-zinc-700"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2 mb-0.5">
                              <span className="font-bold text-white text-xs">{comm.authorName}</span>
                              <span className="text-[10px] text-zinc-400">{comm.createdAt}</span>
                            </div>
                            <p className="text-zinc-200 leading-relaxed break-words">{comm.text}</p>
                          </div>
                        </div>

                        <button
                          onClick={() => toggleLikeReelComment(comm.id)}
                          className="flex flex-col items-center gap-0.5 pt-1 text-zinc-400 hover:text-rose-400"
                        >
                          <Heart className={`w-3.5 h-3.5 ${comm.isLiked ? 'text-rose-500 fill-rose-500' : ''}`} />
                          {comm.likes > 0 && (
                            <span className="text-[9px] font-bold tabular-nums">{comm.likes}</span>
                          )}
                        </button>
                      </div>
                    ))}
                    {currentReel && hasMoreReelComments[currentReel.id] && (
                      <div className="pt-3">
                        <button
                          type="button"
                          onClick={() => loadMoreReelComments(currentReel.id)}
                          disabled={Boolean(loadingReelComments[currentReel.id])}
                          className="w-full py-2.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-xs font-bold text-blue-400 disabled:opacity-50 flex items-center justify-center gap-2"
                        >
                          {loadingReelComments[currentReel.id] && (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          )}
                          <span>تحميل المزيد من التعليقات</span>
                        </button>
                      </div>
                    )}
                  </>
                ) : (
                  <div className="py-12 text-center text-zinc-400 text-xs">
                    لا توجد تعليقات بعد، كن أول من يعلّق!
                  </div>
                )}
              </div>

              <div className="pt-2 border-t border-zinc-800">
                <div className="flex items-center justify-between px-2 pb-2">
                  {quickEmojis.map((emoji) => (
                    <button
                      key={emoji}
                      onClick={() => setCommentInput((prev) => prev + emoji)}
                      className="text-lg hover:scale-125 transition-transform"
                    >
                      {emoji}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-2">
                  <img
                    src={user?.avatar}
                    alt={user?.name}
                    className="w-8 h-8 rounded-full object-cover shrink-0"
                  />
                  <input
                    type="text"
                    value={commentInput}
                    onChange={(e) => setCommentInput(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleAddComment()}
                    placeholder={`إضافة تعليق كـ ${user?.name || ''}...`}
                    className="flex-1 bg-zinc-900 rounded-full px-4 py-2.5 text-xs text-white placeholder-zinc-400 border border-zinc-800 focus:outline-none focus:border-blue-500"
                  />
                  <button
                    onClick={handleAddComment}
                    disabled={!commentInput.trim()}
                    className="p-2.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-40 text-white rounded-full"
                  >
                    <Send className="w-4 h-4 -rotate-45" />
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Share Sheet */}
          {showShareSheet && (
            <div
              onClick={(e) => e.stopPropagation()}
              className={`absolute inset-x-0 bg-zinc-950/95 backdrop-blur-2xl rounded-t-3xl border-t border-zinc-800 z-40 p-5 text-white shadow-2xl ${
                isFullscreen ? 'bottom-0' : 'bottom-16 md:bottom-0'
              }`}
            >
              <div className="flex items-center justify-between pb-3 mb-3 border-b border-zinc-800">
                <h4 className="text-sm font-bold flex items-center gap-2">
                  <Share2 className="w-4 h-4 text-blue-400" />
                  مشاركة الريلز
                </h4>
                <button onClick={() => setShowShareSheet(false)} className="text-zinc-400 hover:text-white">
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="grid grid-cols-3 gap-2.5 my-3">
                <button
                  onClick={handleCopyLink}
                  className="flex flex-col items-center gap-1.5 p-3 bg-zinc-900 rounded-2xl text-[11px] font-bold"
                >
                  <Check className="w-5 h-5 text-blue-400" />
                  <span>نسخ الرابط</span>
                </button>
                <button
                  onClick={handleDownloadWithWatermark}
                  className="flex flex-col items-center gap-1.5 p-3 bg-zinc-900 rounded-2xl text-[11px] font-bold"
                >
                  <Download className="w-5 h-5 text-emerald-400" />
                  <span>تنزيل بعلامة</span>
                </button>
                <button
                  onClick={handleNativeShare}
                  className="flex flex-col items-center gap-1.5 p-3 bg-zinc-900 rounded-2xl text-[11px] font-bold"
                >
                  <Share2 className="w-5 h-5 text-sky-400" />
                  <span>مشاركة...</span>
                </button>
              </div>
            </div>
          )}

          {/* Options Sheet */}
          {showOptionsSheet && (
            <div
              onClick={(e) => e.stopPropagation()}
              className={`absolute inset-x-0 bg-zinc-950/95 backdrop-blur-2xl rounded-t-3xl border-t border-zinc-800 z-40 p-4 space-y-2 text-white shadow-2xl ${
                isFullscreen ? 'bottom-0' : 'bottom-16 md:bottom-0'
              }`}
            >
              <button
                onClick={handleCopyLink}
                className="w-full flex items-center gap-3 p-3.5 bg-zinc-900 hover:bg-zinc-800 rounded-xl text-xs font-bold"
              >
                <Share2 className="w-4 h-4 text-blue-400" />
                <span>نسخ رابط الريلز</span>
              </button>
              <button
                onClick={handleDownloadWithWatermark}
                className="w-full flex items-center gap-3 p-3.5 bg-zinc-900 hover:bg-zinc-800 rounded-xl text-xs font-bold"
              >
                <Sparkles className="w-4 h-4 text-emerald-400" />
                <span>تنزيل الفيديو بالعلامة المائية</span>
              </button>
              {currentReel.isUserUploaded && (
                <button
                  onClick={handleDeleteCurrentReel}
                  className="w-full flex items-center gap-3 p-3.5 bg-rose-950/40 text-rose-400 rounded-xl text-xs font-bold"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>حذف هذا الريلز</span>
                </button>
              )}
              <button
                onClick={() => {
                  setShowOptionsSheet(false);
                  onOpenReport(currentReel.id);
                }}
                className="w-full flex items-center gap-3 p-3.5 bg-zinc-900 text-rose-400 rounded-xl text-xs font-bold"
              >
                <Flag className="w-4 h-4" />
                <span>إبلاغ عن محتوى غير لائق</span>
              </button>
              <button
                onClick={() => setShowOptionsSheet(false)}
                className="w-full p-3 text-center text-xs font-bold text-zinc-400"
              >
                إلغاء
              </button>
            </div>
          )}
        </>
      )}

      {toastMessage && (
        <div className="absolute top-16 inset-x-4 mx-auto max-w-xs bg-zinc-900/95 text-white text-xs font-bold px-4 py-2.5 rounded-2xl border border-white/15 shadow-2xl z-50 text-center flex items-center justify-center gap-2">
          <Check className="w-4 h-4 text-emerald-400" />
          <span>{toastMessage}</span>
        </div>
      )}
    </div>

      {/* Upload Reel Modal (rendered outside z-30 container so it always sits above mobile bottom bar) */}
      {showUploadModal && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="fixed inset-0 z-[60] bg-black/80 backdrop-blur-md flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
        >
          <div className="bg-[#0d0d10] border border-zinc-800 rounded-3xl w-full max-w-md max-h-[92dvh] p-4 sm:p-5 text-white shadow-2xl flex flex-col gap-3.5 overflow-hidden">
            <div className="flex items-center justify-between pb-3 border-b border-zinc-800 shrink-0">
              <h3 className="font-bold text-base flex items-center gap-2">
                <Camera className="w-5 h-5 text-blue-400" />
                نشر ريلز جديد من جهازك
              </h3>
              <button
                onClick={() => {
                  setShowUploadModal(false);
                  setUploadVideoFile(null);
                  setUploadVideoPreview(null);
                }}
                className="text-zinc-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto space-y-3.5 pe-0.5">
              {uploadVideoPreview && (
                <div className="relative w-full h-48 sm:h-56 bg-black rounded-2xl overflow-hidden border border-zinc-800">
                  <video src={uploadVideoPreview} controls className="w-full h-full object-contain" />
                </div>
              )}

              <textarea
                value={uploadCaption}
                onChange={(e) => setUploadCaption(e.target.value)}
                placeholder="اكتب وصفاً للريلز..."
                rows={3}
                className="w-full bg-zinc-900 rounded-xl p-3 text-xs text-white placeholder-zinc-400 border border-zinc-800 focus:outline-none"
              />

              <input
                type="text"
                value={uploadMusic}
                onChange={(e) => setUploadMusic(e.target.value)}
                placeholder={`الصوت الأصلي - ${user?.name || ''}`}
                className="w-full bg-zinc-900 rounded-xl px-3 py-2.5 text-xs text-white placeholder-zinc-400 border border-zinc-800 focus:outline-none"
              />

              <p className="text-[11px] text-zinc-400">
                الحد الأقصى لحجم الفيديو: 45 ميجابايت • يظهر لجميع المستخدمين فور النشر
              </p>

              {uploadError && (
                <div className="px-3 py-2 bg-rose-500/15 border border-rose-500/30 text-rose-400 rounded-xl text-xs font-semibold">
                  {uploadError}
                </div>
              )}

              {isUploading && (
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[11px] text-zinc-400">
                    <span>جاري رفع الفيديو ومشاركته مع الجميع...</span>
                    <span className="font-bold text-blue-400 tabular-nums">{uploadProgress}%</span>
                  </div>
                  <div className="w-full h-1.5 bg-zinc-800 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-blue-500 rounded-full transition-all"
                      style={{ width: `${Math.max(5, uploadProgress)}%` }}
                    />
                  </div>
                </div>
              )}
            </div>

            <div className="flex items-center gap-3 pt-2 border-t border-zinc-800 shrink-0">
              <button
                disabled={isUploading}
                onClick={() => {
                  setShowUploadModal(false);
                  setUploadVideoFile(null);
                  setUploadVideoPreview(null);
                  setUploadError(null);
                }}
                className="flex-1 py-2.5 bg-zinc-900 text-xs font-bold rounded-xl disabled:opacity-50"
              >
                إلغاء
              </button>
              <button
                onClick={handlePublishReel}
                disabled={isUploading}
                className="flex-1 py-2.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-xs font-bold rounded-xl flex items-center justify-center gap-2"
              >
                {isUploading && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>{isUploading ? `جاري النشر... ${uploadProgress}%` : 'نشر الريلز الآن'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Watermark Modal (Mandatory Watermark Export) */}
      {showWatermarkModal && currentReel && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="fixed inset-0 z-[60] bg-black/85 backdrop-blur-md flex items-center justify-center p-4"
        >
          <div className="bg-[#0d0d10] border border-zinc-800 rounded-3xl w-full max-w-sm p-6 text-white shadow-2xl flex flex-col items-center text-center gap-4 max-h-[90dvh] overflow-y-auto">
            <ShieldCheck className="w-10 h-10 text-blue-400 shrink-0" />
            <div className="space-y-1">
              <h3 className="text-base font-bold">تنزيل الفيديو بالعلامة المائية</h3>
              <p className="text-[11px] text-zinc-400 leading-relaxed">
                يتم دمج العلامة المائية لمنصة وصول تلقائياً مع كل عملية تنزيل لحماية حقوق الناشر.
              </p>
            </div>

            {watermarkError ? (
              <div className="w-full px-3 py-2.5 bg-rose-500/15 border border-rose-500/30 text-rose-300 rounded-xl text-xs font-semibold leading-relaxed">
                {watermarkError}
              </div>
            ) : watermarkReady ? (
              <div className="w-full space-y-3">
                <div className="px-3 py-2.5 bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 rounded-xl text-xs font-semibold flex items-center justify-center gap-2">
                  <Check className="w-4 h-4 shrink-0" />
                  <span>الفيديو جاهز الآن بالعلامة المائية!</span>
                </div>

                <a
                  href={watermarkReady.downloadUrl}
                  download={watermarkReady.fileName}
                  onClick={() => showToast('بدأ حفظ الفيديو في جهازك...')}
                  className="w-full py-3 px-4 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl flex items-center justify-center gap-2 shadow-lg"
                >
                  <Download className="w-4 h-4" />
                  <span>حفظ الفيديو في الجهاز</span>
                </a>

                {typeof navigator !== 'undefined' && typeof navigator.share === 'function' && (
                  <button
                    type="button"
                    onClick={handleShareWatermarkedFile}
                    className="w-full py-2.5 px-4 bg-zinc-800 hover:bg-zinc-700 text-white text-xs font-bold rounded-xl flex items-center justify-center gap-2"
                  >
                    <Share2 className="w-4 h-4" />
                    <span>مشاركة / حفظ في الهاتف</span>
                  </button>
                )}

                {typeof window !== 'undefined' && window.self !== window.top && (
                  <div className="p-2.5 bg-amber-500/10 border border-amber-500/30 rounded-xl text-[11px] text-amber-200 leading-relaxed space-y-2">
                    <p>
                      إذا حظر Chrome التنزيل داخل نافذة المعاينة، افتح التطبيق مباشرة في متصفح Chrome:
                    </p>
                    <a
                      href={window.location.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full py-2 px-3 bg-amber-500/20 hover:bg-amber-500/30 text-amber-100 font-bold rounded-lg flex items-center justify-center gap-1.5"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>فتح التطبيق في متصفح Chrome</span>
                    </a>
                  </div>
                )}
              </div>
            ) : (
              <div className="w-full space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-zinc-400 flex items-center gap-1.5">
                    {isWatermarking && <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-400" />}
                    <span>{watermarkStatus || 'جاري المعالجة...'}</span>
                  </span>
                  <span className="text-blue-400 font-bold tabular-nums">{watermarkProgress}%</span>
                </div>
                <div className="w-full h-2 bg-zinc-800 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-blue-500 rounded-full transition-all"
                    style={{ width: `${Math.max(5, watermarkProgress)}%` }}
                  />
                </div>
              </div>
            )}

            <div className="w-full flex gap-2">
              <button
                onClick={closeWatermarkModal}
                className="flex-1 py-2.5 bg-zinc-900 hover:bg-zinc-800 text-xs font-bold rounded-xl"
              >
                {isWatermarking ? 'إلغاء' : 'إغلاق'}
              </button>
              {watermarkError && (
                <button
                  onClick={handleDownloadWithWatermark}
                  className="flex-1 py-2.5 bg-blue-600 hover:bg-blue-700 text-xs font-bold rounded-xl"
                >
                  إعادة المحاولة
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
};
