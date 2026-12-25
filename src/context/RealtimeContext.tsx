import React, { createContext, useContext, useEffect, useState, useRef, useCallback } from 'react';
import { useSocial } from './SocialContext';
import {
  createKeepaliveWorker,
  showBackgroundNotification,
} from '../utils/backgroundRuntime';

export interface OnlinePeer {
  socketId: string;
  userId: string;
  name: string;
  handle: string;
  avatar: string;
  isVerified: boolean;
  phoneVerified: boolean;
  interests: string[];
}

export interface LiveRoomSummary {
  streamId: string;
  hostUserId: string;
  hostName: string;
  hostHandle: string;
  hostAvatar: string;
  title: string;
  category: string;
  startedAt: string;
  likesCount: number;
  viewersCount: number;
}

export interface IncomingCallEvent {
  caller: OnlinePeer;
  callType: 'audio' | 'video';
}

interface ActiveCallState {
  peer: OnlinePeer;
  callType: 'audio' | 'video';
  localStream?: MediaStream;
  remoteStream?: MediaStream;
  status: 'ringing' | 'connected';
}

type SocketListener = (data: any) => void;

interface RealtimeContextType {
  onlineUsers: OnlinePeer[];
  liveRooms: LiveRoomSummary[];
  isConnected: boolean;
  activeCall: ActiveCallState | null;
  incomingCall: IncomingCallEvent | null;
  isMicMuted: boolean;
  isCameraOff: boolean;
  callError: string | null;
  clearCallError: () => void;
  startCall: (targetUser: OnlinePeer, callType: 'audio' | 'video') => Promise<void>;
  acceptCall: () => Promise<void>;
  rejectCall: () => void;
  endCall: () => void;
  toggleMic: () => void;
  toggleCamera: () => void;
  sendSocketMessage: (message: any) => void;
  sendGroupSocketMessage: (groupId: string, message: any, memberIds: string[], groupName?: string) => void;
  sendSocketPayload: (payload: any) => void;
  subscribeSocketEvent: (listener: SocketListener) => () => void;
  recentSocketMessages: any[];
  recentGroupSocketMessages: any[];
}

const RTC_CONFIG: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ],
};

const RealtimeContext = createContext<RealtimeContextType | null>(null);

