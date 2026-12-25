import React, { useEffect, useRef, useState } from 'react';
import { useRealtime } from '../context/RealtimeContext';
import {
  Phone,
  PhoneOff,
  Video,
  VideoOff,
  Mic,
  MicOff,
  Shield,
  AlertCircle,
  X,
} from 'lucide-react';

export const LiveCallOverlay: React.FC = () => {
  const {
    incomingCall,
    activeCall,
    isMicMuted,
    isCameraOff,
    callError,
    clearCallError,
    acceptCall,
    rejectCall,
    endCall,
    toggleMic,
    toggleCamera,
  } = useRealtime();

  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  // Real live call duration timer
  useEffect(() => {
    if (!activeCall || activeCall.status !== 'connected') {
      setElapsedSeconds(0);
      return;
    }
    const interval = window.setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(interval);
  }, [activeCall?.status, activeCall?.peer.userId]);

  // Attach remote stream to real <audio> and <video> tags
  useEffect(() => {
    const stream = activeCall?.remoteStream;
    if (remoteAudioRef.current) {
      remoteAudioRef.current.srcObject = stream || null;
      if (stream) {
        remoteAudioRef.current.play().catch(() => {});
      }
    }
    if (remoteVideoRef.current && activeCall?.callType === 'video') {
      remoteVideoRef.current.srcObject = stream || null;
      if (stream) {
        remoteVideoRef.current.play().catch(() => {});
      }
    }
  }, [activeCall?.remoteStream, activeCall?.callType]);

  // Attach local video preview stream
  useEffect(() => {
    if (localVideoRef.current && activeCall?.callType === 'video') {
      localVideoRef.current.srcObject = activeCall.localStream || null;
    }
  }, [activeCall?.localStream, activeCall?.callType]);

  const formatDuration = (secs: number) => {
    const mins = Math.floor(secs / 60);
    const rem = secs % 60;
    return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  };

  if (callError && !activeCall && !incomingCall) {
    return (
      <div className="fixed bottom-20 md:bottom-6 inset-x-4 mx-auto max-w-md z-50 bg-rose-950/95 border border-rose-700 text-white rounded-2xl p-4 shadow-2xl flex items-start gap-3">
        <AlertCircle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
        <p className="text-xs leading-relaxed flex-1">{callError}</p>
        <button
          onClick={clearCallError}
          className="text-rose-300 hover:text-white p-1"
          aria-label="إغلاق التنبيه"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    );
  }

  if (incomingCall) {
    return (
      <div className="fixed inset-0 z-50 bg-black/90 backdrop-blur-md flex items-center justify-center p-4">
        <div className="bg-[#0d0d10] border border-zinc-800 rounded-3xl p-6 w-full max-w-sm text-center text-white shadow-2xl space-y-6">
          <div className="flex items-center justify-center gap-1.5 text-xs text-emerald-400 bg-emerald-950/60 py-1.5 px-3 rounded-full mx-auto w-fit">
            <Shield className="w-3.5 h-3.5" />
            <span>مكالمة {incomingCall.callType === 'video' ? 'مرئية' : 'صوتية'} حقيقية واردة</span>
          </div>

          <div className="relative w-24 h-24 mx-auto">
            <img
              src={incomingCall.caller.avatar}
              alt={incomingCall.caller.name}
              className="w-full h-full rounded-full object-cover ring-4 ring-blue-500 animate-pulse"
            />
            <span className="absolute bottom-1 end-1 w-5 h-5 bg-emerald-500 border-2 border-zinc-900 rounded-full animate-ping" />
          </div>

          <div>
            <h3 className="text-lg font-bold">{incomingCall.caller.name}</h3>
            <p className="text-xs text-slate-400 mt-1">{incomingCall.caller.handle}</p>
          </div>

          <div className="flex items-center justify-center gap-6 pt-2">
            <button
              onClick={rejectCall}
              className="w-14 h-14 flex items-center justify-center bg-rose-600 hover:bg-rose-700 text-white rounded-full shadow-lg transition-transform active:scale-95"
              title="رفض المكالمة"
            >
              <PhoneOff className="w-6 h-6" />
            </button>
            <button
              onClick={acceptCall}
              className="w-14 h-14 flex items-center justify-center bg-emerald-600 hover:bg-emerald-700 text-white rounded-full shadow-lg transition-transform active:scale-95"
              title="الرد على المكالمة"
            >
              <Phone className="w-6 h-6" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (activeCall) {
    const isVideo = activeCall.callType === 'video';

    return (
      <div className="fixed inset-0 z-50 bg-black/95 backdrop-blur-md flex items-center justify-center p-4">
        {/* Always bind real remote audio */}
        <audio ref={remoteAudioRef} autoPlay playsInline className="hidden" />

        <div className="relative bg-black border border-zinc-800 rounded-3xl p-5 w-full max-w-lg text-center text-white shadow-2xl flex flex-col justify-between h-[85vh] max-h-[680px] overflow-hidden">
          {/* Remote Video Feed (if video call & remote stream exists) */}
          {isVideo && activeCall.remoteStream && (
            <video
              ref={remoteVideoRef}
              autoPlay
              playsInline
              className="absolute inset-0 w-full h-full object-cover"
            />
          )}

          {/* Top Bar */}
          <div className="relative z-10 flex items-center justify-between text-xs text-slate-200 bg-black/50 backdrop-blur-md px-3 py-2 rounded-2xl border border-white/10">
            <div className="flex items-center gap-1.5 text-emerald-400 font-semibold">
              <Shield className="w-4 h-4" />
              <span>{isVideo ? 'مكالمة فيديو مباشرة' : 'مكالمة صوتية مباشرة'}</span>
            </div>
            <span className="bg-zinc-900/90 px-2.5 py-1 rounded-full text-[11px] font-mono tabular-nums">
              {activeCall.status === 'connected' ? formatDuration(elapsedSeconds) : 'جاري الرنين...'}
            </span>
          </div>

          {/* Local PiP video */}
          {isVideo && activeCall.localStream && (
            <div className="relative z-10 self-end mt-3 w-28 h-40 rounded-2xl overflow-hidden border-2 border-white/25 bg-zinc-950 shadow-xl">
              <video
                ref={localVideoRef}
                autoPlay
                playsInline
                muted
                className={`w-full h-full object-cover ${isCameraOff ? 'opacity-20' : ''}`}
              />
            </div>
          )}

          {/* Center Peer Info (shown for audio calls or while ringing before remote video arrives) */}
          {(!isVideo || !activeCall.remoteStream) && (
            <div className="relative z-10 my-auto space-y-4">
              <div className="relative w-32 h-32 mx-auto">
                <img
                  src={activeCall.peer.avatar}
                  alt={activeCall.peer.name}
                  className="w-full h-full rounded-full object-cover ring-4 ring-blue-500 shadow-2xl"
                />
              </div>
              <div>
                <h3 className="text-xl font-bold">{activeCall.peer.name}</h3>
                <p className="text-xs text-slate-400 mt-1">{activeCall.peer.handle}</p>
                <p className="text-xs text-blue-400 mt-2">
                  {activeCall.status === 'connected'
                    ? activeCall.remoteStream
                      ? 'متصل صوت وصورة'
                      : 'متصل بالصوت'
                    : 'بانتظار رد الطرف الآخر...'}
                </p>
              </div>
            </div>
          )}

          {/* Call Controls */}
          <div className="relative z-10 flex items-center justify-center gap-4 pt-4 bg-black/50 backdrop-blur-md py-3 px-4 rounded-2xl border border-white/10 mt-auto">
            <button
              onClick={toggleMic}
              className={`w-12 h-12 flex items-center justify-center rounded-full transition-colors ${
                isMicMuted ? 'bg-amber-500 text-black' : 'bg-zinc-800 hover:bg-zinc-700 text-white'
              }`}
              title={isMicMuted ? 'تشغيل الميكروفون' : 'كتم الميكروفون'}
            >
              {isMicMuted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
            </button>

            {isVideo && (
              <button
                onClick={toggleCamera}
                className={`w-12 h-12 flex items-center justify-center rounded-full transition-colors ${
                  isCameraOff ? 'bg-amber-500 text-black' : 'bg-zinc-800 hover:bg-zinc-700 text-white'
                }`}
                title={isCameraOff ? 'تشغيل الكاميرا' : 'إيقاف الكاميرا'}
              >
                {isCameraOff ? <VideoOff className="w-5 h-5" /> : <Video className="w-5 h-5" />}
              </button>
            )}

            <button
              onClick={endCall}
              className="w-14 h-14 flex items-center justify-center bg-rose-600 hover:bg-rose-700 text-white rounded-full shadow-xl transition-transform active:scale-95"
              title="إنهاء المكالمة"
            >
              <PhoneOff className="w-6 h-6" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  return null;
};
