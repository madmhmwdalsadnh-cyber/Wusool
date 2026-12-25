import React, { useState, useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { useSocial, Post } from '../context/SocialContext';
import { translations } from '../utils/translations';
import { copyTextSafely } from '../utils/clipboard';
import { getShareableAppOrigin } from '../utils/shareUrl';
import { DEFAULT_AVATAR } from '../utils/defaultAssets';
import {
  REACTIONS,
  REACTION_MAP,
  ReactionType,
  ParticleBurst,
  createParticleBurst,
  ReactionParticlesOverlay,
} from './ReactionParticles';
import {
  Heart,
  MessageCircle,
  Share2,
  CheckCircle,
  Flag,
  Send,
  Twitter,
  Copy,
  ExternalLink,
  Trash2,
  MoreHorizontal,
  Eye,
  SmilePlus,
  Loader2,
} from 'lucide-react';

interface PostCardProps {
  post: Post;
  onOpenReport: (postId: string) => void;
  onStartChat?: (author: any) => void;
  onOpenProfile?: (userId: string) => void;
}

export const PostCard: React.FC<PostCardProps> = ({
  post,
  onOpenReport,
  onStartChat,
  onOpenProfile,
}) => {
  const {
    lang,
    toggleLikePost,
    deletePost,
    incrementPostView,
    postComments,
    hasMorePostComments,
    loadingPostComments,
    loadPostComments,
    loadMorePostComments,
    addPostComment,
    user,
  } = useSocial();
  const t = translations[lang];
  const [showShareMenu, setShowShareMenu] = useState(false);
  const [showOptionsMenu, setShowOptionsMenu] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [showComments, setShowComments] = useState(false);
  const [commentInput, setCommentInput] = useState('');
  const [copySuccess, setCopySuccess] = useState(false);

  // Floating particles & reaction picker state
  const [bursts, setBursts] = useState<ParticleBurst[]>([]);
  const [showReactionTray, setShowReactionTray] = useState(false);
  const [selectedReaction, setSelectedReaction] = useState<ReactionType>(() => {
    try {
      const saved = localStorage.getItem(`wusool_post_reaction_${user?.id || 'guest'}_${post.id}`);
      if (saved && saved in REACTION_MAP) return saved as ReactionType;
    } catch {
      // ignore
    }
    return 'like';
  });

  const articleRef = useRef<HTMLElement | null>(null);
  const likeBtnRef = useRef<HTMLButtonElement | null>(null);
  const reactionWrapRef = useRef<HTMLDivElement | null>(null);
  const hoverCloseTimer = useRef<number | null>(null);
  const longPressTimer = useRef<number | null>(null);
  const lastTouchTap = useRef<{ time: number; x: number; y: number }>({ time: 0, x: 0, y: 0 });
  const burstTimeoutsRef = useRef<number[]>([]);

  const isOwnPost = Boolean(user && post.author.id === user.id);
  const realComments = postComments[post.id] || [];

  const spawnBurst = useCallback(
    (mode: 'doubleTap' | 'button', reaction: ReactionType, clientX?: number, clientY?: number) => {
      const articleEl = articleRef.current;
      if (!articleEl) return;
      const articleRect = articleEl.getBoundingClientRect();

      let x = articleRect.width / 2;
      let y = articleRect.height / 2;

      if (typeof clientX === 'number' && typeof clientY === 'number') {
        x = clientX - articleRect.left;
        y = clientY - articleRect.top;
      } else if (mode === 'button' && likeBtnRef.current) {
        const btnRect = likeBtnRef.current.getBoundingClientRect();
        x = btnRect.left - articleRect.left + btnRect.width / 2;
        y = btnRect.top - articleRect.top + btnRect.height / 2;
      }

      const newBurst = createParticleBurst(mode, reaction, x, y);
      setBursts((prev) => [...prev.slice(-6), newBurst]);

      const timeoutId = window.setTimeout(() => {
        setBursts((prev) => prev.filter((b) => b.id !== newBurst.id));
      }, 1150);
      burstTimeoutsRef.current.push(timeoutId);
    },
    []
  );

  useEffect(() => {
    return () => {
      burstTimeoutsRef.current.forEach((id) => window.clearTimeout(id));
      if (hoverCloseTimer.current) window.clearTimeout(hoverCloseTimer.current);
      if (longPressTimer.current) window.clearTimeout(longPressTimer.current);
    };
  }, []);

  useEffect(() => {
    if (!showReactionTray) return;
    const handleOutside = (e: PointerEvent) => {
      if (reactionWrapRef.current && !reactionWrapRef.current.contains(e.target as Node)) {
        setShowReactionTray(false);
      }
    };
    document.addEventListener('pointerdown', handleOutside);
    return () => document.removeEventListener('pointerdown', handleOutside);
  }, [showReactionTray]);

  const saveReactionType = (reaction: ReactionType) => {
    setSelectedReaction(reaction);
    try {
      localStorage.setItem(`wusool_post_reaction_${user?.id || 'guest'}_${post.id}`, reaction);
    } catch {
      // ignore
    }
  };

  const triggerDoubleTapLike = (clientX: number, clientY: number) => {
    window.getSelection()?.removeAllRanges();
    const activeReaction = post.isLiked ? selectedReaction : 'like';
    spawnBurst('doubleTap', activeReaction, clientX, clientY);
    if (!post.isLiked) {
      saveReactionType('like');
      toggleLikePost(post.id);
    }
  };

  const handleBodyDoubleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    if (target.closest('button, a, input, textarea')) return;
    triggerDoubleTapLike(e.clientX, e.clientY);
  };

  const handleBodyPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'touch') return;
    const target = e.target as HTMLElement;
    if (target.closest('button, a, input, textarea')) return;

    const now = Date.now();
    const dt = now - lastTouchTap.current.time;
    const dist = Math.hypot(
      e.clientX - lastTouchTap.current.x,
      e.clientY - lastTouchTap.current.y
    );

    if (dt < 320 && dist < 44) {
      lastTouchTap.current = { time: 0, x: 0, y: 0 };
      triggerDoubleTapLike(e.clientX, e.clientY);
    } else {
      lastTouchTap.current = { time: now, x: e.clientX, y: e.clientY };
    }
  };

  const handleMainLikeClick = () => {
    if (!post.isLiked) {
      spawnBurst('button', selectedReaction);
    }
    toggleLikePost(post.id);
    setShowReactionTray(false);
  };

  const handlePickReaction = (reaction: ReactionType) => {
    saveReactionType(reaction);
    setShowReactionTray(false);
    spawnBurst('button', reaction);
    if (!post.isLiked) {
      toggleLikePost(post.id);
    }
  };

  const handleAddComment = async () => {
    const clean = commentInput.trim();
    if (!clean) return;
    setCommentInput('');
    await addPostComment(post.id, clean);
  };

  const handleCopyLink = async () => {
    const ok = await copyTextSafely(`${getShareableAppOrigin()}/?post=${post.id}`);
    if (ok) {
      setCopySuccess(true);
      setTimeout(() => setCopySuccess(false), 2000);
    }
  };

  const handleDelete = async () => {
    setIsDeleting(true);
    try {
      await deletePost(post.id);
    } finally {
      setIsDeleting(false);
      setShowDeleteConfirm(false);
    }
  };

  const hasTrackedViewRef = useRef(false);
  useEffect(() => {
    if (isOwnPost || hasTrackedViewRef.current) return;
    const el = articleRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;

    let timer: number | null = null;
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries.some((entry) => entry.isIntersecting);
        if (visible && !timer) {
          timer = window.setTimeout(() => {
            hasTrackedViewRef.current = true;
            incrementPostView(post.id);
            observer.disconnect();
          }, 1200);
        } else if (!visible && timer) {
          window.clearTimeout(timer);
          timer = null;
        }
      },
      { threshold: 0.5 }
    );

    observer.observe(el);
    return () => {
      if (timer) window.clearTimeout(timer);
      observer.disconnect();
    };
  }, [post.id, isOwnPost, incrementPostView]);

  const hasLoadedCommentsOnce = Object.prototype.hasOwnProperty.call(postComments, post.id);
  useEffect(() => {
    if (showComments && !hasLoadedCommentsOnce) {
      loadPostComments(post.id);
    }
  }, [showComments, hasLoadedCommentsOnce, post.id, loadPostComments]);

  const handleAuthorClick = () => {
    if (onOpenProfile && post.author.id) {
      onOpenProfile(post.author.id);
    } else if (!isOwnPost && onStartChat) {
      onStartChat({
        userId: post.author.id,
        name: post.author.name,
        handle: post.author.handle,
        avatar: post.author.avatar,
        socketId: '',
        isVerified: post.author.isVerified,
        phoneVerified: false,
        interests: [],
      });
    }
  };

  const activeMeta = REACTION_MAP[selectedReaction] || REACTION_MAP.like;

  return (
    <>
      <article
        ref={articleRef}
        className="relative w-full bg-white dark:bg-[#0d0d10] border border-slate-200/80 dark:border-zinc-800/80 rounded-2xl shadow-sm overflow-visible mb-5"
      >
        <ReactionParticlesOverlay bursts={bursts} heroSize="md" />
        <div className="p-4 flex items-center justify-between">
          <button
            type="button"
            onClick={handleAuthorClick}
            className="flex items-center gap-3 text-start hover:opacity-85 transition-opacity"
          >
            <img
              src={post.author.avatar || DEFAULT_AVATAR}
              alt={post.author.name}
              referrerPolicy="no-referrer"
              onError={(e) => {
                if (e.currentTarget.src !== DEFAULT_AVATAR) {
                  e.currentTarget.src = DEFAULT_AVATAR;
                }
              }}
              className="w-10 h-10 rounded-full object-cover ring-1 ring-slate-200 dark:ring-zinc-700"
            />
            <div>
              <div className="flex items-center gap-1.5">
                <span className="font-bold text-sm text-slate-900 dark:text-white">
                  {post.author.name}
                </span>
                {post.author.isVerified && (
                  <CheckCircle className="w-4 h-4 text-blue-500 shrink-0" />
                )}
              </div>
              <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                <span dir="ltr">{post.author.handle}</span>
                <span>·</span>
                <span>{post.createdAt}</span>
              </div>
            </div>
          </button>

          <div className="flex items-center gap-1 relative">
            {isOwnPost && (
              <button
                onClick={() => setShowDeleteConfirm(true)}
                title={t.deletePost}
                className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors flex items-center gap-1 text-xs"
              >
                <Trash2 className="w-4 h-4 text-rose-500" />
                <span className="hidden sm:inline font-medium text-rose-500 text-[11px]">{t.deletePost}</span>
              </button>
            )}

            <button
              onClick={() => setShowOptionsMenu(!showOptionsMenu)}
              className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-lg hover:bg-slate-100 dark:hover:bg-zinc-900 transition-colors"
            >
              <MoreHorizontal className="w-4 h-4" />
            </button>

            {showOptionsMenu && (
              <div className="absolute end-0 top-full mt-1.5 w-48 bg-white dark:bg-zinc-900 rounded-2xl shadow-xl border border-slate-200 dark:border-zinc-800 p-1.5 z-30">
                {isOwnPost ? (
                  <button
                    onClick={() => {
                      setShowOptionsMenu(false);
                      setShowDeleteConfirm(true);
                    }}
                    className="w-full flex items-center gap-2 px-3 py-2 text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 rounded-xl"
                  >
                    <Trash2 className="w-4 h-4" />
                    <span>{t.deletePost}</span>
                  </button>
                ) : (
                  <>
                    {onStartChat && (
                      <button
                        onClick={() => {
                          setShowOptionsMenu(false);
                          onStartChat({
                            userId: post.author.id,
                            name: post.author.name,
                            handle: post.author.handle,
                            avatar: post.author.avatar,
                            socketId: '',
                            isVerified: post.author.isVerified,
                            phoneVerified: false,
                            interests: [],
                          });
                        }}
                        className="w-full flex items-center gap-2 px-3 py-2 text-xs text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-500/10 rounded-xl font-medium"
                      >
                        <MessageCircle className="w-4 h-4 text-blue-500" />
                        <span>مراسلة الكاتب</span>
                      </button>
                    )}
                    <button
                      onClick={() => {
                        setShowOptionsMenu(false);
                        onOpenReport(post.id);
                      }}
                      className="w-full flex items-center gap-2 px-3 py-2 text-xs text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-zinc-800 rounded-xl"
                    >
                      <Flag className="w-4 h-4 text-amber-500" />
                      <span>{t.report}</span>
                    </button>
                  </>
                )}

                <button
                  onClick={() => {
                    handleCopyLink();
                    setShowOptionsMenu(false);
                  }}
                  className="w-full flex items-center gap-2 px-3 py-2 text-xs text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-zinc-800 rounded-xl border-t border-slate-100 dark:border-zinc-800 mt-1"
                >
                  <Copy className="w-4 h-4 text-blue-500" />
                  <span>{copySuccess ? t.linkCopied : t.copyLink}</span>
                </button>
              </div>
            )}
          </div>
        </div>

        <div
          onDoubleClick={handleBodyDoubleClick}
          onPointerUp={handleBodyPointerUp}
          className="cursor-pointer select-text"
        >
          <div className="px-4 pb-3">
            <p dir="auto" className="text-sm text-slate-800 dark:text-slate-200 leading-relaxed whitespace-pre-line">
              {post.content}
            </p>

            {post.tags && post.tags.length > 0 && (
              <div className="flex flex-wrap gap-2 mt-2.5 text-xs font-medium text-blue-600 dark:text-blue-400">
                {post.tags.map((tag, idx) => (
                  <span key={idx}>#{tag}</span>
                ))}
              </div>
            )}
          </div>

          {post.image && (
            <div className="relative w-full max-h-[460px] overflow-hidden bg-slate-100 dark:bg-zinc-950 select-none">
              <img
                src={post.image}
                alt="Post media"
                referrerPolicy="no-referrer"
                draggable={false}
                className="w-full h-full object-cover"
              />
            </div>
          )}
        </div>

        <div className="px-4 py-2.5 border-t border-slate-100 dark:border-zinc-800/80 flex items-center justify-between text-xs text-slate-600 dark:text-zinc-400">
          <div
            ref={reactionWrapRef}
            onMouseEnter={() => {
              if (hoverCloseTimer.current) window.clearTimeout(hoverCloseTimer.current);
              setShowReactionTray(true);
            }}
            onMouseLeave={() => {
              hoverCloseTimer.current = window.setTimeout(() => {
                setShowReactionTray(false);
              }, 220);
            }}
            className="relative flex items-center gap-0.5"
          >
            <AnimatePresence>
              {showReactionTray && (
                <motion.div
                  initial={{ opacity: 0, y: 10, scale: 0.9 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 6, scale: 0.92 }}
                  transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                  className="absolute bottom-full start-0 mb-2 z-40 flex items-center gap-1 px-2 py-1.5 bg-white/95 dark:bg-zinc-900/95 backdrop-blur-xl border border-slate-200/90 dark:border-zinc-700/90 rounded-full shadow-2xl"
                >
                  {REACTIONS.map((reaction, idx) => {
                    const isSelected = post.isLiked && selectedReaction === reaction.type;
                    return (
                      <motion.button
                        key={reaction.type}
                        type="button"
                        initial={{ opacity: 0, y: 8, scale: 0.6 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        transition={{
                          delay: idx * 0.025,
                          type: 'spring',
                          stiffness: 480,
                          damping: 22,
                        }}
                        whileHover={{ scale: 1.32, y: -4 }}
                        whileTap={{ scale: 0.9 }}
                        onClick={(e) => {
                          e.stopPropagation();
                          handlePickReaction(reaction.type);
                        }}
                        title={lang === 'ar' ? reaction.labelAr : reaction.labelEn}
                        aria-label={lang === 'ar' ? reaction.labelAr : reaction.labelEn}
                        className={`w-9 h-9 flex items-center justify-center rounded-full text-lg transition-colors ${
                          isSelected
                            ? `${reaction.accentBg} ring-2 ring-current ${reaction.accentText}`
                            : 'hover:bg-slate-100 dark:hover:bg-zinc-800'
                        }`}
                      >
                        <span className="leading-none select-none">{reaction.emoji}</span>
                      </motion.button>
                    );
                  })}
                </motion.div>
              )}
            </AnimatePresence>

            <button
              ref={likeBtnRef}
              type="button"
              onClick={handleMainLikeClick}
              onPointerDown={() => {
                longPressTimer.current = window.setTimeout(() => {
                  setShowReactionTray(true);
                }, 380);
              }}
              onPointerUp={() => {
                if (longPressTimer.current) window.clearTimeout(longPressTimer.current);
              }}
              onPointerCancel={() => {
                if (longPressTimer.current) window.clearTimeout(longPressTimer.current);
              }}
              className={`min-h-[40px] flex items-center gap-1.5 py-1.5 px-2.5 rounded-lg font-medium transition-colors active:scale-95 ${
                post.isLiked
                  ? `${activeMeta.accentText} ${activeMeta.accentBg} font-bold`
                  : 'hover:bg-slate-100 dark:hover:bg-zinc-900 text-slate-600 dark:text-slate-300'
              }`}
            >
              <motion.span
                key={post.isLiked ? `liked-${selectedReaction}` : 'unliked'}
                initial={post.isLiked ? { scale: 0.5, rotate: -14 } : { scale: 1 }}
                animate={{ scale: 1, rotate: 0 }}
                transition={{ type: 'spring', stiffness: 520, damping: 18 }}
                className="inline-flex items-center justify-center"
              >
                {post.isLiked && selectedReaction !== 'like' ? (
                  <span className="text-base leading-none">{activeMeta.emoji}</span>
                ) : (
                  <Heart className={`w-4 h-4 ${post.isLiked ? 'fill-rose-500 text-rose-500' : ''}`} />
                )}
              </motion.span>
              <span className="tabular-nums">{post.likes}</span>
            </button>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setShowReactionTray((prev) => !prev);
              }}
              aria-label={lang === 'ar' ? 'اختيار تفاعل' : 'Choose reaction'}
              title={lang === 'ar' ? 'اختيار تفاعل' : 'Choose reaction'}
              className={`min-h-[40px] min-w-[34px] flex items-center justify-center rounded-lg transition-colors ${
                showReactionTray
                  ? 'bg-slate-100 dark:bg-zinc-800 text-blue-500'
                  : 'text-slate-400 hover:text-slate-600 dark:hover:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-900'
              }`}
            >
              <SmilePlus className="w-3.5 h-3.5" />
            </button>
          </div>

          <button
            onClick={() => setShowComments(!showComments)}
            className="flex items-center gap-1.5 py-1.5 px-2.5 rounded-lg hover:bg-slate-100 dark:hover:bg-zinc-900 transition-colors"
          >
            <MessageCircle className="w-4 h-4" />
            <span className="tabular-nums">{Math.max(post.commentsCount, realComments.length)}</span>
          </button>

          <div className="relative">
            <button
              onClick={() => setShowShareMenu(!showShareMenu)}
              className="flex items-center gap-1.5 py-1.5 px-2.5 rounded-lg hover:bg-slate-100 dark:hover:bg-zinc-900 transition-colors"
            >
              <Share2 className="w-4 h-4" />
              <span className="tabular-nums">{post.sharesCount}</span>
            </button>

            {showShareMenu && (
              <div className="absolute end-0 bottom-full mb-2 w-56 bg-white dark:bg-[#0d0d10] rounded-2xl shadow-xl border border-slate-200 dark:border-zinc-800 p-2 z-30">
                <p className="text-[11px] font-bold text-slate-400 px-2 py-1 uppercase tracking-wider">
                  {t.crossShare}
                </p>
                <a
                  href={`https://twitter.com/intent/tweet?text=${encodeURIComponent(post.content.slice(0, 100))}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => setShowShareMenu(false)}
                  className="w-full flex items-center gap-2 px-3 py-2 text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-zinc-900 rounded-lg"
                >
                  <Twitter className="w-4 h-4 text-sky-500" />
                  <span>{t.shareToX}</span>
                </a>
                <a
                  href={`https://api.whatsapp.com/send?text=${encodeURIComponent(post.content)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => setShowShareMenu(false)}
                  className="w-full flex items-center gap-2 px-3 py-2 text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-zinc-900 rounded-lg"
                >
                  <ExternalLink className="w-4 h-4 text-emerald-500" />
                  <span>{t.shareToWhatsApp}</span>
                </a>
                <button
                  onClick={handleCopyLink}
                  className="w-full flex items-center gap-2 px-3 py-2 text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-zinc-900 rounded-lg border-t border-slate-100 dark:border-zinc-800/60 mt-1"
                >
                  <Copy className="w-4 h-4 text-blue-500" />
                  <span>{copySuccess ? t.linkCopied : t.copyLink}</span>
                </button>
              </div>
            )}
          </div>

          <div
            className="flex items-center gap-1.5 py-1.5 px-2.5 rounded-lg text-slate-500 dark:text-zinc-400"
            title={t.yourViews}
          >
            <Eye className="w-4 h-4 text-blue-500" />
            <span className="tabular-nums font-semibold">{(post.viewsCount || 0).toLocaleString()}</span>
          </div>
        </div>

        {/* Real Persistent Firestore Comments Section */}
        {showComments && (
          <div className="bg-slate-50 dark:bg-zinc-950 p-4 border-t border-slate-100 dark:border-zinc-800 space-y-3">
            <div className="space-y-2 max-h-56 overflow-y-auto">
              {loadingPostComments[post.id] && realComments.length === 0 ? (
                <div className="py-4 flex items-center justify-center gap-2 text-xs text-zinc-500">
                  <Loader2 className="w-4 h-4 animate-spin text-blue-500" />
                  <span>جاري تحميل التعليقات...</span>
                </div>
              ) : realComments.length > 0 ? (
                <>
                  {realComments.map((comm) => (
                    <div
                      key={comm.id}
                      className="p-2.5 bg-white dark:bg-[#0d0d10] rounded-xl text-xs text-slate-800 dark:text-slate-200 border border-slate-100 dark:border-zinc-800 flex items-start gap-2.5"
                    >
                      <img
                        src={comm.authorAvatar}
                        alt={comm.authorName}
                        className="w-7 h-7 rounded-full object-cover shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2 mb-0.5">
                          <span className="font-bold text-slate-900 dark:text-white">
                            {comm.authorName}
                          </span>
                          <span className="text-[10px] text-zinc-400">{comm.createdAt}</span>
                        </div>
                        <p dir="auto" className="break-words">{comm.text}</p>
                      </div>
                    </div>
                  ))}
                  {hasMorePostComments[post.id] && (
                    <button
                      type="button"
                      onClick={() => loadMorePostComments(post.id)}
                      disabled={Boolean(loadingPostComments[post.id])}
                      className="w-full py-2 text-xs font-bold text-blue-600 dark:text-blue-400 hover:bg-white dark:hover:bg-zinc-900 rounded-xl border border-slate-200 dark:border-zinc-800 transition-colors disabled:opacity-50 flex items-center justify-center gap-1.5"
                    >
                      {loadingPostComments[post.id] && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      <span>تحميل المزيد من التعليقات</span>
                    </button>
                  )}
                </>
              ) : (
                <p className="text-center text-xs text-zinc-500 py-3">
                  لا توجد تعليقات بعد. كن أول من يعلق!
                </p>
              )}
            </div>

            <div className="flex gap-2 pt-2">
              <input
                type="text"
                dir="auto"
                value={commentInput}
                onChange={(e) => setCommentInput(e.target.value)}
                placeholder="اكتب تعليقاً حقيقياً..."
                className="flex-1 bg-white dark:bg-[#0d0d10] border border-slate-200 dark:border-zinc-800 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-blue-500"
                onKeyDown={(e) => e.key === 'Enter' && handleAddComment()}
              />
              <button
                onClick={handleAddComment}
                disabled={!commentInput.trim()}
                className="px-3.5 py-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-40 text-white rounded-xl text-xs font-semibold"
              >
                <Send className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </article>

      {showDeleteConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm">
          <div
            className="bg-white dark:bg-[#0d0d10] border border-slate-200 dark:border-zinc-800 rounded-3xl p-6 max-w-sm w-full shadow-2xl space-y-4"
            dir={lang === 'ar' ? 'rtl' : 'ltr'}
          >
            <div className="w-12 h-12 rounded-2xl bg-rose-50 dark:bg-rose-950/50 text-rose-500 flex items-center justify-center mx-auto">
              <Trash2 className="w-6 h-6" />
            </div>

            <div className="text-center space-y-1.5">
              <h3 className="font-bold text-base text-slate-900 dark:text-white">{t.deletePost}</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                {t.confirmDeletePost}
              </p>
            </div>

            <div className="flex gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setShowDeleteConfirm(false)}
                disabled={isDeleting}
                className="flex-1 py-2.5 px-4 rounded-xl text-xs font-semibold bg-slate-100 dark:bg-zinc-900 text-slate-700 dark:text-slate-300"
              >
                {t.cancel}
              </button>
              <button
                type="button"
                onClick={handleDelete}
                disabled={isDeleting}
                className="flex-1 py-2.5 px-4 rounded-xl text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white flex items-center justify-center gap-1.5"
              >
                <span>{isDeleting ? 'جاري الحذف...' : t.deletePost}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
