import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { useSocial } from '../context/SocialContext';
import { useRealtime } from '../context/RealtimeContext';
import { translations } from '../utils/translations';
import { updateMediaSession, clearMediaSession } from '../utils/backgroundRuntime';
import {
  ParticleBurst,
  createParticleBurst,
  ReactionParticlesOverlay,
} from './ReactionParticles';
import {
  Radio,
  Video,
  VideoOff,
  Mic,
  MicOff,
  Users,
  Heart,
  Send,
  X,
  PhoneOff,
  Eye,
  Volume2,
  VolumeX,
  MessageCircle,
  AlertCircle,
  Sparkles,
} from 'lucide-react';

const RTC_CONFIG: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ],
};

export const LiveStreamsView: React.FC = () => {
  const {
    lang,
    user,
    settings,
    liveStreams,
    liveComments,
    subscribeLiveComments,
    createLiveStreamRecord,
    endLiveStreamRecord,
    addLiveComment,
    likeLiveStreamRecord,
  } = useSocial();
  const { liveRooms, sendSocketPayload, subscribeSocketEvent } = useRealtime();
  const t = translations[lang];

  // Go-Live Modal & Host State
  const [showGoLiveModal, setShowGoLiveModal] = useState(false);
  const [streamTitle, setStreamTitle] = useState('');
  const [streamCategory, setStreamCategory] = useState('حوار وتقنية');
  const [broadcastError, setBroadcastError] = useState<string | null>(null);

  const [hostingStreamId, setHostingStreamId] = useState<string | null>(null);
  const [hostStream, setHostStream] = useState<MediaStream | null>(null);
  const [hostMicMuted, setHostMicMuted] = useState(false);
  const [hostCameraOff, setHostCameraOff] = useState(false);
  const [hostViewersCount, setHostViewersCount] = useState(0);
  const [hostLikesCount, setHostLikesCount] = useState(0);
  const [hostElapsedSec, setHostElapsedSec] = useState(0);

  // Viewer Watching State
  const [watchingStreamId, setWatchingStreamId] = useState<string | null>(null);
  const [viewerRemoteStream, setViewerRemoteStream] = useState<MediaStream | null>(null);
  const [viewerMuted, setViewerMuted] = useState(false);
  const [viewerCountMap, setViewerCountMap] = useState<Record<string, number>>({});
  const [liveLikesMap, setLiveLikesMap] = useState<Record<string, number>>({});
  const [liveChatInput, setLiveChatInput] = useState('');
  const [realtimeLiveComments, setRealtimeLiveComments] = useState<Record<string, any[]>>({});
  const [liveBursts, setLiveBursts] = useState<ParticleBurst[]>([]);

  const hostVideoRef = useRef<HTMLVideoElement | null>(null);
  const viewerVideoRef = useRef<HTMLVideoElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const hostPeersRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const viewerPcRef = useRef<RTCPeerConnection | null>(null);
  const hostStreamRef = useRef<MediaStream | null>(null);
  const liveBurstTimeoutsRef = useRef<number[]>([]);

  const spawnLiveBurst = useCallback(
    (mode: 'stream' | 'doubleTap' = 'stream', x?: number, y?: number) => {
      const stage = stageRef.current;
      const w = stage?.clientWidth || 320;
      const h = stage?.clientHeight || 360;
      const bx = typeof x === 'number' ? x : w - 42;
      const by = typeof y === 'number' ? y : h - 36;
      const burst = createParticleBurst(mode, 'like', bx, by);
      setLiveBursts((prev) => [...prev.slice(-8), burst]);
      const tId = window.setTimeout(() => {
        setLiveBursts((prev) => prev.filter((b) => b.id !== burst.id));
      }, 1600);
      liveBurstTimeoutsRef.current.push(tId);
    },
    []
  );

  // Merge active streams from Firestore + WebSocket liveRooms
  const mergedStreams = useMemo(() => {
    const map = new Map<string, any>();
    liveRooms.forEach((r) => {
      map.set(r.streamId, {
        id: r.streamId,
        hostId: r.hostUserId,
        hostName: r.hostName,
        hostHandle: r.hostHandle,
        hostAvatar: r.hostAvatar,
        title: r.title,
        category: r.category,
        viewersCount: r.viewersCount,
        likesCount: r.likesCount,
        startedAt: r.startedAt,
      });
    });
    liveStreams.forEach((s) => {
      const existing = map.get(s.id);
      if (existing) {
        map.set(s.id, {
          ...existing,
          likesCount: Math.max(existing.likesCount || 0, s.likesCount || 0),
          viewersCount: Math.max(existing.viewersCount || 0, s.viewersCount || 0),
        });
      } else {
        map.set(s.id, s);
      }
    });
    return Array.from(map.values());
  }, [liveRooms, liveStreams]);

  // Attach host preview video
  useEffect(() => {
    if (hostVideoRef.current) {
      hostVideoRef.current.srcObject = hostStream;
      if (hostStream) {
        hostVideoRef.current.play().catch(() => {});
      }
    }
  }, [hostStream, hostingStreamId]);

  // Attach viewer remote video
  useEffect(() => {
    if (viewerVideoRef.current) {
      viewerVideoRef.current.srcObject = viewerRemoteStream;
      if (viewerRemoteStream) {
        viewerVideoRef.current.play().catch(() => {});
      }
    }
  }, [viewerRemoteStream, watchingStreamId]);

  // Host live elapsed timer
  useEffect(() => {
    if (!hostingStreamId) {
      setHostElapsedSec(0);
      return;
    }
    const timer = window.setInterval(() => setHostElapsedSec((s) => s + 1), 1000);
    return () => window.clearInterval(timer);
  }, [hostingStreamId]);

  // WebSocket signaling listener for both Host and Viewer
  useEffect(() => {
    return subscribeSocketEvent(async (data) => {
      // Host: A viewer joined -> create dedicated RTCPeerConnection and send offer
      if (data.type === 'live:viewer-joined' && hostingStreamId && data.streamId === hostingStreamId) {
        setHostViewersCount(data.viewersCount || 0);
        const viewerId = data.viewerId;
        const stream = hostStreamRef.current;
        if (!viewerId || !stream) return;

        const existingPc = hostPeersRef.current.get(viewerId);
        if (existingPc) existingPc.close();

        const pc = new RTCPeerConnection(RTC_CONFIG);
        hostPeersRef.current.set(viewerId, pc);
        stream.getTracks().forEach((track) => pc.addTrack(track, stream));

        pc.onicecandidate = (ev) => {
          if (ev.candidate) {
            sendSocketPayload({
              type: 'live:signal',
              streamId: hostingStreamId,
              targetUserId: viewerId,
              signal: { candidate: ev.candidate.toJSON() },
            });
          }
        };

        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        sendSocketPayload({
          type: 'live:signal',
          streamId: hostingStreamId,
          targetUserId: viewerId,
          signal: { sdp: offer },
        });
      }

      if (data.type === 'live:viewer-left' && hostingStreamId && data.streamId === hostingStreamId) {
        setHostViewersCount(data.viewersCount || 0);
        const pc = hostPeersRef.current.get(data.viewerId);
        if (pc) {
          pc.close();
          hostPeersRef.current.delete(data.viewerId);
        }
      }

      if (data.type === 'live:viewer-count' && data.streamId) {
        setViewerCountMap((prev) => ({ ...prev, [data.streamId]: data.viewersCount || 0 }));
        if (data.streamId === hostingStreamId) {
          setHostViewersCount(data.viewersCount || 0);
        }
      }

      if (data.type === 'live:like' && data.streamId) {
        setLiveLikesMap((prev) => ({ ...prev, [data.streamId]: data.likesCount || 0 }));
        if (data.streamId === hostingStreamId) {
          setHostLikesCount(data.likesCount || 0);
        }
        if (data.streamId === (hostingStreamId || watchingStreamId)) {
          spawnLiveBurst('stream');
        }
      }

      if (data.type === 'live:chat' && data.streamId && data.comment) {
        setRealtimeLiveComments((prev) => {
          const list = prev[data.streamId] || [];
          if (list.some((c) => c.id === data.comment.id)) return prev;
          return { ...prev, [data.streamId]: [...list, data.comment] };
        });
      }

      if (data.type === 'live:ended' && watchingStreamId && data.streamId === watchingStreamId) {
        leaveWatchingStream();
        setBroadcastError('انتهى البث المباشر من قِبل المذيع.');
      }

      if (data.type === 'live:signal') {
        const signal = data.signal || {};

        // Host receiving answer/candidate from a viewer
        if (hostingStreamId && data.streamId === hostingStreamId && data.senderId) {
          const pc = hostPeersRef.current.get(data.senderId);
          if (pc) {
            if (signal.sdp) {
              await pc.setRemoteDescription(new RTCSessionDescription(signal.sdp)).catch(() => {});
            } else if (signal.candidate) {
              await pc.addIceCandidate(new RTCIceCandidate(signal.candidate)).catch(() => {});
            }
          }
        }

        // Viewer receiving offer/candidate from host
        if (watchingStreamId && data.streamId === watchingStreamId) {
          let pc = viewerPcRef.current;
          if (!pc) {
            pc = new RTCPeerConnection(RTC_CONFIG);
            viewerPcRef.current = pc;
            pc.ontrack = (ev) => {
              if (ev.streams && ev.streams[0]) {
                setViewerRemoteStream(ev.streams[0]);
              }
            };
            pc.onicecandidate = (ev) => {
              if (ev.candidate) {
                sendSocketPayload({
                  type: 'live:signal',
                  streamId: watchingStreamId,
                  signal: { candidate: ev.candidate.toJSON() },
                });
              }
            };
          }
          if (signal.sdp) {
            await pc.setRemoteDescription(new RTCSessionDescription(signal.sdp));
            if (signal.sdp.type === 'offer') {
              const answer = await pc.createAnswer();
              await pc.setLocalDescription(answer);
              sendSocketPayload({
                type: 'live:signal',
                streamId: watchingStreamId,
                signal: { sdp: answer },
              });
            }
          } else if (signal.candidate) {
            await pc.addIceCandidate(new RTCIceCandidate(signal.candidate)).catch(() => {});
          }
        }
      }
    });
  }, [subscribeSocketEvent, hostingStreamId, watchingStreamId, sendSocketPayload, spawnLiveBurst]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (hostStreamRef.current) {
        hostStreamRef.current.getTracks().forEach((tr) => tr.stop());
      }
      hostPeersRef.current.forEach((pc) => pc.close());
      hostPeersRef.current.clear();
      if (viewerPcRef.current) viewerPcRef.current.close();
      liveBurstTimeoutsRef.current.forEach((id) => window.clearTimeout(id));
      clearMediaSession();
    };
  }, []);

  // Register lock-screen media controls during active live stream
  useEffect(() => {
    const activeId = hostingStreamId || watchingStreamId;
    if (!activeId || !settings.runInBackground) {
      clearMediaSession();
      return;
    }
    const meta = mergedStreams.find((s) => s.id === activeId);
    updateMediaSession({
      title: meta?.title || streamTitle || 'بث مباشر - وصول',
      artist: hostingStreamId ? user?.name || 'أنت (مباشر)' : meta?.hostName || 'بث مباشر',
      album: 'بث مباشر · وصول',
      artworkUrl: hostingStreamId ? user?.avatar : meta?.hostAvatar,
      isPlaying: Boolean(hostingStreamId || (viewerRemoteStream && !viewerMuted)),
      onPlay: () => {
        if (watchingStreamId && viewerVideoRef.current) {
          viewerVideoRef.current.play().catch(() => {});
          setViewerMuted(false);
        }
      },
      onPause: () => {
        if (watchingStreamId) {
          setViewerMuted(true);
        }
      },
    });
    return () => {
      clearMediaSession();
    };
  }, [hostingStreamId, watchingStreamId, settings.runInBackground, mergedStreams, streamTitle, user?.name, user?.avatar, viewerRemoteStream, viewerMuted]);

  const handleStartLiveBroadcast = async () => {
    if (!user) return;
    setBroadcastError(null);

    if (!navigator.mediaDevices?.getUserMedia) {
      setBroadcastError('متصفحك لا يدعم تشغيل الكاميرا والميكروفون للبث المباشر.');
      return;
    }

    let mediaStream: MediaStream;
    try {
      mediaStream = await navigator.mediaDevices.getUserMedia({
        video: true,
        audio: true,
      });
    } catch {
      setBroadcastError('تعذر تشغيل الكاميرا أو الميكروفون. يرجى منح الإذن لبدء البث المباشر.');
      return;
    }

    const title = streamTitle.trim() || `بث مباشر - ${user.name}`;
    const streamId = (await createLiveStreamRecord(title, streamCategory)) || `live_${Date.now()}`;

    hostStreamRef.current = mediaStream;
    setHostStream(mediaStream);
    setHostingStreamId(streamId);
    setHostMicMuted(false);
    setHostCameraOff(false);
    setHostViewersCount(0);
    setHostLikesCount(0);
    setShowGoLiveModal(false);

    sendSocketPayload({
      type: 'live:start',
      streamId,
      hostUserId: user.id,
      hostName: user.name,
      hostHandle: user.handle,
      hostAvatar: user.avatar,
      title,
      category: streamCategory,
    });
  };

  const handleEndLiveBroadcast = async () => {
    if (hostingStreamId) {
      sendSocketPayload({ type: 'live:stop', streamId: hostingStreamId });
      await endLiveStreamRecord(hostingStreamId);
    }
    if (hostStreamRef.current) {
      hostStreamRef.current.getTracks().forEach((tr) => tr.stop());
      hostStreamRef.current = null;
    }
    hostPeersRef.current.forEach((pc) => pc.close());
    hostPeersRef.current.clear();
    setHostStream(null);
    setHostingStreamId(null);
  };

  const joinWatchingStream = (streamId: string) => {
    setBroadcastError(null);
    setViewerRemoteStream(null);
    if (viewerPcRef.current) {
      viewerPcRef.current.close();
      viewerPcRef.current = null;
    }
    setWatchingStreamId(streamId);
    sendSocketPayload({
      type: 'live:join',
      streamId,
      viewerId: user?.id,
    });
  };

  const leaveWatchingStream = () => {
    if (watchingStreamId) {
      sendSocketPayload({ type: 'live:leave', streamId: watchingStreamId });
    }
    if (viewerPcRef.current) {
      viewerPcRef.current.close();
      viewerPcRef.current = null;
    }
    setViewerRemoteStream(null);
    setWatchingStreamId(null);
  };

  const handleSendLiveComment = async (streamId: string) => {
    const clean = liveChatInput.trim();
    if (!clean || !user) return;
    setLiveChatInput('');
    const commentObj = {
      id: `lc_${Date.now()}`,
      streamId,
      authorId: user.id,
      authorName: user.name,
      authorAvatar: user.avatar,
      text: clean,
      createdAt: 'الآن',
      createdAtMs: Date.now(),
    };
    sendSocketPayload({ type: 'live:chat', streamId, comment: commentObj });
    await addLiveComment(streamId, clean);
  };

  const handleSendLiveHeart = async (streamId: string, clientX?: number, clientY?: number) => {
    if (typeof clientX === 'number' && typeof clientY === 'number' && stageRef.current) {
      const rect = stageRef.current.getBoundingClientRect();
      spawnLiveBurst('doubleTap', clientX - rect.left, clientY - rect.top);
    } else {
      spawnLiveBurst('stream');
    }
    sendSocketPayload({ type: 'live:like', streamId });
    await likeLiveStreamRecord(streamId);
  };

  const activeRoomId = hostingStreamId || watchingStreamId;
  useEffect(() => {
    subscribeLiveComments(activeRoomId || null);
    return () => {
      subscribeLiveComments(null);
    };
  }, [activeRoomId, subscribeLiveComments]);

  const activeStreamMeta = mergedStreams.find((s) => s.id === activeRoomId);

  const combinedRoomComments = useMemo(() => {
    if (!activeRoomId) return [];
    const map = new Map<string, any>();
    (liveComments[activeRoomId] || []).forEach((c) => map.set(c.id, c));
    (realtimeLiveComments[activeRoomId] || []).forEach((c) => {
      if (!map.has(c.id)) map.set(c.id, c);
    });
    return Array.from(map.values()).sort((a, b) => (a.createdAtMs || 0) - (b.createdAtMs || 0));
  }, [activeRoomId, liveComments, realtimeLiveComments]);

  const formatTimer = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  // Active Host or Viewer Room View
  if (activeRoomId) {
    const isHost = Boolean(hostingStreamId);
    const currentViewers = isHost
      ? hostViewersCount
      : viewerCountMap[activeRoomId] ?? activeStreamMeta?.viewersCount ?? 1;
    const currentLikes = isHost
      ? hostLikesCount
      : liveLikesMap[activeRoomId] ?? activeStreamMeta?.likesCount ?? 0;

    return (
      <div className="w-full max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Video Stage */}
        <div
          ref={stageRef}
          onDoubleClick={(e) => {
            const target = e.target as HTMLElement;
            if (target.closest('button')) return;
            handleSendLiveHeart(activeRoomId, e.clientX, e.clientY);
          }}
          className="lg:col-span-2 relative bg-black border border-zinc-800 rounded-3xl overflow-hidden aspect-[9/14] sm:aspect-video flex items-center justify-center cursor-pointer"
        >
          <ReactionParticlesOverlay bursts={liveBursts} heroSize="md" />
          {isHost ? (
            <video
              ref={hostVideoRef}
              autoPlay
              playsInline
              muted
              className={`w-full h-full object-cover ${hostCameraOff ? 'opacity-20' : ''}`}
            />
          ) : viewerRemoteStream ? (
            <video
              ref={viewerVideoRef}
              autoPlay
              playsInline
              muted={viewerMuted}
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="text-center text-white space-y-3 p-6">
              <Radio className="w-10 h-10 text-rose-500 animate-pulse mx-auto" />
              <p className="text-sm font-bold">جاري الاتصال ببث {activeStreamMeta?.hostName}...</p>
            </div>
          )}

          {/* Top Live Overlay Bar */}
          <div className="absolute top-3 inset-x-3 flex items-center justify-between gap-2 z-20">
            <div className="flex items-center gap-2 bg-black/65 backdrop-blur-md px-3 py-1.5 rounded-full border border-white/10 text-white">
              <span className="w-2 h-2 rounded-full bg-rose-500 animate-ping" />
              <span className="text-xs font-extrabold text-rose-400">مباشر</span>
              {isHost && (
                <span className="text-[11px] font-mono tabular-nums text-zinc-300">
                  {formatTimer(hostElapsedSec)}
                </span>
              )}
              <span className="text-zinc-500">·</span>
              <span className="flex items-center gap-1 text-xs tabular-nums">
                <Eye className="w-3.5 h-3.5 text-sky-400" />
                {currentViewers}
              </span>
            </div>

            <div className="flex items-center gap-2">
              {!isHost && (
                <button
                  onClick={() => setViewerMuted(!viewerMuted)}
                  className="p-2 bg-black/65 hover:bg-black/80 text-white rounded-full border border-white/10"
                  title={viewerMuted ? 'تشغيل الصوت' : 'كتم الصوت'}
                >
                  {viewerMuted ? <VolumeX className="w-4 h-4 text-rose-400" /> : <Volume2 className="w-4 h-4" />}
                </button>
              )}

              <button
                onClick={isHost ? handleEndLiveBroadcast : leaveWatchingStream}
                className="px-3.5 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-full text-xs font-bold flex items-center gap-1.5 shadow-lg"
              >
                <PhoneOff className="w-3.5 h-3.5" />
                <span>{isHost ? t.endLive : 'مغادرة البث'}</span>
              </button>
            </div>
          </div>

          {/* Host Controls Bottom Bar */}
          {isHost && (
            <div className="absolute bottom-4 inset-x-4 flex items-center justify-center gap-3 z-20">
              <button
                onClick={() => {
                  const next = !hostMicMuted;
                  hostStreamRef.current?.getAudioTracks().forEach((tr) => (tr.enabled = !next));
                  setHostMicMuted(next);
                }}
                className={`p-3 rounded-full border border-white/15 backdrop-blur-md ${
                  hostMicMuted ? 'bg-amber-500 text-black' : 'bg-black/65 text-white'
                }`}
              >
                {hostMicMuted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
              </button>
              <button
                onClick={() => {
                  const next = !hostCameraOff;
                  hostStreamRef.current?.getVideoTracks().forEach((tr) => (tr.enabled = !next));
                  setHostCameraOff(next);
                }}
                className={`p-3 rounded-full border border-white/15 backdrop-blur-md ${
                  hostCameraOff ? 'bg-amber-500 text-black' : 'bg-black/65 text-white'
                }`}
              >
                {hostCameraOff ? <VideoOff className="w-5 h-5" /> : <Video className="w-5 h-5" />}
              </button>
            </div>
          )}
        </div>

        {/* Live Interactive Comments & Reactions Panel */}
        <div className="bg-white dark:bg-[#0d0d10] border border-slate-200/80 dark:border-zinc-800/80 rounded-3xl flex flex-col h-[460px] lg:h-full overflow-hidden">
          <div className="p-4 border-b border-slate-100 dark:border-zinc-800 flex items-center justify-between">
            <div className="flex items-center gap-2 min-w-0">
              <MessageCircle className="w-4 h-4 text-rose-500 shrink-0" />
              <div className="min-w-0">
                <h4 className="text-xs font-bold text-slate-900 dark:text-white truncate">
                  {activeStreamMeta?.title || streamTitle || 'البث المباشر'}
                </h4>
                <p className="text-[11px] text-slate-500 dark:text-zinc-400 truncate">
                  {isHost ? user?.name : activeStreamMeta?.hostName}
                </p>
              </div>
            </div>

            <button
              onClick={() => handleSendLiveHeart(activeRoomId)}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-rose-500/15 hover:bg-rose-500/25 text-rose-500 rounded-full text-xs font-bold active:scale-95 transition-transform"
            >
              <Heart className="w-4 h-4 fill-rose-500" />
              <span className="tabular-nums">{currentLikes}</span>
            </button>
          </div>

          <div className="flex-1 p-3 overflow-y-auto space-y-2.5">
            {combinedRoomComments.length > 0 ? (
              combinedRoomComments.map((c) => (
                <div key={c.id} className="flex items-start gap-2 text-xs">
                  <img
                    src={c.authorAvatar || user?.avatar}
                    alt={c.authorName}
                    className="w-7 h-7 rounded-full object-cover shrink-0"
                  />
                  <div className="bg-slate-100 dark:bg-zinc-900 rounded-2xl px-3 py-1.5 flex-1">
                    <span className="font-bold text-slate-900 dark:text-white block text-[11px]">
                      {c.authorName}
                    </span>
                    <p className="text-slate-700 dark:text-zinc-300 break-words">{c.text}</p>
                  </div>
                </div>
              ))
            ) : (
              <div className="h-full flex items-center justify-center text-xs text-slate-400 text-center">
                رحب بالحضور وأرسل أول تعليق في البث المباشر ✨
              </div>
            )}
          </div>

          <div className="p-3 border-t border-slate-100 dark:border-zinc-800 flex items-center gap-2">
            <input
              type="text"
              dir="auto"
              value={liveChatInput}
              onChange={(e) => setLiveChatInput(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleSendLiveComment(activeRoomId)}
              placeholder="اكتب تعليقاً مباشراً..."
              className="flex-1 h-10 bg-slate-100 dark:bg-zinc-900 rounded-xl px-3 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-rose-500/40"
            />
            <button
              onClick={() => handleSendLiveComment(activeRoomId)}
              disabled={!liveChatInput.trim()}
              className="w-10 h-10 flex items-center justify-center bg-rose-600 hover:bg-rose-700 disabled:opacity-40 text-white rounded-xl"
            >
              <Send className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Lobby: Browse Active Streams or Start Your Own
  return (
    <div className="w-full max-w-5xl mx-auto space-y-6">
      <div className="bg-gradient-to-r from-zinc-950 via-[#0d0d10] to-black rounded-3xl p-6 sm:p-8 text-white border border-zinc-800/80 shadow-lg flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-2 max-w-xl">
          <div className="flex items-center gap-2 text-rose-400 text-xs font-bold">
            <Radio className="w-4 h-4 animate-pulse" />
            <span>البث المباشر الحقيقي</span>
          </div>
          <h2 className="text-xl sm:text-2xl font-bold tracking-tight">
            بُث مباشرة لمتابعيك أو شاهد البثوث النشطة الآن
          </h2>
          <p className="text-xs sm:text-sm text-zinc-400 leading-relaxed">
            بث فيديو وصوت حقيقي عبر الكاميرا والميكروفون مع تفاعل فوري وتعليقات مباشرة للمشاهدين.
          </p>
        </div>

        <button
          onClick={() => {
            setBroadcastError(null);
            setShowGoLiveModal(true);
          }}
          className="px-5 py-3 bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs rounded-2xl shadow-lg shadow-rose-600/25 flex items-center justify-center gap-2 shrink-0 active:scale-95 transition-all whitespace-nowrap"
        >
          <Video className="w-4 h-4" />
          <span>{t.startLive}</span>
        </button>
      </div>

      {broadcastError && (
        <div className="p-3.5 bg-rose-950/50 border border-rose-800 text-rose-200 text-xs rounded-2xl flex items-center justify-between gap-2">
          <span className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
            <span>{broadcastError}</span>
          </span>
          <button onClick={() => setBroadcastError(null)}>
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {mergedStreams.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {mergedStreams.map((stream) => (
            <div
              key={stream.id}
              className="bg-white dark:bg-[#0d0d10] border border-slate-200/80 dark:border-zinc-800/80 rounded-2xl p-4 space-y-4 shadow-sm hover:border-rose-500/40 transition-colors"
            >
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-rose-500/15 text-rose-500 rounded-full text-[11px] font-bold">
                  <span className="w-2 h-2 rounded-full bg-rose-500 animate-ping" />
                  <span>مباشر الآن</span>
                </span>
                <span className="text-[11px] text-slate-500 dark:text-zinc-400 flex items-center gap-1 tabular-nums">
                  <Eye className="w-3.5 h-3.5 text-sky-500" />
                  {stream.viewersCount || 0} مشاهد
                </span>
              </div>

              <div className="flex items-center gap-3">
                <img
                  src={stream.hostAvatar}
                  alt={stream.hostName}
                  className="w-12 h-12 rounded-full object-cover ring-2 ring-rose-500"
                />
                <div className="min-w-0 flex-1">
                  <h4 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                    {stream.title}
                  </h4>
                  <p className="text-xs text-slate-500 dark:text-zinc-400 truncate">
                    {stream.hostName} · {stream.category}
                  </p>
                </div>
              </div>

              <button
                onClick={() => joinWatchingStream(stream.id)}
                className="w-full min-h-[42px] py-2 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold rounded-xl transition-colors flex items-center justify-center gap-2"
              >
                <Radio className="w-4 h-4" />
                <span>مشاهدة البث المباشر</span>
              </button>
            </div>
          ))}
        </div>
      ) : (
        <div className="bg-white dark:bg-[#0d0d10] border border-slate-200/80 dark:border-zinc-800/80 rounded-3xl p-10 text-center space-y-3">
          <Sparkles className="w-9 h-9 text-rose-500 mx-auto" />
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            لا توجد بثوث مباشرة نشطة في هذه اللحظة
          </h3>
          <p className="text-xs text-slate-500 dark:text-zinc-400 max-w-md mx-auto">
            كن أول من يطلق بثاً مباشراً بالكاميرا والصوت الآن ليظهر فوراً لجميع المستخدمين المتصلين.
          </p>
        </div>
      )}

      {/* Go Live Modal */}
      {showGoLiveModal && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#0d0d10] border border-slate-200 dark:border-zinc-800 rounded-3xl p-6 w-full max-w-md shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-zinc-800">
              <h3 className="font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Radio className="w-5 h-5 text-rose-500" />
                <span>إعداد البث المباشر</span>
              </h3>
              <button
                onClick={() => setShowGoLiveModal(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  عنوان البث المباشر
                </label>
                <input
                  type="text"
                  dir="auto"
                  value={streamTitle}
                  onChange={(e) => setStreamTitle(e.target.value)}
                  placeholder={`جلسة نقاش مباشرة مع ${user?.name || ''}`}
                  className="w-full h-11 px-3 bg-slate-100 dark:bg-zinc-900 rounded-xl text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-rose-500/40"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  التصنيف
                </label>
                <select
                  value={streamCategory}
                  onChange={(e) => setStreamCategory(e.target.value)}
                  className="w-full h-11 px-3 bg-slate-100 dark:bg-zinc-900 rounded-xl text-xs text-slate-900 dark:text-white focus:outline-none"
                >
                  <option value="حوار وتقنية">حوار وتقنية</option>
                  <option value="يوميات">يوميات</option>
                  <option value="تعليم">تعليم</option>
                  <option value="رياضة وألعاب">رياضة وألعاب</option>
                </select>
              </div>
            </div>

            <div className="flex gap-2 pt-2">
              <button
                onClick={() => setShowGoLiveModal(false)}
                className="flex-1 py-2.5 bg-slate-100 dark:bg-zinc-900 text-slate-700 dark:text-slate-300 rounded-xl text-xs font-bold"
              >
                إلغاء
              </button>
              <button
                onClick={handleStartLiveBroadcast}
                className="flex-1 py-2.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5"
              >
                <Video className="w-4 h-4" />
                <span>انطلاق البث الآن</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