export const RealtimeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, settings } = useSocial();
  const [onlineUsers, setOnlineUsers] = useState<OnlinePeer[]>([]);
  const [liveRooms, setLiveRooms] = useState<LiveRoomSummary[]>([]);
  const [isConnected, setIsConnected] = useState(false);
  const [incomingCall, setIncomingCall] = useState<IncomingCallEvent | null>(null);
  const [activeCall, setActiveCall] = useState<ActiveCallState | null>(null);
  const [isMicMuted, setIsMicMuted] = useState(false);
  const [isCameraOff, setIsCameraOff] = useState(false);
  const [callError, setCallError] = useState<string | null>(null);
  const [recentSocketMessages, setRecentSocketMessages] = useState<any[]>([]);
  const [recentGroupSocketMessages, setRecentGroupSocketMessages] = useState<any[]>([]);

  const socketRef = useRef<WebSocket | null>(null);
  const peerConnectionRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const pendingOfferRef = useRef<{ senderId: string; sdp: RTCSessionDescriptionInit } | null>(null);
  const pendingIceRef = useRef<RTCIceCandidateInit[]>([]);
  const activeCallRef = useRef<ActiveCallState | null>(null);
  const incomingCallRef = useRef<IncomingCallEvent | null>(null);
  const listenersRef = useRef<Set<SocketListener>>(new Set());
  const reconnectTimerRef = useRef<number | null>(null);
  const reconnectAttemptRef = useRef(0);
  const stopKeepaliveRef = useRef<(() => void) | null>(null);
  const settingsRef = useRef(settings);
  const acceptCallRef = useRef<(() => Promise<void>) | null>(null);
  const rejectCallRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    settingsRef.current = settings;
  }, [settings]);

  useEffect(() => {
    activeCallRef.current = activeCall;
  }, [activeCall]);

  useEffect(() => {
    incomingCallRef.current = incomingCall;
  }, [incomingCall]);

  const clearCallError = useCallback(() => setCallError(null), []);

  const sendSocketPayload = useCallback((payload: any) => {
    try {
      const socket = socketRef.current;
      if (socket && socket.readyState === WebSocket.OPEN) {
        socket.send(typeof payload === 'string' ? payload : JSON.stringify(payload));
      }
    } catch (e) {
      console.warn('Socket send suppressed non-fatal error:', e);
    }
  }, []);

  const sendSocketMessage = useCallback(
    (message: any) => {
      sendSocketPayload({
        type: 'chat:send',
        message,
      });
    },
    [sendSocketPayload]
  );

  const sendGroupSocketMessage = useCallback(
    (groupId: string, message: any, memberIds: string[], groupName?: string) => {
      sendSocketPayload({
        type: 'chat:group:send',
        groupId,
        groupName: groupName || '',
        memberIds,
        message,
      });
    },
    [sendSocketPayload]
  );

  const subscribeSocketEvent = useCallback((listener: SocketListener) => {
    listenersRef.current.add(listener);
    return () => {
      listenersRef.current.delete(listener);
    };
  }, []);

  const cleanupCallMedia = useCallback(() => {
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
    }
    if (peerConnectionRef.current) {
      peerConnectionRef.current.close();
      peerConnectionRef.current = null;
    }
    pendingOfferRef.current = null;
    pendingIceRef.current = [];
    setIsMicMuted(false);
    setIsCameraOff(false);
    setActiveCall(null);
    setIncomingCall(null);
  }, []);

  const endCall = useCallback(() => {
    const current = activeCallRef.current;
    if (current) {
      sendSocketPayload({
        type: 'call:end',
        targetUserId: current.peer.userId,
      });
    }
    cleanupCallMedia();
  }, [sendSocketPayload, cleanupCallMedia]);

  // Connect WebSocket with exponential backoff & Web Worker background keepalive
  useEffect(() => {
    if (!user?.id) {
      setIsConnected(false);
      setOnlineUsers([]);
      setRecentSocketMessages([]);
      setRecentGroupSocketMessages([]);
      return;
    }

    let isUnmounted = false;

    const connect = () => {
      if (isUnmounted) return;
      const existing = socketRef.current;
      if (
        existing &&
        (existing.readyState === WebSocket.OPEN || existing.readyState === WebSocket.CONNECTING)
      ) {
        return;
      }
      if (
        !window.location.host ||
        (window.location.protocol !== 'http:' && window.location.protocol !== 'https:')
      ) {
        return;
      }
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${protocol}//${window.location.host}/ws`;

      let ws: WebSocket;
      try {
        ws = new WebSocket(wsUrl);
        socketRef.current = ws;
      } catch {
        scheduleReconnect();
        return;
      }

      ws.onopen = () => {
        if (isUnmounted) return;
        reconnectAttemptRef.current = 0;
        setIsConnected(true);
        ws.send(
          JSON.stringify({
            type: 'user:identify',
            user: {
              id: user.id,
              name: user.name,
              handle: user.handle,
              avatar: user.avatar,
              isVerified: user.isVerified,
              phoneVerified: user.phoneVerified,
              interests: user.interests,
              showOnlineStatus: settingsRef.current.showOnlineStatus,
            },
          })
        );

        if (stopKeepaliveRef.current) {
          stopKeepaliveRef.current();
          stopKeepaliveRef.current = null;
        }
        stopKeepaliveRef.current = createKeepaliveWorker(() => {
          if (isUnmounted) return;
          const currentWs = socketRef.current;
          if (currentWs && currentWs.readyState === WebSocket.OPEN) {
            try {
              currentWs.send(JSON.stringify({ type: 'ping', ts: Date.now() }));
            } catch {
              // ignore
            }
          } else if (settingsRef.current.runInBackground) {
            connect();
          }
        }, 15000);
      };

      ws.onmessage = async (event) => {
        try {
          const data = JSON.parse(event.data);

          if (data.type === 'presence:update') {
            setOnlineUsers(Array.isArray(data.users) ? data.users : []);
          } else if (data.type === 'live:rooms') {
            setLiveRooms(Array.isArray(data.rooms) ? data.rooms : []);
          } else if (data.type === 'call:incoming') {
            if (!activeCallRef.current) {
              const incomingType = data.callType === 'video' ? 'video' : 'audio';
              setIncomingCall({
                caller: data.caller,
                callType: incomingType,
              });
              if (
                settingsRef.current.runInBackground &&
                settingsRef.current.backgroundAlerts &&
                typeof document !== 'undefined' &&
                (document.hidden || !document.hasFocus())
              ) {
                showBackgroundNotification({
                  title: incomingType === 'video' ? 'مكالمة فيديو واردة' : 'مكالمة صوتية واردة',
                  body: `يتصل بك ${data.caller?.name || 'مستخدم وصول'} الآن`,
                  tag: 'wusool-incoming-call',
                  requireInteraction: true,
                  actions: [
                    { action: 'accept', title: 'رد' },
                    { action: 'reject', title: 'رفض' },
                  ],
                  data: {
                    type: 'call',
                    callerId: data.caller?.userId || '',
                  },
                });
              }
            }
          } else if (data.type === 'chat:message') {
            const msg = data.message;
            if (msg && msg.id) {
              setRecentSocketMessages((prev) => {
                if (prev.some((m) => m.id === msg.id)) return prev;
                const next = [...prev, msg];
                return next.length > 100 ? next.slice(next.length - 100) : next;
              });
            }
            if (
              msg &&
              msg.senderId !== user.id &&
              typeof document !== 'undefined' &&
              document.hidden &&
              settingsRef.current.runInBackground &&
              settingsRef.current.backgroundAlerts
            ) {
              const bodyText = msg.audioData
                ? 'أرسل لك رسالة صوتية مشفرة'
                : msg.text || 'رسالة جديدة في الدردشة المشفرة';
              showBackgroundNotification({
                title: `رسالة من ${msg.senderName || 'مستخدم'}`,
                body: String(bodyText).slice(0, 120),
                tag: `wusool-chat-${msg.senderId || 'msg'}`,
                data: { type: 'chat', senderId: msg.senderId },
              });
            }
          } else if (data.type === 'chat:group:message') {
            const msg = data.message;
            if (msg && msg.id && msg.groupId) {
              setRecentGroupSocketMessages((prev) => {
                if (prev.some((m) => m.id === msg.id)) return prev;
                const next = [...prev, msg];
                return next.length > 150 ? next.slice(next.length - 150) : next;
              });
            }
            if (
              msg &&
              msg.senderId !== user.id &&
              typeof document !== 'undefined' &&
              document.hidden &&
              settingsRef.current.runInBackground &&
              settingsRef.current.backgroundAlerts
            ) {
              const bodyText = msg.audioData
                ? `${msg.senderName || 'عضو'}: أرسل رسالة صوتية`
                : `${msg.senderName || 'عضو'}: ${msg.text || 'رسالة جديدة'}`;
              showBackgroundNotification({
                title: data.groupName || 'رسالة جماعية جديدة',
                body: String(bodyText).slice(0, 120),
                tag: `wusool-group-${msg.groupId || 'chat'}`,
                data: { type: 'group-chat', groupId: msg.groupId },
              });
            }
          } else if (data.type === 'call:accepted') {
            setActiveCall((prev) => (prev ? { ...prev, status: 'connected' } : null));
          } else if (data.type === 'call:ended') {
            cleanupCallMedia();
          } else if (data.type === 'webrtc:signal') {
            const pc = peerConnectionRef.current;
            const signal = data.signal || {};

            if (signal.sdp) {
              if (!pc && signal.sdp.type === 'offer') {
                // Buffer SDP offer until callee clicks Accept
                pendingOfferRef.current = {
                  senderId: data.senderId,
                  sdp: signal.sdp,
                };
              } else if (pc) {
                await pc.setRemoteDescription(new RTCSessionDescription(signal.sdp));
                // Flush queued ICE candidates now that remoteDescription is set
                while (pendingIceRef.current.length > 0) {
                  const cand = pendingIceRef.current.shift();
                  if (cand) {
                    await pc.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {});
                  }
                }
                if (signal.sdp.type === 'offer') {
                  const answer = await pc.createAnswer();
                  await pc.setLocalDescription(answer);
                  sendSocketPayload({
                    type: 'webrtc:signal',
                    targetUserId: data.senderId,
                    senderId: user.id,
                    signal: { sdp: answer },
                  });
                } else if (signal.sdp.type === 'answer') {
                  setActiveCall((prev) => (prev ? { ...prev, status: 'connected' } : null));
                }
              }
            } else if (signal.candidate) {
              if (pc && pc.remoteDescription) {
                await pc.addIceCandidate(new RTCIceCandidate(signal.candidate)).catch(() => {});
              } else {
                pendingIceRef.current.push(signal.candidate);
              }
            }
          }

          // Notify any registered feature listeners (chat typing, live broadcast rooms, etc.)
          listenersRef.current.forEach((listener) => {
            try {
              listener(data);
            } catch {
              // ignore listener errors
            }
          });
        } catch (err) {
          console.error('Socket message parse error:', err);
        }
      };

      ws.onerror = () => {
        setIsConnected(false);
      };

      ws.onclose = () => {
        setIsConnected(false);
        if (stopKeepaliveRef.current) {
          stopKeepaliveRef.current();
          stopKeepaliveRef.current = null;
        }
        if (!isUnmounted) {
          scheduleReconnect();
        }
      };
    };

    const scheduleReconnect = () => {
      if (isUnmounted) return;
      if (reconnectTimerRef.current) window.clearTimeout(reconnectTimerRef.current);
      const delay = Math.min(15000, 1000 * Math.pow(2, reconnectAttemptRef.current));
      reconnectAttemptRef.current += 1;
      reconnectTimerRef.current = window.setTimeout(connect, delay);
    };

    const wakeOrPing = () => {
      if (isUnmounted) return;
      const currentWs = socketRef.current;
      if (!currentWs || currentWs.readyState === WebSocket.CLOSED || currentWs.readyState === WebSocket.CLOSING) {
        reconnectAttemptRef.current = 0;
        connect();
      } else if (currentWs.readyState === WebSocket.OPEN) {
        try {
          currentWs.send(JSON.stringify({ type: 'ping', ts: Date.now() }));
        } catch {
          // ignore
        }
      }
    };

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible' || settingsRef.current.runInBackground) {
        wakeOrPing();
      }
    };

    const handleServiceWorkerMessage = (event: MessageEvent) => {
      const msg = event.data;
      if (!msg || typeof msg !== 'object') return;
      if (msg.type === 'WUSOOL_BG_SYNC_TICK') {
        wakeOrPing();
      } else if (msg.type === 'WUSOOL_NOTIFICATION_ACTION' && msg.data?.type === 'call') {
        if (msg.action === 'accept') {
          acceptCallRef.current?.();
        } else if (msg.action === 'reject') {
          rejectCallRef.current?.();
        }
      }
    };

    connect();
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);
    window.addEventListener('focus', wakeOrPing);
    window.addEventListener('online', wakeOrPing);
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener('message', handleServiceWorkerMessage);
    }

    return () => {
      isUnmounted = true;
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      window.removeEventListener('focus', wakeOrPing);
      window.removeEventListener('online', wakeOrPing);
      if ('serviceWorker' in navigator) {
        navigator.serviceWorker.removeEventListener('message', handleServiceWorkerMessage);
      }
      if (reconnectTimerRef.current) window.clearTimeout(reconnectTimerRef.current);
      if (stopKeepaliveRef.current) {
        stopKeepaliveRef.current();
        stopKeepaliveRef.current = null;
      }
      if (socketRef.current) {
        socketRef.current.onclose = null;
        socketRef.current.close();
        socketRef.current = null;
      }
    };
  }, [user?.id, sendSocketPayload, cleanupCallMedia]);

  // Re-identify cleanly if profile or online visibility changes while connected
  useEffect(() => {
    if (!user?.id || !isConnected) return;
    sendSocketPayload({
      type: 'user:identify',
      user: {
        id: user.id,
        name: user.name,
        handle: user.handle,
        avatar: user.avatar,
        isVerified: user.isVerified,
        phoneVerified: user.phoneVerified,
        interests: user.interests,
        showOnlineStatus: settings.showOnlineStatus,
      },
    });
  }, [
    user?.id,
    user?.name,
    user?.avatar,
    user?.phoneVerified,
    settings.showOnlineStatus,
    isConnected,
    sendSocketPayload,
  ]);

  const startCall = async (targetUser: OnlinePeer, callType: 'audio' | 'video') => {
    if (!user) return;
    setCallError(null);

    if (!navigator.mediaDevices?.getUserMedia) {
      setCallError('متصفحك لا يدعم إجراء المكالمات الصوتية والمرئية المباشرة.');
      return;
    }

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: callType === 'video',
      });
      localStreamRef.current = stream;
    } catch {
      setCallError(
        callType === 'video'
          ? 'تعذر الوصول إلى الكاميرا والميكروفون. يرجى منح الإذن من إعدادات المتصفح.'
          : 'تعذر الوصول إلى الميكروفون. يرجى منح الإذن لإجراء المكالمة.'
      );
      return;
    }

    try {
      const pc = new RTCPeerConnection(RTC_CONFIG);
      peerConnectionRef.current = pc;

      stream.getTracks().forEach((track) => pc.addTrack(track, stream));

      pc.ontrack = (event) => {
        if (event.streams && event.streams[0]) {
          setActiveCall((prev) => (prev ? { ...prev, remoteStream: event.streams[0] } : null));
        }
      };

      pc.onicecandidate = (event) => {
        if (event.candidate) {
          sendSocketPayload({
            type: 'webrtc:signal',
            targetUserId: targetUser.userId,
            senderId: user.id,
            signal: { candidate: event.candidate.toJSON() },
          });
        }
      };

      pc.onconnectionstatechange = () => {
        if (pc.connectionState === 'connected') {
          setActiveCall((prev) => (prev ? { ...prev, status: 'connected' } : null));
        } else if (pc.connectionState === 'failed' || pc.connectionState === 'closed') {
          cleanupCallMedia();
        }
      };

      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);

      setActiveCall({
        peer: targetUser,
        callType,
        localStream: stream,
        status: 'ringing',
      });
      setIsMicMuted(false);
      setIsCameraOff(false);

      sendSocketPayload({
        type: 'call:ring',
        targetUserId: targetUser.userId,
        caller: {
          userId: user.id,
          name: user.name,
          handle: user.handle,
          avatar: user.avatar,
          isVerified: user.isVerified,
          phoneVerified: user.phoneVerified,
          interests: user.interests,
          socketId: '',
        },
        callType,
      });

      sendSocketPayload({
        type: 'webrtc:signal',
        targetUserId: targetUser.userId,
        senderId: user.id,
        signal: { sdp: offer },
        callType,
      });
    } catch (err) {
      console.error('Start call WebRTC error:', err);
      setCallError('حدث خطأ أثناء تهيئة اتصال المكالمة المباشرة.');
      cleanupCallMedia();
    }
  };

  const acceptCall = async () => {
    const incoming = incomingCallRef.current;
    if (!incoming || !user) return;
    setCallError(null);

    if (!navigator.mediaDevices?.getUserMedia) {
      setCallError('متصفحك لا يدعم المكالمات الصوتية والمرئية.');
      return;
    }

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: incoming.callType === 'video',
      });
      localStreamRef.current = stream;
    } catch {
      setCallError('يرجى السماح بالوصول إلى الميكروفون أو الكاميرا للرد على المكالمة.');
      return;
    }

    try {
      const pc = new RTCPeerConnection(RTC_CONFIG);
      peerConnectionRef.current = pc;

      stream.getTracks().forEach((track) => pc.addTrack(track, stream));

      pc.ontrack = (event) => {
        if (event.streams && event.streams[0]) {
          setActiveCall((prev) => (prev ? { ...prev, remoteStream: event.streams[0] } : null));
        }
      };

      pc.onicecandidate = (event) => {
        if (event.candidate) {
          sendSocketPayload({
            type: 'webrtc:signal',
            targetUserId: incoming.caller.userId,
            senderId: user.id,
            signal: { candidate: event.candidate.toJSON() },
          });
        }
      };

      setActiveCall({
        peer: incoming.caller,
        callType: incoming.callType,
        localStream: stream,
        status: 'connected',
      });
      setIncomingCall(null);

      // Process buffered offer & ICE candidates from caller
      if (pendingOfferRef.current) {
        const offerData = pendingOfferRef.current;
        pendingOfferRef.current = null;
        await pc.setRemoteDescription(new RTCSessionDescription(offerData.sdp));
        while (pendingIceRef.current.length > 0) {
          const cand = pendingIceRef.current.shift();
          if (cand) {
            await pc.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {});
          }
        }
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        sendSocketPayload({
          type: 'webrtc:signal',
          targetUserId: incoming.caller.userId,
          senderId: user.id,
          signal: { sdp: answer },
        });
      }

      sendSocketPayload({
        type: 'call:accepted',
        targetUserId: incoming.caller.userId,
      });
    } catch (err) {
      console.error('Accept call WebRTC error:', err);
      setCallError('تعذر إتمام الاتصال المباشر.');
      cleanupCallMedia();
    }
  };

  const rejectCall = () => {
    const incoming = incomingCallRef.current;
    if (incoming) {
      sendSocketPayload({
        type: 'call:end',
        targetUserId: incoming.caller.userId,
      });
    }
    pendingOfferRef.current = null;
    pendingIceRef.current = [];
    setIncomingCall(null);
  };

  useEffect(() => {
    acceptCallRef.current = acceptCall;
    rejectCallRef.current = rejectCall;
  });

  const toggleMic = () => {
    const stream = localStreamRef.current;
    if (!stream) return;
    const nextMuted = !isMicMuted;
    stream.getAudioTracks().forEach((track) => {
      track.enabled = !nextMuted;
    });
    setIsMicMuted(nextMuted);
  };

  const toggleCamera = () => {
    const stream = localStreamRef.current;
    if (!stream) return;
    const nextOff = !isCameraOff;
    stream.getVideoTracks().forEach((track) => {
      track.enabled = !nextOff;
    });
    setIsCameraOff(nextOff);
  };

  return (
    <RealtimeContext.Provider
      value={{
        onlineUsers,
        liveRooms,
        isConnected,
        activeCall,
        incomingCall,
        isMicMuted,
        isCameraOff,
        callError,
        clearCallError,
        startCall,
        acceptCall,
        rejectCall,
        endCall,
        toggleMic,
        toggleCamera,
        sendSocketMessage,
        sendGroupSocketMessage,
        sendSocketPayload,
        subscribeSocketEvent,
        recentSocketMessages,
        recentGroupSocketMessages,
      }}
    >
      {children}
    </RealtimeContext.Provider>
  );
};

export const useRealtime = () => {
  const ctx = useContext(RealtimeContext);
  if (!ctx) throw new Error('useRealtime must be used within RealtimeProvider');
  return ctx;
};
