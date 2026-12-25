import React, { useState, useMemo } from 'react';
import { ChatGroup } from '../context/SocialContext';
import { OnlinePeer } from '../context/RealtimeContext';
import { DEFAULT_AVATAR } from '../utils/defaultAssets';
import {
  X,
  Users,
  Shield,
  Crown,
  Search,
  Check,
  UserPlus,
  UserMinus,
  LogOut,
  Trash2,
  Edit3,
  Loader2,
  AlertCircle,
  ShieldOff,
} from 'lucide-react';

interface CreateGroupModalProps {
  isOpen: boolean;
  onClose: () => void;
  availableUsers: OnlinePeer[];
  friendsIds: string[];
  onCreate: (payload: { name: string; description?: string; memberIds: string[] }) => Promise<ChatGroup | null>;
}

export const CreateGroupModal: React.FC<CreateGroupModalProps> = ({
  isOpen,
  onClose,
  availableUsers,
  friendsIds,
  onCreate,
}) => {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [search, setSearch] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return availableUsers
      .filter((u) => !q || u.name.toLowerCase().includes(q) || u.handle.toLowerCase().includes(q))
      .sort((a, b) => {
        const aFriend = friendsIds.includes(a.userId) ? 0 : 1;
        const bFriend = friendsIds.includes(b.userId) ? 0 : 1;
        return aFriend - bFriend;
      });
  }, [availableUsers, search, friendsIds]);

  if (!isOpen) return null;

  const toggleUser = (userId: string) => {
    setSelectedIds((prev) =>
      prev.includes(userId) ? prev.filter((id) => id !== userId) : prev.length < 99 ? [...prev, userId] : prev
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    if (!cleanName) {
      setError('يرجى كتابة اسم المجموعة.');
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      const created = await onCreate({
        name: cleanName,
        description: description.trim(),
        memberIds: selectedIds,
      });
      if (created) {
        setName('');
        setDescription('');
        setSearch('');
        setSelectedIds([]);
        onClose();
      } else {
        setError('تعذر إنشاء المجموعة حالياً. حاول مرة أخرى.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div
        dir="rtl"
        className="w-full max-w-md bg-white dark:bg-[#141419] border border-slate-200 dark:border-zinc-800 rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[88dvh]"
      >
        <div className="px-5 py-4 border-b border-slate-100 dark:border-zinc-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-2xl bg-blue-50 dark:bg-blue-500/15 text-blue-600 dark:text-blue-400 flex items-center justify-center">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-sm text-slate-900 dark:text-white">إنشاء مجموعة جديدة</h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                أنت ستكون المؤسس والمشرف الأول
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-zinc-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 space-y-4">
          {error && (
            <div className="px-3.5 py-2.5 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-600 dark:text-rose-400 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-700 dark:text-slate-300">اسم المجموعة *</label>
            <input
              type="text"
              dir="auto"
              maxLength={80}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="مثال: أصدقاء الجامعة، فريق العمل..."
              className="w-full h-11 px-3.5 bg-slate-100 dark:bg-zinc-900 rounded-xl text-xs sm:text-sm text-slate-900 dark:text-white placeholder-slate-400 border-none focus:outline-none focus:ring-2 focus:ring-blue-500/50"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
              وصف مختصر (اختياري)
            </label>
            <textarea
              dir="auto"
              maxLength={300}
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="نبذة عن هدف المجموعة وقوانينها..."
              className="w-full px-3.5 py-2.5 bg-slate-100 dark:bg-zinc-900 rounded-xl text-xs sm:text-sm text-slate-900 dark:text-white placeholder-slate-400 border-none focus:outline-none focus:ring-2 focus:ring-blue-500/50 resize-none"
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                اختر الأعضاء ({selectedIds.length} محدد)
              </label>
              {selectedIds.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSelectedIds([])}
                  className="text-[11px] text-blue-600 dark:text-blue-400 font-semibold"
                >
                  إلغاء التحديد
                </button>
              )}
            </div>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                dir="auto"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="ابحث عن مستخدم لإضافته..."
                className="w-full h-10 ps-8 pe-3 bg-slate-100 dark:bg-zinc-900 rounded-xl text-xs text-slate-900 dark:text-white placeholder-slate-400 border-none focus:outline-none focus:ring-2 focus:ring-blue-500/40"
              />
            </div>

            <div className="max-h-52 overflow-y-auto divide-y divide-slate-100 dark:divide-zinc-800/70 rounded-2xl border border-slate-200/80 dark:border-zinc-800">
              {filteredUsers.length > 0 ? (
                filteredUsers.map((peer) => {
                  const isPicked = selectedIds.includes(peer.userId);
                  const isFriend = friendsIds.includes(peer.userId);
                  return (
                    <button
                      key={peer.userId}
                      type="button"
                      onClick={() => toggleUser(peer.userId)}
                      className={`w-full p-2.5 flex items-center gap-3 text-start transition-colors ${
                        isPicked
                          ? 'bg-blue-50/80 dark:bg-blue-500/10'
                          : 'hover:bg-slate-50 dark:hover:bg-zinc-900/60'
                      }`}
                    >
                      <img
                        src={peer.avatar || DEFAULT_AVATAR}
                        alt={peer.name}
                        className="w-9 h-9 rounded-full object-cover shrink-0 ring-1 ring-slate-200 dark:ring-zinc-700"
                      />
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-bold text-slate-900 dark:text-white truncate flex items-center gap-1">
                          <span className="truncate">{peer.name}</span>
                          {isFriend && (
                            <span className="text-[10px] text-blue-500 font-semibold shrink-0">
                              · صديق
                            </span>
                          )}
                        </p>
                        <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                          {peer.handle}
                        </p>
                      </div>
                      <span
                        className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 border transition-colors ${
                          isPicked
                            ? 'bg-blue-600 border-blue-600 text-white'
                            : 'border-slate-300 dark:border-zinc-600'
                        }`}
                      >
                        {isPicked && <Check className="w-3.5 h-3.5" />}
                      </span>
                    </button>
                  );
                })
              ) : (
                <p className="p-4 text-center text-xs text-slate-500 dark:text-slate-400">
                  لا يوجد مستخدمون مطابقون للبحث.
                </p>
              )}
            </div>
          </div>

          <div className="pt-2 flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 h-11 rounded-xl bg-slate-100 dark:bg-zinc-800 hover:bg-slate-200 dark:hover:bg-zinc-700 text-slate-700 dark:text-slate-200 text-xs font-bold transition-colors"
            >
              إلغاء
            </button>
            <button
              type="submit"
              disabled={submitting || !name.trim()}
              className="flex-1 h-11 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors"
            >
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>إنشاء المجموعة</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

interface GroupInfoModalProps {
  isOpen: boolean;
  onClose: () => void;
  group: ChatGroup | null;
  currentUserId: string;
  currentUserProfile: { name: string; handle: string; avatar: string };
  allContacts: OnlinePeer[];
  onUpdateInfo: (groupId: string, payload: { name: string; description?: string }) => Promise<{ ok: boolean; error?: string }>;
  onAddMember: (groupId: string, userId: string) => Promise<{ ok: boolean; error?: string }>;
  onRemoveMember: (groupId: string, userId: string) => Promise<{ ok: boolean; error?: string }>;
  onToggleAdmin: (groupId: string, userId: string) => Promise<{ ok: boolean; error?: string }>;
  onLeaveGroup: (groupId: string) => Promise<{ ok: boolean; error?: string }>;
  onDeleteGroup: (groupId: string) => Promise<{ ok: boolean; error?: string }>;
}

export const GroupInfoModal: React.FC<GroupInfoModalProps> = ({
  isOpen,
  onClose,
  group,
  currentUserId,
  currentUserProfile,
  allContacts,
  onUpdateInfo,
  onAddMember,
  onRemoveMember,
  onToggleAdmin,
  onLeaveGroup,
  onDeleteGroup,
}) => {
  const [isEditing, setIsEditing] = useState(false);
  const [editName, setEditName] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [showAddMembers, setShowAddMembers] = useState(false);
  const [addSearch, setAddSearch] = useState('');
  const [busyUserId, setBusyUserId] = useState<string | null>(null);
  const [savingInfo, setSavingInfo] = useState(false);
  const [confirmAction, setConfirmAction] = useState<'leave' | 'delete' | null>(null);
  const [statusMessage, setStatusMessage] = useState<{ type: 'error' | 'ok'; text: string } | null>(null);

  if (!isOpen || !group) return null;

  const isCreator = group.creatorId === currentUserId;
  const isAdmin = isCreator || group.adminIds.includes(currentUserId);

  const contactById = new Map<string, { name: string; handle: string; avatar: string }>();
  contactById.set(currentUserId, currentUserProfile);
  allContacts.forEach((c) => {
    contactById.set(c.userId, { name: c.name, handle: c.handle, avatar: c.avatar });
  });

  // Sort members: Creator first, then Admins, then regular Members
  const sortedMembers = [...group.memberIds].sort((a, b) => {
    const rank = (id: string) => (id === group.creatorId ? 0 : group.adminIds.includes(id) ? 1 : 2);
    return rank(a) - rank(b);
  });

  const nonMembers = allContacts.filter(
    (c) =>
      !group.memberIds.includes(c.userId) &&
      (!addSearch.trim() ||
        c.name.toLowerCase().includes(addSearch.trim().toLowerCase()) ||
        c.handle.toLowerCase().includes(addSearch.trim().toLowerCase()))
  );

  const handleOpenEdit = () => {
    setEditName(group.name);
    setEditDesc(group.description || '');
    setIsEditing(true);
    setStatusMessage(null);
  };

  const handleSaveInfo = async () => {
    setSavingInfo(true);
    setStatusMessage(null);
    const res = await onUpdateInfo(group.id, { name: editName, description: editDesc });
    setSavingInfo(false);
    if (res.ok) {
      setIsEditing(false);
      setStatusMessage({ type: 'ok', text: 'تم تحديث بيانات المجموعة.' });
    } else {
      setStatusMessage({ type: 'error', text: res.error || 'تعذر التحديث.' });
    }
  };

  const handleMemberAction = async (userId: string, fn: () => Promise<{ ok: boolean; error?: string }>) => {
    setBusyUserId(userId);
    setStatusMessage(null);
    const res = await fn();
    setBusyUserId(null);
    if (!res.ok) {
      setStatusMessage({ type: 'error', text: res.error || 'تعذر تنفيذ الإجراء.' });
    }
  };

  const handleConfirmLeaveOrDelete = async () => {
    if (!confirmAction) return;
    setStatusMessage(null);
    const res =
      confirmAction === 'delete'
        ? await onDeleteGroup(group.id)
        : await onLeaveGroup(group.id);
    if (res.ok) {
      setConfirmAction(null);
      onClose();
    } else {
      setStatusMessage({ type: 'error', text: res.error || 'تعذر تنفيذ الإجراء.' });
      setConfirmAction(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div
        dir="rtl"
        className="w-full max-w-lg bg-white dark:bg-[#141419] border border-slate-200 dark:border-zinc-800 rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[88dvh]"
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-100 dark:border-zinc-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white flex items-center justify-center shrink-0">
              <Users className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="font-bold text-sm text-slate-900 dark:text-white truncate">{group.name}</h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {group.memberIds.length} عضو · {group.adminIds.length} مشرف
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-zinc-800 shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {statusMessage && (
            <div
              className={`px-3.5 py-2.5 rounded-xl text-xs flex items-center gap-2 border ${
                statusMessage.type === 'error'
                  ? 'bg-rose-500/10 border-rose-500/20 text-rose-600 dark:text-rose-400'
                  : 'bg-emerald-500/10 border-emerald-500/20 text-emerald-600 dark:text-emerald-400'
              }`}
            >
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{statusMessage.text}</span>
            </div>
          )}

          {/* Description & Admin Edit */}
          <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-zinc-900/70 border border-slate-200/70 dark:border-zinc-800 space-y-2.5">
            {isEditing ? (
              <div className="space-y-2.5">
                <input
                  type="text"
                  dir="auto"
                  maxLength={80}
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full h-10 px-3 bg-white dark:bg-zinc-800 rounded-xl text-xs font-bold text-slate-900 dark:text-white border border-slate-200 dark:border-zinc-700 focus:outline-none focus:ring-2 focus:ring-blue-500/50"
                />
                <textarea
                  dir="auto"
                  maxLength={300}
                  rows={2}
                  value={editDesc}
                  onChange={(e) => setEditDesc(e.target.value)}
                  placeholder="وصف المجموعة..."
                  className="w-full px-3 py-2 bg-white dark:bg-zinc-800 rounded-xl text-xs text-slate-900 dark:text-white border border-slate-200 dark:border-zinc-700 focus:outline-none focus:ring-2 focus:ring-blue-500/50 resize-none"
                />
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleSaveInfo}
                    disabled={savingInfo || !editName.trim()}
                    className="px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold flex items-center gap-1.5"
                  >
                    {savingInfo && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>حفظ</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsEditing(false)}
                    className="px-3 py-2 bg-slate-200 dark:bg-zinc-700 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-bold"
                  >
                    إلغاء
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex items-start justify-between gap-3">
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  {group.description || 'لا يوجد وصف للمجموعة بعد.'}
                </p>
                {isAdmin && (
                  <button
                    type="button"
                    onClick={handleOpenEdit}
                    className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-zinc-700 flex items-center gap-1 shrink-0"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>تعديل</span>
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Add Members Panel (Admins / Creator only) */}
          {isAdmin && (
            <div className="space-y-2.5">
              <button
                type="button"
                onClick={() => setShowAddMembers((prev) => !prev)}
                className="w-full h-10 px-3.5 rounded-xl bg-blue-50 dark:bg-blue-500/10 hover:bg-blue-100 dark:hover:bg-blue-500/20 border border-blue-200/70 dark:border-blue-500/25 text-blue-700 dark:text-blue-300 text-xs font-bold flex items-center justify-center gap-1.5 transition-colors"
              >
                <UserPlus className="w-4 h-4" />
                <span>{showAddMembers ? 'إخفاء قائمة الإضافة' : 'إضافة أعضاء للمجموعة'}</span>
              </button>

              {showAddMembers && (
                <div className="p-3 rounded-2xl border border-slate-200 dark:border-zinc-800 space-y-2.5 bg-slate-50/60 dark:bg-zinc-900/40">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      dir="auto"
                      value={addSearch}
                      onChange={(e) => setAddSearch(e.target.value)}
                      placeholder="ابحث لإضافة عضو..."
                      className="w-full h-9 ps-8 pe-3 bg-white dark:bg-zinc-800 rounded-xl text-xs text-slate-900 dark:text-white border border-slate-200 dark:border-zinc-700 focus:outline-none"
                    />
                  </div>
                  <div className="max-h-40 overflow-y-auto divide-y divide-slate-100 dark:divide-zinc-800">
                    {nonMembers.length > 0 ? (
                      nonMembers.map((peer) => (
                        <div key={peer.userId} className="py-2 flex items-center gap-2.5">
                          <img
                            src={peer.avatar || DEFAULT_AVATAR}
                            alt={peer.name}
                            className="w-8 h-8 rounded-full object-cover shrink-0"
                          />
                          <div className="flex-1 min-w-0">
                            <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                              {peer.name}
                            </p>
                            <p className="text-[10px] text-slate-500 truncate">{peer.handle}</p>
                          </div>
                          <button
                            type="button"
                            disabled={busyUserId === peer.userId}
                            onClick={() =>
                              handleMemberAction(peer.userId, () => onAddMember(group.id, peer.userId))
                            }
                            className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white rounded-lg text-[11px] font-bold shrink-0"
                          >
                            {busyUserId === peer.userId ? '...' : 'إضافة'}
                          </button>
                        </div>
                      ))
                    ) : (
                      <p className="py-3 text-center text-[11px] text-slate-500">
                        جميع المستخدمين المتاحين أعضاء بالفعل.
                      </p>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Members & Admins List */}
          <div className="space-y-2">
            <h4 className="text-xs font-bold text-slate-700 dark:text-slate-300">
              الأعضاء والمشرفون ({sortedMembers.length})
            </h4>
            <div className="divide-y divide-slate-100 dark:divide-zinc-800 rounded-2xl border border-slate-200/80 dark:border-zinc-800 overflow-hidden">
              {sortedMembers.map((memberId) => {
                const info = contactById.get(memberId) || {
                  name: 'مستخدم وصول',
                  handle: `@${memberId.slice(0, 6)}`,
                  avatar: DEFAULT_AVATAR,
                };
                const memberIsCreator = memberId === group.creatorId;
                const memberIsAdmin = group.adminIds.includes(memberId);
                const isSelf = memberId === currentUserId;
                const canManageThisMember = isAdmin && !memberIsCreator && !isSelf;

                return (
                  <div
                    key={memberId}
                    className="p-3 flex items-center gap-3 bg-white dark:bg-[#141419]"
                  >
                    <img
                      src={info.avatar || DEFAULT_AVATAR}
                      alt={info.name}
                      className="w-10 h-10 rounded-full object-cover shrink-0 ring-1 ring-slate-200 dark:ring-zinc-700"
                    />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                          {info.name} {isSelf ? '(أنت)' : ''}
                        </span>
                        {memberIsCreator ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-600 dark:text-amber-400 text-[10px] font-bold">
                            <Crown className="w-3 h-3" />
                            <span>المؤسس</span>
                          </span>
                        ) : memberIsAdmin ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-blue-500/15 text-blue-600 dark:text-blue-400 text-[10px] font-bold">
                            <Shield className="w-3 h-3" />
                            <span>مشرف</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-slate-100 dark:bg-zinc-800 text-slate-500 dark:text-slate-400 text-[10px] font-semibold">
                            عضو
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                        {info.handle}
                      </p>
                    </div>

                    {canManageThisMember && (
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          disabled={busyUserId === memberId}
                          onClick={() =>
                            handleMemberAction(memberId, () => onToggleAdmin(group.id, memberId))
                          }
                          title={memberIsAdmin ? 'إزالة الإشراف' : 'ترقية لمشرف'}
                          className={`p-2 rounded-lg text-[11px] font-bold transition-colors disabled:opacity-40 ${
                            memberIsAdmin
                              ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400 hover:bg-amber-500/20'
                              : 'bg-blue-500/10 text-blue-600 dark:text-blue-400 hover:bg-blue-500/20'
                          }`}
                        >
                          {memberIsAdmin ? (
                            <ShieldOff className="w-4 h-4" />
                          ) : (
                            <Shield className="w-4 h-4" />
                          )}
                        </button>
                        <button
                          type="button"
                          disabled={busyUserId === memberId}
                          onClick={() =>
                            handleMemberAction(memberId, () => onRemoveMember(group.id, memberId))
                          }
                          title="إزالة من المجموعة"
                          className="p-2 rounded-lg bg-rose-500/10 text-rose-600 dark:text-rose-400 hover:bg-rose-500/20 disabled:opacity-40 transition-colors"
                        >
                          <UserMinus className="w-4 h-4" />
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Inline Confirmation for Leave / Delete */}
          {confirmAction ? (
            <div className="p-3.5 rounded-2xl bg-rose-500/10 border border-rose-500/25 space-y-2.5">
              <p className="text-xs font-bold text-rose-600 dark:text-rose-400">
                {confirmAction === 'delete'
                  ? 'هل أنت متأكد من حذف المجموعة نهائياً؟'
                  : 'هل أنت متأكد من مغادرة هذه المجموعة؟'}
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleConfirmLeaveOrDelete}
                  className="flex-1 h-9 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold"
                >
                  تأكيد
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmAction(null)}
                  className="flex-1 h-9 rounded-xl bg-slate-200 dark:bg-zinc-800 text-slate-700 dark:text-slate-200 text-xs font-bold"
                >
                  إلغاء
                </button>
              </div>
            </div>
          ) : isCreator ? (
            <button
              type="button"
              onClick={() => setConfirmAction('delete')}
              className="w-full h-11 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 text-xs font-bold flex items-center justify-center gap-1.5 transition-colors"
            >
              <Trash2 className="w-4 h-4" />
              <span>حذف المجموعة</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmAction('leave')}
              className="w-full h-11 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 text-xs font-bold flex items-center justify-center gap-1.5 transition-colors"
            >
              <LogOut className="w-4 h-4" />
              <span>مغادرة المجموعة</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
