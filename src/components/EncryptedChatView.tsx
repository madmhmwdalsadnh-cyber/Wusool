import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useSocial, ChatGroup, GroupMessage } from '../context/SocialContext';
import { useRealtime, OnlinePeer } from '../context/RealtimeContext';
import { CreateGroupModal, GroupInfoModal } from './ChatGroupModals';
import { translations } from '../utils/translations';
import {
  Lock,
  Mic,
  Video,
  Phone,
  Send,
  Shield,
  CheckCheck,
  CheckCircle2,
  Play,
  Pause,
  Radio,
  Search,
  Users,
  ChevronLeft,
  MessageSquare,
  Square,
  X,
  AlertCircle,
  UserPlus,
  Loader2,
  Plus,
  Crown,
  Trash2,
  Settings2,
} from 'lucide-react';

interface EncryptedChatViewProps {
  initialContact?: OnlinePeer | null;
  onGoToFriends?: () => void;
  onOpenProfile?: (userId: string) => void;
}

import { DEFAULT_AVATAR } from '../utils/defaultAssets';

export const EncryptedChatView: React.FC<EncryptedChatViewProps> = ({
  initialContact,
  onGoToFriends,
  onOpenProfile,
}) => {
  const {
    lang,
    user,
    settings,
    allUsers,
    friendsIds,
    messages,
    hasMoreMessages,
    loadingMoreMessages,
    loadOlderMessages,
    sendEncryptedMessage,
    chatGroups,
    groupMessages,
    subscribeGroupMessages,
    createChatGroup,
    sendGroupMessage,
    deleteGroupMessage,
    updateChatGroupInfo,
    addGroupMember,
    removeGroupMember,
    toggleGroupAdmin,
    leaveChatGroup,
    deleteChatGroup,
  } = useSocial();
  const {
    onlineUsers,
    startCall,
    sendSocketMessage,
    sendGroupSocketMessage,
    sendSocketPayload,
    subscribeSocketEvent,
    recentSocketMessages,
    recentGroupSocketMessages,
  } = useRealtime();
  const t = translations[lang];

  const [activeTab, setActiveTab] = useState<'direct' | 'groups'>('direct');
  const [selectedPeer, setSelectedPeer] = useState<OnlinePeer | null>(initialContact || null);
  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(null);
  const [showCreateGroup, setShowCreateGroup] = useState(false);
  const [showGroupInfo, setShowGroupInfo] = useState(false);
  const [inputMessage, setInputMessage] = useState('');
  const [chatSearch, setChatSearch] = useState('');
  const [mobileShowChat, setMobileShowChat] = useState<boolean>(Boolean(initialContact));
  const [peerTypingMap, setPeerTypingMap] = useState<Record<string, boolean>>({});
  const [liveIncomingMessages, setLiveIncomingMessages] = useState<any[]>([]);
  const [liveGroupIncomingMessages, setLiveGroupIncomingMessages] = useState<GroupMessage[]>([]);

  // Real microphone voice recording states
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [isSending, setIsSending] = useState(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordTimerRef = useRef<number | null>(null);
  const recordStartMsRef = useRef<number>(0);
  const cancelRecordingRef = useRef<boolean>(false);

  // Real audio playback state
  const [playingAudioId, setPlayingAudioId] = useState<string | null>(null);
  const [audioProgress, setAudioProgress] = useState<Record<string, number>>({});
  const audioPlayerRef = useRef<HTMLAudioElement | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const typingTimeoutRef = useRef<number | null>(null);

  useEffect(() => {
    if (initialContact) {
      setActiveTab('direct');
      setSelectedPeer(initialContact);
      setSelectedGroupId(null);
      setMobileShowChat(true);
    }
  }, [initialContact]);

  const selectedGroup: ChatGroup | null = useMemo(() => {
    if (!selectedGroupId) return null;
    return chatGroups.find((g) => g.id === selectedGroupId) || null;
  }, [chatGroups, selectedGroupId]);

  useEffect(() => {
    if (activeTab === 'groups' && selectedGroupId) {
      subscribeGroupMessages(selectedGroupId);
    } else {
      subscribeGroupMessages(null);
    }
  }, [activeTab, selectedGroupId, subscribeGroupMessages]);

  useEffect(() => {
    if (selectedGroupId && !chatGroups.some((g) => g.id === selectedGroupId)) {
      setSelectedGroupId(null);
      setShowGroupInfo(false);
    }
  }, [chatGroups, selectedGroupId]);

  // Listen to real-time socket events (typing indicator, instant DM, and group message)
  useEffect(() => {
    return subscribeSocketEvent((data) => {
      if (data.type === 'chat:typing' && data.senderId) {
        setPeerTypingMap((prev) => ({
          ...prev,
          [data.senderId]: Boolean(data.isTyping),
        }));
      } else if (data.type === 'chat:message' && data.message) {
        setLiveIncomingMessages((prev) => {
          if (prev.some((m) => m.id === data.message.id)) return prev;
          return [...prev, data.message];
        });
      } else if (data.type === 'chat:group:message' && data.message?.id) {
        setLiveGroupIncomingMessages((prev) => {
          if (prev.some((m) => m.id === data.message.id)) return prev;
          return [...prev, data.message];
        });
      }
    });
  }, [subscribeSocketEvent]);

  // Cleanup recording & audio player on unmount
  useEffect(() => {
    return () => {
      if (recordTimerRef.current) window.clearInterval(recordTimerRef.current);
      if (micStreamRef.current) {
        micStreamRef.current.getTracks().forEach((tr) => tr.stop());
      }
      if (audioPlayerRef.current) {
        audioPlayerRef.current.pause();
        audioPlayerRef.current = null;
      }
    };
  }, []);

  // Build real contacts list: selectedPeer + friends + online peers + registered users
  const allContacts = useMemo(() => {
    const map = new Map<string, OnlinePeer>();

    if (initialContact && initialContact.userId !== user?.id) {
      map.set(initialContact.userId, initialContact);
    }

    // Prioritize friends first
    allUsers
      .filter((u) => u.id !== user?.id && friendsIds.includes(u.id))
      .forEach((u) => {
        map.set(u.id, {
          userId: u.id,
          name: u.name,
          handle: u.handle,
          avatar: u.avatar,
          socketId: '',
          isVerified: u.isVerified,
          phoneVerified: u.phoneVerified,
          interests: u.interests,
        });
      });

    // Online peers
    onlineUsers
      .filter((p) => p.userId !== user?.id)
      .forEach((p) => {
        if (!map.has(p.userId)) {
          map.set(p.userId, p);
        }
      });

    // All other real registered users
    allUsers
      .filter((u) => u.id !== user?.id)
      .forEach((u) => {
        if (!map.has(u.id)) {
          map.set(u.id, {
            userId: u.id,
            name: u.name,
            handle: u.handle,
            avatar: u.avatar,
            socketId: '',
            isVerified: u.isVerified,
            phoneVerified: u.phoneVerified,
            interests: u.interests,
          });
        }
      });

    return Array.from(map.values());
  }, [initialContact, allUsers, friendsIds, onlineUsers, user?.id]);

  // Auto-select first real contact on desktop if none selected yet
  useEffect(() => {
    if (activeTab === 'direct' && !selectedPeer && allContacts.length > 0) {
      setSelectedPeer(allContacts[0]);
    }
  }, [activeTab, selectedPeer, allContacts]);

  const handleSelectContact = (peer: OnlinePeer) => {
    setActiveTab('direct');
    setSelectedGroupId(null);
    setSelectedPeer(peer);
    setMobileShowChat(true);
    setVoiceError(null);
  };

  const handleSelectGroup = (group: ChatGroup) => {
    setActiveTab('groups');
    setSelectedGroupId(group.id);
    setMobileShowChat(true);
    setVoiceError(null);
  };

  const canMessagePeer = useMemo(() => {
    if (!selectedPeer) return false;
    if (settings.whoCanMessage === 'friends') {
      return friendsIds.includes(selectedPeer.userId);
    }
    return true;
  }, [selectedPeer, settings.whoCanMessage, friendsIds]);

  const canCallPeer = useMemo(() => {
    if (!selectedPeer) return false;
    if (settings.whoCanCall === 'friends') {
      return friendsIds.includes(selectedPeer.userId);
    }
    return true;
  }, [selectedPeer, settings.whoCanCall, friendsIds]);

  const handleInputChange = (val: string) => {
    setInputMessage(val);
    if (activeTab !== 'direct' || !selectedPeer) return;
    sendSocketPayload({
      type: 'chat:typing',
      targetUserId: selectedPeer.userId,
      isTyping: val.trim().length > 0,
    });
    if (typingTimeoutRef.current) window.clearTimeout(typingTimeoutRef.current);
    typingTimeoutRef.current = window.setTimeout(() => {
      sendSocketPayload({
        type: 'chat:typing',
        targetUserId: selectedPeer.userId,
        isTyping: false,
      });
    }, 1800);
  };

  const handleSendMessage = async (customText?: string) => {
    if (isSending) return;
    const textToSend = (customText || inputMessage).trim();
    if (!textToSend) return;

    if (activeTab === 'groups') {
      if (!selectedGroup) return;
      setVoiceError(null);
      if (!customText) setInputMessage('');
      setIsSending(true);
      try {
        const sent = await sendGroupMessage({
          groupId: selectedGroup.id,
          text: textToSend,
        });
        if (sent) {
          sendGroupSocketMessage(selectedGroup.id, sent, selectedGroup.memberIds, selectedGroup.name);
        } else {
          if (!customText) setInputMessage(textToSend);
          setVoiceError('تعذر إرسال الرسالة في المجموعة حالياً. حاول مرة أخرى.');
        }
      } finally {
        setIsSending(false);
      }
      return;
    }

    if (!selectedPeer || !canMessagePeer) return;
    setVoiceError(null);
    if (!customText) {
      setInputMessage('');
    }
    sendSocketPayload({
      type: 'chat:typing',
      targetUserId: selectedPeer.userId,
      isTyping: false,
    });
    setIsSending(true);
    try {
      const sent = await sendEncryptedMessage({
        text: textToSend,
        recipientId: selectedPeer.userId,
      });
      if (sent) {
        sendSocketMessage(sent);
      } else {
        if (!customText) setInputMessage(textToSend);
        setVoiceError('تعذر إرسال الرسالة حالياً. تحقق من الاتصال وحاول مرة أخرى.');
      }
    } finally {
      setIsSending(false);
    }
  };

  // Real microphone audio capture using MediaRecorder
  const startVoiceRecording = async () => {
    if (activeTab === 'groups') {
      if (!selectedGroup) return;
    } else if (!selectedPeer || !canMessagePeer) {
      return;
    }
    setVoiceError(null);

    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setVoiceError('التسجيل الصوتي غير مدعوم في هذا المتصفح.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      micStreamRef.current = stream;

      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/webm')
        ? 'audio/webm'
        : '';

      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;
      audioChunksRef.current = [];
      cancelRecordingRef.current = false;
      recordStartMsRef.current = Date.now();
      setRecordingSeconds(0);
      setIsRecording(true);

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          audioChunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = async () => {
        if (recordTimerRef.current) {
          window.clearInterval(recordTimerRef.current);
          recordTimerRef.current = null;
        }
        stream.getTracks().forEach((tr) => tr.stop());
        micStreamRef.current = null;

        if (cancelRecordingRef.current) {
          audioChunksRef.current = [];
          return;
        }

        const durationSec = Math.max(1, Math.round((Date.now() - recordStartMsRef.current) / 1000));
        const blob = new Blob(audioChunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        audioChunksRef.current = [];

        if (blob.size < 250) {
          setVoiceError('المقطع الصوتي قصير جداً.');
          return;
        }
        if (blob.size > 600 * 1024) {
          setVoiceError('حجم التسجيل الصوتي كبير (الحد الأقصى ~50 ثانية).');
          return;
        }

        const isGroupMode = activeTab === 'groups';
        const targetGroup = isGroupMode ? selectedGroup : null;
        const targetRecipientId = !isGroupMode ? selectedPeer?.userId || '' : '';
        const reader = new FileReader();
        reader.onloadend = async () => {
          const base64Data = typeof reader.result === 'string' ? reader.result : '';
          if (!base64Data) return;
          if (targetGroup) {
            const sent = await sendGroupMessage({
              groupId: targetGroup.id,
              audioData: base64Data,
              audioDuration: durationSec,
            });
            if (sent) {
              sendGroupSocketMessage(targetGroup.id, sent, targetGroup.memberIds, targetGroup.name);
            } else {
              setVoiceError('تعذر إرسال الرسالة الصوتية في المجموعة.');
            }
            return;
          }
          if (!targetRecipientId) return;
          const sent = await sendEncryptedMessage({
            audioData: base64Data,
            audioDuration: durationSec,
            recipientId: targetRecipientId,
          });
          if (sent) {
            sendSocketMessage(sent);
          } else {
            setVoiceError('تعذر إرسال الرسالة الصوتية حالياً. حاول مرة أخرى.');
          }
        };
        reader.readAsDataURL(blob);
      };

      recorder.start(250);

      recordTimerRef.current = window.setInterval(() => {
        setRecordingSeconds((prev) => {
          const next = prev + 1;
          if (next >= 60) {
            stopAndSendVoiceRecording();
          }
          return next;
        });
      }, 1000);
    } catch {
      setVoiceError('يرجى السماح بالوصول إلى الميكروفون لتسجيل رسالة صوتية.');
      setIsRecording(false);
    }
  };

  const stopAndSendVoiceRecording = () => {
    cancelRecordingRef.current = false;
    setIsRecording(false);
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
  };

  const cancelVoiceRecording = () => {
    cancelRecordingRef.current = true;
    setIsRecording(false);
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
  };

  // Real <audio> playback
  const handleTogglePlayAudio = (msgId: string, audioData?: string) => {
    if (!audioData) return;

    if (playingAudioId === msgId && audioPlayerRef.current) {
      audioPlayerRef.current.pause();
      setPlayingAudioId(null);
      return;
    }

    if (audioPlayerRef.current) {
      audioPlayerRef.current.pause();
      audioPlayerRef.current = null;
    }

    const audio = new Audio(audioData);
    audioPlayerRef.current = audio;
    setPlayingAudioId(msgId);

    audio.ontimeupdate = () => {
      if (audio.duration && Number.isFinite(audio.duration)) {
        setAudioProgress((prev) => ({
          ...prev,
          [msgId]: Math.min(100, Math.round((audio.currentTime / audio.duration) * 100)),
        }));
      }
    };

    audio.onended = () => {
      setPlayingAudioId(null);
      setAudioProgress((prev) => ({ ...prev, [msgId]: 0 }));
    };

    audio.play().catch(() => {
      setPlayingAudioId(null);
    });
  };

  const filteredPeers = allContacts.filter(
    (p) =>
      p.name.toLowerCase().includes(chatSearch.toLowerCase()) ||
      p.handle.toLowerCase().includes(chatSearch.toLowerCase())
  );

  const filteredGroups = chatGroups.filter((g) =>
    g.name.toLowerCase().includes(chatSearch.toLowerCase()) ||
    (g.description || '').toLowerCase().includes(chatSearch.toLowerCase())
  );

  // Merge Firestore messages + buffered & instant WS messages, strictly for current 1-on-1 conversation
  const currentConversationMessages = useMemo(() => {
    if (!selectedPeer || !user?.id) return [];
    const combined = new Map<string, any>();

    messages.forEach((m) => combined.set(m.id, m));
    recentSocketMessages.forEach((m) => {
      if (m?.id && !combined.has(m.id)) combined.set(m.id, m);
    });
    liveIncomingMessages.forEach((m) => {
      if (m?.id && !combined.has(m.id)) combined.set(m.id, m);
    });

    return Array.from(combined.values())
      .filter((msg) => {
        if (!msg.text && !msg.audioData) return false;
        const isMeToPeer = msg.senderId === user.id && msg.recipientId === selectedPeer.userId;
        const isPeerToMe = msg.senderId === selectedPeer.userId && msg.recipientId === user.id;
        return isMeToPeer || isPeerToMe;
      })
      .sort((a, b) => (a.createdAtMs || 0) - (b.createdAtMs || 0));
  }, [messages, recentSocketMessages, liveIncomingMessages, user?.id, selectedPeer]);

  // Merge Firestore group messages + buffered & instant WS messages for selected group
  const currentGroupMessages = useMemo(() => {
    if (!selectedGroup) return [];
    const combined = new Map<string, GroupMessage>();
    (groupMessages[selectedGroup.id] || []).forEach((m) => combined.set(m.id, m));
    recentGroupSocketMessages.forEach((m) => {
      if (m?.id && m.groupId === selectedGroup.id && !combined.has(m.id)) {
        combined.set(m.id, m);
      }
    });
    liveGroupIncomingMessages.forEach((m) => {
      if (m?.id && m.groupId === selectedGroup.id && !combined.has(m.id)) {
        combined.set(m.id, m);
      }
    });
    return Array.from(combined.values())
      .filter((msg) => Boolean(msg.text || msg.audioData))
      .sort((a, b) => (a.createdAtMs || 0) - (b.createdAtMs || 0));
  }, [selectedGroup, groupMessages, recentGroupSocketMessages, liveGroupIncomingMessages]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [
    activeTab,
    currentConversationMessages.length,
    currentGroupMessages.length,
    selectedPeer?.userId,
    selectedGroup?.id,
  ]);

  const formatAudioDuration = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${String(secs).padStart(2, '0')}`;
  };

  const isPeerOnline = selectedPeer
    ? onlineUsers.some((p) => p.userId === selectedPeer.userId)
    : false;
  const isPeerTyping = selectedPeer ? Boolean(peerTypingMap[selectedPeer.userId]) : false;

  return (
    <div className="w-full h-[calc(100dvh-8rem)] md:h-[calc(100vh-4rem)] bg-white dark:bg-[#0d0d10] md:border-s border-slate-200/80 dark:border-zinc-800/80 overflow-hidden flex flex-col md:flex-row">
      {/* Column 1: Conversations & Friends Contacts */}
      <div
        className={`w-full md:w-80 lg:w-96 border-b md:border-b-0 md:border-e border-slate-200/80 dark:border-zinc-800/80 flex flex-col shrink-0 h-full ${
          mobileShowChat ? 'hidden md:flex' : 'flex'
        }`}
      >
        <div className="p-4 border-b border-slate-100 dark:border-zinc-800/80 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Lock className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            <h3 className="font-bold text-sm text-slate-900 dark:text-white">{t.messages}</h3>
          </div>
          <div className="flex items-center gap-1.5 text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold">
            <Radio className="w-3.5 h-3.5" />
            <span className="tabular-nums">{onlineUsers.length} متصل</span>
          </div>
        </div>

        <div className="p-3 border-b border-slate-100 dark:border-zinc-800/80 space-y-2.5">
          {/* Segmented Switcher: Direct Chats vs Groups */}
          <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 dark:bg-zinc-900 rounded-xl">
            <button
              type="button"
              onClick={() => setActiveTab('direct')}
              className={`h-8 rounded-lg text-xs font-bold transition-colors ${
                activeTab === 'direct'
                  ? 'bg-white dark:bg-zinc-800 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              محادثات خاصة
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('groups')}
              className={`h-8 rounded-lg text-xs font-bold transition-colors flex items-center justify-center gap-1.5 ${
                activeTab === 'groups'
                  ? 'bg-white dark:bg-zinc-800 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              <span>المجموعات</span>
              {chatGroups.length > 0 && (
                <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-blue-500/15 text-blue-600 dark:text-blue-400 tabular-nums">
                  {chatGroups.length}
                </span>
              )}
            </button>
          </div>

          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                dir="auto"
                value={chatSearch}
                onChange={(e) => setChatSearch(e.target.value)}
                placeholder={activeTab === 'groups' ? 'بحث في المجموعات...' : 'بحث في المحادثات...'}
                className="w-full h-10 ps-8 pe-3 bg-slate-100 dark:bg-zinc-900 rounded-xl text-xs text-slate-900 dark:text-white placeholder-slate-400 border-none focus:outline-none focus:ring-2 focus:ring-blue-500/40"
              />
            </div>
            {activeTab === 'groups' && (
              <button
                type="button"
                onClick={() => setShowCreateGroup(true)}
                title="إنشاء مجموعة جديدة"
                className="h-10 px-3 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold flex items-center gap-1 shrink-0 transition-colors"
              >
                <Plus className="w-4 h-4" />
                <span className="hidden sm:inline">إنشاء</span>
              </button>
            )}
          </div>
        </div>

        <div className="divide-y divide-slate-100 dark:divide-zinc-800/60 overflow-y-auto flex-1">
          {activeTab === 'groups' ? (
            filteredGroups.length > 0 ? (
              filteredGroups.map((group) => {
                const isSelected = selectedGroupId === group.id;
                const amCreator = group.creatorId === user?.id;
                const amAdmin = amCreator || group.adminIds.includes(user?.id || '');
                return (
                  <button
                    key={group.id}
                    type="button"
                    onClick={() => handleSelectGroup(group)}
                    className={`w-full text-start p-3.5 flex items-center gap-3 cursor-pointer transition-colors ${
                      isSelected
                        ? 'bg-blue-50/80 dark:bg-blue-500/10'
                        : 'hover:bg-slate-50 dark:hover:bg-zinc-900/60'
                    }`}
                  >
                    <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white flex items-center justify-center shrink-0">
                      <Users className="w-5 h-5" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <h4 className="text-xs font-bold text-slate-900 dark:text-white truncate flex items-center gap-1">
                          <span className="truncate">{group.name}</span>
                          {amCreator ? (
                            <Crown className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                          ) : amAdmin ? (
                            <Shield className="w-3.5 h-3.5 text-blue-500 shrink-0" />
                          ) : null}
                        </h4>
                        <span className="text-[10px] font-semibold text-slate-400 shrink-0 tabular-nums">
                          {group.memberIds.length} عضو
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                        {group.lastMessageText
                          ? `${group.lastMessageSender ? `${group.lastMessageSender}: ` : ''}${group.lastMessageText}`
                          : group.description || 'مجموعة دردشة جديدة'}
                      </p>
                    </div>
                  </button>
                );
              })
            ) : (
              <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400 space-y-3">
                <Users className="w-8 h-8 mx-auto text-slate-400" />
                <p>لا توجد مجموعات بعد. أنشئ مجموعة وأضف الأعضاء والمشرفين.</p>
                <button
                  type="button"
                  onClick={() => setShowCreateGroup(true)}
                  className="px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold inline-flex items-center gap-1.5"
                >
                  <Plus className="w-4 h-4" />
                  <span>إنشاء مجموعة جديدة</span>
                </button>
              </div>
            )
          ) : filteredPeers.length > 0 ? (
            filteredPeers.map((contact) => {
              const isSelected = selectedPeer?.userId === contact.userId;
              const isOnline = onlineUsers.some((p) => p.userId === contact.userId);
              const isFriend = friendsIds.includes(contact.userId);
              const isTyping = peerTypingMap[contact.userId];

              return (
                <button
                  key={contact.userId}
                  type="button"
                  onClick={() => handleSelectContact(contact)}
                  className={`w-full text-start p-3.5 flex items-center gap-3 cursor-pointer transition-colors ${
                    isSelected
                      ? 'bg-blue-50/80 dark:bg-blue-500/10'
                      : 'hover:bg-slate-50 dark:hover:bg-zinc-900/60'
                  }`}
                >
                  <div className="relative shrink-0">
                    <img
                      src={contact.avatar || DEFAULT_AVATAR}
                      alt={contact.name}
                      className="w-11 h-11 rounded-full object-cover ring-1 ring-slate-200 dark:ring-zinc-700"
                    />
                    {isOnline && (
                      <span className="absolute bottom-0 end-0 w-3 h-3 bg-emerald-500 border-2 border-white dark:border-[#0d0d10] rounded-full" />
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <h4 className="text-xs font-bold text-slate-900 dark:text-white truncate flex items-center gap-1">
                        <span className="truncate">{contact.name}</span>
                        {isFriend && (
                          <span className="text-[10px] text-blue-500 font-semibold shrink-0">
                            · صديق
                          </span>
                        )}
                      </h4>
                      <span
                        className={`text-[10px] font-semibold shrink-0 ${
                          isOnline ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400'
                        }`}
                      >
                        {isOnline ? 'متصل' : ''}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                      {isTyping ? 'يكتب الآن...' : contact.handle}
                    </p>
                  </div>
                </button>
              );
            })
          ) : (
            <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400 space-y-3">
              <Users className="w-7 h-7 mx-auto text-slate-400" />
              <p>لا يوجد مستخدمون متاحون للمحادثة حالياً.</p>
              {onGoToFriends && (
                <button
                  onClick={onGoToFriends}
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold inline-flex items-center gap-1.5"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>أضف أصدقاء جدد</span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Column 2: Full-Screen Active Conversation Workspace */}
      <div
        className={`flex-1 flex flex-col h-full bg-[#f8fafc] dark:bg-black relative ${
          !mobileShowChat ? 'hidden md:flex' : 'flex'
        }`}
      >
        {activeTab === 'groups' ? (
          selectedGroup ? (
            <>
              {/* Active Group Header */}
              <div className="p-3.5 bg-white dark:bg-[#0d0d10] border-b border-slate-200/80 dark:border-zinc-800/80 flex items-center justify-between gap-2">
                <div className="flex items-center gap-3 min-w-0">
                  <button
                    onClick={() => setMobileShowChat(false)}
                    className="md:hidden min-h-[40px] px-2 -ms-1 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white rounded-xl hover:bg-slate-100 dark:hover:bg-zinc-900 transition-colors flex items-center gap-1 text-xs font-bold shrink-0"
                  >
                    <ChevronLeft className="w-5 h-5 rtl:rotate-180" />
                    <span>المجموعات</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setShowGroupInfo(true)}
                    className="flex items-center gap-3 min-w-0 text-start hover:opacity-85 transition-opacity"
                  >
                    <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white flex items-center justify-center shrink-0">
                      <Users className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <h4 className="text-sm font-bold text-slate-900 dark:text-white leading-tight truncate flex items-center gap-1.5">
                        <span className="truncate">{selectedGroup.name}</span>
                        {selectedGroup.creatorId === user?.id ? (
                          <Crown className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                        ) : selectedGroup.adminIds.includes(user?.id || '') ? (
                          <Shield className="w-3.5 h-3.5 text-blue-500 shrink-0" />
                        ) : null}
                      </h4>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                        {selectedGroup.memberIds.length} عضو · {selectedGroup.adminIds.length} مشرف
                      </p>
                    </div>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setShowGroupInfo(true)}
                  className="h-10 px-3 bg-slate-100 dark:bg-zinc-900 hover:bg-slate-200 dark:hover:bg-zinc-800 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-bold flex items-center gap-1.5 shrink-0 transition-colors"
                >
                  <Settings2 className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                  <span className="hidden sm:inline">الأعضاء والمشرفون</span>
                </button>
              </div>

              {/* Group Messages */}
              <div className="flex-1 p-4 overflow-y-auto space-y-3">
                {currentGroupMessages.length === 0 && (
                  <div className="text-center py-8 px-4 bg-white dark:bg-[#0d0d10] rounded-3xl border border-slate-200/80 dark:border-zinc-800/80 my-4 shadow-sm">
                    <div className="w-14 h-14 rounded-2xl bg-blue-50 dark:bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center mx-auto mb-3">
                      <Users className="w-7 h-7" />
                    </div>
                    <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                      مرحباً بكم في {selectedGroup.name}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-sm mx-auto leading-relaxed">
                      {selectedGroup.description || 'أرسل أول رسالة للأعضاء، ويمكن للمشرفين إدارة المجموعة من زر الأعضاء والمشرفون.'}
                    </p>
                  </div>
                )}

                {currentGroupMessages.map((msg) => {
                  const isMe = msg.senderId === user?.id;
                  const amGroupAdmin =
                    selectedGroup.creatorId === user?.id ||
                    selectedGroup.adminIds.includes(user?.id || '');
                  const canDeleteMsg = isMe || amGroupAdmin;
                  const senderIsCreator = msg.senderId === selectedGroup.creatorId;
                  const senderIsAdmin = selectedGroup.adminIds.includes(msg.senderId);
                  const progressPct = audioProgress[msg.id] || 0;
                  const isPlayingThis = playingAudioId === msg.id;

                  return (
                    <div key={msg.id} className={`flex flex-col ${isMe ? 'items-end' : 'items-start'}`}>
                      <div className={`flex items-end gap-2 max-w-[85%] sm:max-w-[72%] ${isMe ? 'flex-row-reverse' : 'flex-row'}`}>
                        {!isMe && (
                          <img
                            src={msg.senderAvatar || DEFAULT_AVATAR}
                            alt={msg.senderName}
                            className="w-7 h-7 rounded-full object-cover shrink-0 mb-1 ring-1 ring-slate-200 dark:ring-zinc-700"
                          />
                        )}
                        <div
                          className={`group/msg relative rounded-2xl px-4 py-2.5 shadow-sm text-xs sm:text-[13px] ${
                            isMe
                              ? 'bg-blue-600 text-white rounded-be-none'
                              : 'bg-white dark:bg-zinc-900 text-slate-900 dark:text-slate-100 rounded-bs-none border border-slate-200/80 dark:border-zinc-800'
                          }`}
                        >
                          {!isMe && (
                            <div className="flex items-center gap-1.5 mb-1 text-[11px] font-bold text-blue-600 dark:text-blue-400">
                              <span className="truncate">{msg.senderName}</span>
                              {senderIsCreator ? (
                                <span className="inline-flex items-center gap-0.5 text-[9px] text-amber-500">
                                  <Crown className="w-2.5 h-2.5" /> المؤسس
                                </span>
                              ) : senderIsAdmin ? (
                                <span className="inline-flex items-center gap-0.5 text-[9px] text-blue-500">
                                  <Shield className="w-2.5 h-2.5" /> مشرف
                                </span>
                              ) : null}
                            </div>
                          )}

                          {msg.text && (
                            <p dir="auto" className="leading-relaxed whitespace-pre-wrap break-words">
                              {msg.text}
                            </p>
                          )}

                          {msg.audioData && (
                            <div className="flex items-center gap-3 py-1 min-w-[190px]">
                              <button
                                onClick={() => handleTogglePlayAudio(msg.id, msg.audioData)}
                                className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 transition-transform active:scale-95 ${
                                  isMe
                                    ? 'bg-blue-700 text-white'
                                    : 'bg-slate-100 dark:bg-zinc-800 text-slate-800 dark:text-white'
                                }`}
                              >
                                {isPlayingThis ? (
                                  <Pause className="w-4 h-4" />
                                ) : (
                                  <Play className="w-4 h-4 fill-current" />
                                )}
                              </button>
                              <div className="flex-1 space-y-1.5">
                                <div className="h-1.5 bg-current/25 rounded-full overflow-hidden">
                                  <div
                                    className="h-full bg-current transition-all duration-150"
                                    style={{ width: `${progressPct}%` }}
                                  />
                                </div>
                                <div className="flex justify-between text-[10px] opacity-85">
                                  <span>{t.voiceMessage}</span>
                                  <span className="tabular-nums" dir="ltr">
                                    {formatAudioDuration(msg.audioDuration || 1)}
                                  </span>
                                </div>
                              </div>
                            </div>
                          )}

                          <div
                            className={`flex items-center justify-end gap-1.5 mt-1 text-[10px] ${
                              isMe ? 'text-blue-100/90' : 'text-slate-400'
                            }`}
                          >
                            <span>{msg.timestamp}</span>
                            {canDeleteMsg && (
                              <button
                                type="button"
                                onClick={() => deleteGroupMessage(selectedGroup.id, msg.id)}
                                title="حذف الرسالة"
                                className="opacity-70 hover:opacity-100 transition-opacity"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
                <div ref={messagesEndRef} />
              </div>

              {voiceError && (
                <div className="px-4 py-2 bg-rose-500/10 text-rose-600 dark:text-rose-400 text-xs flex items-center justify-between gap-2 border-t border-rose-500/20">
                  <span className="flex items-center gap-1.5">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{voiceError}</span>
                  </span>
                  <button onClick={() => setVoiceError(null)}>
                    <X className="w-4 h-4" />
                  </button>
                </div>
              )}

              {isRecording ? (
                <div className="p-3 bg-rose-950/30 border-t border-rose-500/30 flex items-center justify-between gap-3">
                  <button
                    onClick={cancelVoiceRecording}
                    className="px-3 py-2 bg-zinc-800 hover:bg-zinc-700 text-slate-200 rounded-xl text-xs font-bold flex items-center gap-1.5"
                  >
                    <X className="w-4 h-4" />
                    <span>إلغاء</span>
                  </button>
                  <div className="flex items-center gap-2 text-rose-400 text-xs font-bold">
                    <span className="w-2.5 h-2.5 rounded-full bg-rose-500 animate-ping" />
                    <span>جاري التسجيل...</span>
                    <span className="font-mono tabular-nums" dir="ltr">
                      {formatAudioDuration(recordingSeconds)}
                    </span>
                  </div>
                  <button
                    onClick={stopAndSendVoiceRecording}
                    className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5"
                  >
                    <Square className="w-3.5 h-3.5 fill-current" />
                    <span>إرسال الصوت</span>
                  </button>
                </div>
              ) : (
                <div className="p-3 bg-white dark:bg-[#0d0d10] border-t border-slate-200/80 dark:border-zinc-800/80 flex items-center gap-2">
                  <button
                    onClick={startVoiceRecording}
                    className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-zinc-900 transition-colors"
                    title="تسجيل رسالة صوتية"
                  >
                    <Mic className="w-5 h-5" />
                  </button>
                  <input
                    type="text"
                    dir="auto"
                    value={inputMessage}
                    onChange={(e) => setInputMessage(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleSendMessage()}
                    placeholder="اكتب رسالة للمجموعة..."
                    className="flex-1 h-11 bg-slate-100 dark:bg-zinc-900 rounded-xl px-4 text-xs sm:text-sm text-slate-900 dark:text-white placeholder-slate-400 border-none focus:outline-none focus:ring-2 focus:ring-blue-500/50"
                  />
                  <button
                    onClick={() => handleSendMessage()}
                    disabled={!inputMessage.trim() || isSending}
                    className="min-w-[44px] min-h-[44px] flex items-center justify-center bg-blue-600 hover:bg-blue-700 disabled:opacity-40 text-white rounded-xl shadow-sm transition-all active:scale-95"
                  >
                    <Send className="w-4 h-4" />
                  </button>
                </div>
              )}
            </>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center p-6 text-center space-y-3">
              <div className="w-14 h-14 rounded-2xl bg-blue-50 dark:bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center">
                <Users className="w-7 h-7" />
              </div>
              <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                اختر مجموعة أو أنشئ مجموعة جديدة
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-xs">
                اجمع أصدقاءك في محادثة جماعية واحدة مع إدارة كاملة للأعضاء والمشرفين.
              </p>
              <button
                type="button"
                onClick={() => setShowCreateGroup(true)}
                className="px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold inline-flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4" />
                <span>إنشاء مجموعة جديدة</span>
              </button>
            </div>
          )
        ) : selectedPeer ? (
          <>
            {/* Active Peer Header */}
            <div className="p-3.5 bg-white dark:bg-[#0d0d10] border-b border-slate-200/80 dark:border-zinc-800/80 flex items-center justify-between gap-2">
              <div className="flex items-center gap-3 min-w-0">
                <button
                  onClick={() => setMobileShowChat(false)}
                  className="md:hidden min-h-[40px] px-2 -ms-1 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white rounded-xl hover:bg-slate-100 dark:hover:bg-zinc-900 transition-colors flex items-center gap-1 text-xs font-bold shrink-0"
                >
                  <ChevronLeft className="w-5 h-5 rtl:rotate-180" />
                  <span>المحادثات</span>
                </button>

                <button
                  type="button"
                  onClick={() => onOpenProfile && onOpenProfile(selectedPeer.userId)}
                  className="flex items-center gap-3 min-w-0 text-start hover:opacity-85 transition-opacity"
                >
                  <div className="relative shrink-0">
                    <img
                      src={selectedPeer.avatar || DEFAULT_AVATAR}
                      alt={selectedPeer.name}
                      className="w-10 h-10 rounded-full object-cover ring-1 ring-slate-200 dark:ring-zinc-700"
                    />
                    {isPeerOnline && (
                      <span className="absolute bottom-0 end-0 w-2.5 h-2.5 bg-emerald-500 border-2 border-white dark:border-[#0d0d10] rounded-full" />
                    )}
                  </div>

                  <div className="min-w-0">
                    <h4 className="text-sm font-bold text-slate-900 dark:text-white leading-tight flex items-center gap-1.5 truncate">
                      <span className="truncate">{selectedPeer.name}</span>
                      {selectedPeer.isVerified && (
                        <CheckCircle2 className="w-4 h-4 text-blue-500 shrink-0" />
                      )}
                    </h4>
                    <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      <Shield className="w-3 h-3 text-blue-500 shrink-0" />
                      <span>
                        {isPeerTyping
                          ? 'يكتب الآن...'
                          : isPeerOnline
                          ? 'متصل الآن'
                          : selectedPeer.handle}
                      </span>
                    </div>
                  </div>
                </button>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  onClick={() => canCallPeer && startCall(selectedPeer, 'audio')}
                  disabled={!canCallPeer}
                  className="min-w-[44px] min-h-[44px] flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-zinc-900 disabled:opacity-40 rounded-xl transition-colors"
                  title={canCallPeer ? t.audioCall : 'المكالمات مقتصرة على الأصدقاء حسب إعداداتك'}
                >
                  <Phone className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                </button>
                <button
                  onClick={() => canCallPeer && startCall(selectedPeer, 'video')}
                  disabled={!canCallPeer}
                  className="min-w-[44px] min-h-[44px] flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-zinc-900 disabled:opacity-40 rounded-xl transition-colors"
                  title={canCallPeer ? t.videoCall : 'المكالمات مقتصرة على الأصدقاء حسب إعداداتك'}
                >
                  <Video className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                </button>
              </div>
            </div>

            {/* Thread Messages */}
            <div className="flex-1 p-4 overflow-y-auto space-y-3">
              {hasMoreMessages && (
                <div className="flex justify-center pb-1">
                  <button
                    type="button"
                    onClick={loadOlderMessages}
                    disabled={loadingMoreMessages}
                    className="px-4 py-1.5 bg-white dark:bg-zinc-900 hover:bg-slate-100 dark:hover:bg-zinc-800 border border-slate-200 dark:border-zinc-800 rounded-xl text-[11px] font-bold text-blue-600 dark:text-blue-400 shadow-sm disabled:opacity-50 flex items-center gap-1.5"
                  >
                    {loadingMoreMessages && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>{loadingMoreMessages ? 'جاري التحميل...' : 'تحميل رسائل أقدم'}</span>
                  </button>
                </div>
              )}
              {currentConversationMessages.length === 0 && (
                <div className="text-center py-8 px-4 bg-white dark:bg-[#0d0d10] rounded-3xl border border-slate-200/80 dark:border-zinc-800/80 my-4 shadow-sm">
                  <div className="w-14 h-14 rounded-2xl bg-blue-50 dark:bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center mx-auto mb-3">
                    <MessageSquare className="w-7 h-7" />
                  </div>
                  <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                    ابدأ محادثة خاصة مع {selectedPeer.name}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-sm mx-auto leading-relaxed">
                    يمكنك إرسال رسائل نصية فورية، تسجيل مقاطع صوتية حقيقية، أو إجراء مكالمة صوت/فيديو.
                  </p>
                  {canMessagePeer && (
                    <div className="flex flex-wrap items-center justify-center gap-2 mt-4">
                      {['مرحباً 👋', 'السلام عليكم', 'كيف حالك؟'].map((starter) => (
                        <button
                          key={starter}
                          onClick={() => handleSendMessage(starter)}
                          className="px-3.5 py-2 bg-blue-50 dark:bg-blue-500/10 hover:bg-blue-100 dark:hover:bg-blue-500/20 text-blue-700 dark:text-blue-300 rounded-xl text-xs font-semibold transition-colors border border-blue-200/70 dark:border-blue-500/20"
                        >
                          {starter}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {currentConversationMessages.map((msg) => {
                const isMe = msg.senderId === user?.id;
                const progressPct = audioProgress[msg.id] || 0;
                const isPlayingThis = playingAudioId === msg.id;

                return (
                  <div key={msg.id} className={`flex flex-col ${isMe ? 'items-end' : 'items-start'}`}>
                    <div
                      className={`max-w-[82%] sm:max-w-[70%] rounded-2xl px-4 py-2.5 shadow-sm text-xs sm:text-[13px] ${
                        isMe
                          ? 'bg-blue-600 text-white rounded-be-none'
                          : 'bg-white dark:bg-zinc-900 text-slate-900 dark:text-slate-100 rounded-bs-none border border-slate-200/80 dark:border-zinc-800'
                      }`}
                    >
                      {msg.text && (
                        <p dir="auto" className="leading-relaxed whitespace-pre-wrap break-words">
                          {msg.text}
                        </p>
                      )}

                      {msg.audioData && (
                        <div className="flex items-center gap-3 py-1 min-w-[190px]">
                          <button
                            onClick={() => handleTogglePlayAudio(msg.id, msg.audioData)}
                            className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 transition-transform active:scale-95 ${
                              isMe
                                ? 'bg-blue-700 text-white'
                                : 'bg-slate-100 dark:bg-zinc-800 text-slate-800 dark:text-white'
                            }`}
                          >
                            {isPlayingThis ? (
                              <Pause className="w-4 h-4" />
                            ) : (
                              <Play className="w-4 h-4 fill-current" />
                            )}
                          </button>
                          <div className="flex-1 space-y-1.5">
                            <div className="h-1.5 bg-current/25 rounded-full overflow-hidden">
                              <div
                                className="h-full bg-current transition-all duration-150"
                                style={{ width: `${progressPct}%` }}
                              />
                            </div>
                            <div className="flex justify-between text-[10px] opacity-85">
                              <span>{t.voiceMessage}</span>
                              <span className="tabular-nums" dir="ltr">
                                {formatAudioDuration(msg.audioDuration || 1)}
                              </span>
                            </div>
                          </div>
                        </div>
                      )}

                      <div
                        className={`flex items-center justify-end gap-1 mt-1 text-[10px] ${
                          isMe ? 'text-blue-100/90' : 'text-slate-400'
                        }`}
                      >
                        <span>{msg.timestamp}</span>
                        {isMe && settings.showReadReceipts && <CheckCheck className="w-3.5 h-3.5" />}
                      </div>
                    </div>
                  </div>
                );
              })}
              <div ref={messagesEndRef} />
            </div>

            {/* Voice Error Banner */}
            {voiceError && (
              <div className="px-4 py-2 bg-rose-500/10 text-rose-600 dark:text-rose-400 text-xs flex items-center justify-between gap-2 border-t border-rose-500/20">
                <span className="flex items-center gap-1.5">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{voiceError}</span>
                </span>
                <button onClick={() => setVoiceError(null)}>
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            {/* Privacy Gate Notice if friends-only */}
            {!canMessagePeer && (
              <div className="px-4 py-3 bg-amber-500/10 border-t border-amber-500/20 text-amber-600 dark:text-amber-400 text-xs text-center font-semibold">
                إعدادات الخصوصية لديك تقصر المراسلة على الأصدقاء فقط. أضف {selectedPeer.name} كصديق أولاً أو عدّل الإعدادات.
              </div>
            )}

            {/* Live Recording Bar OR Text Input */}
            {isRecording ? (
              <div className="p-3 bg-rose-950/30 border-t border-rose-500/30 flex items-center justify-between gap-3">
                <button
                  onClick={cancelVoiceRecording}
                  className="px-3 py-2 bg-zinc-800 hover:bg-zinc-700 text-slate-200 rounded-xl text-xs font-bold flex items-center gap-1.5"
                >
                  <X className="w-4 h-4" />
                  <span>إلغاء</span>
                </button>

                <div className="flex items-center gap-2 text-rose-400 text-xs font-bold">
                  <span className="w-2.5 h-2.5 rounded-full bg-rose-500 animate-ping" />
                  <span>جاري التسجيل...</span>
                  <span className="font-mono tabular-nums" dir="ltr">
                    {formatAudioDuration(recordingSeconds)}
                  </span>
                </div>

                <button
                  onClick={stopAndSendVoiceRecording}
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5"
                >
                  <Square className="w-3.5 h-3.5 fill-current" />
                  <span>إرسال الصوت</span>
                </button>
              </div>
            ) : (
              <div className="p-3 bg-white dark:bg-[#0d0d10] border-t border-slate-200/80 dark:border-zinc-800/80 flex items-center gap-2">
                <button
                  onClick={startVoiceRecording}
                  disabled={!canMessagePeer}
                  className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-zinc-900 disabled:opacity-40 transition-colors"
                  title="تسجيل رسالة صوتية حقيقية"
                >
                  <Mic className="w-5 h-5" />
                </button>

                <input
                  type="text"
                  dir="auto"
                  disabled={!canMessagePeer}
                  value={inputMessage}
                  onChange={(e) => handleInputChange(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleSendMessage()}
                  placeholder={t.typeMessage}
                  className="flex-1 h-11 bg-slate-100 dark:bg-zinc-900 rounded-xl px-4 text-xs sm:text-sm text-slate-900 dark:text-white placeholder-slate-400 border-none focus:outline-none focus:ring-2 focus:ring-blue-500/50 disabled:opacity-50"
                />

                <button
                  onClick={() => handleSendMessage()}
                  disabled={!canMessagePeer || !inputMessage.trim()}
                  className="min-w-[44px] min-h-[44px] flex items-center justify-center bg-blue-600 hover:bg-blue-700 disabled:opacity-40 text-white rounded-xl shadow-sm transition-all active:scale-95"
                >
                  <Send className="w-4 h-4" />
                </button>
              </div>
            )}
          </>
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center p-6 text-center space-y-3">
            <MessageSquare className="w-10 h-10 text-slate-400" />
            <h3 className="font-bold text-sm text-slate-900 dark:text-white">
              اختر صديقاً لبدء المحادثة
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-xs">
              أضف أصدقاء من قائمة الأصدقاء واختر أي شخص من القائمة للبدء فوراً.
            </p>
          </div>
        )}
      </div>

      {/* Group Modals */}
      <CreateGroupModal
        isOpen={showCreateGroup}
        onClose={() => setShowCreateGroup(false)}
        availableUsers={allContacts}
        friendsIds={friendsIds}
        onCreate={async (payload) => {
          const created = await createChatGroup(payload);
          if (created) {
            setActiveTab('groups');
            setSelectedGroupId(created.id);
            setMobileShowChat(true);
          }
          return created;
        }}
      />

      <GroupInfoModal
        isOpen={showGroupInfo}
        onClose={() => setShowGroupInfo(false)}
        group={selectedGroup}
        currentUserId={user?.id || ''}
        currentUserProfile={{
          name: user?.name || 'مستخدم وصول',
          handle: user?.handle || '@user',
          avatar: user?.avatar || DEFAULT_AVATAR,
        }}
        allContacts={allContacts}
        onUpdateInfo={updateChatGroupInfo}
        onAddMember={addGroupMember}
        onRemoveMember={removeGroupMember}
        onToggleAdmin={toggleGroupAdmin}
        onLeaveGroup={leaveChatGroup}
        onDeleteGroup={deleteChatGroup}
      />
    </div>
  );
};
