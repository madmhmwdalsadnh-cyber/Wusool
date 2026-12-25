import React, { useState } from 'react';
import { useSocial, Community } from '../context/SocialContext';
import { translations } from '../utils/translations';
import {
  Users,
  Lock,
  Globe,
  Plus,
  Shield,
  Check,
  Search,
  MessageSquare,
  Sparkles,
  Loader2,
} from 'lucide-react';

export const CommunitiesView: React.FC = () => {
  const {
    lang,
    communities,
    hasMoreCommunities,
    loadingMoreCommunities,
    loadMoreCommunities,
    createCommunity,
    toggleJoinCommunity,
  } = useSocial();
  const t = translations[lang];

  const [activeTab, setActiveTab] = useState<'all' | 'joined'>('all');
  const [filterQuery, setFilterQuery] = useState('');
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newName, setNewName] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newIsPrivate, setNewIsPrivate] = useState(false);
  const [newCategory, setNewCategory] = useState('تقنية');
  const [isCreating, setIsCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  const handleToggleJoin = async (id: string) => {
    try {
      await toggleJoinCommunity(id);
    } catch {
      // ignore transient toggle error
    }
  };

  const handleCreateCommunity = async () => {
    if (!newName.trim() || isCreating) return;
    setIsCreating(true);
    setCreateError(null);
    try {
      await createCommunity({
        name: newName,
        description: newDesc || 'مجتمع جديد لتبادل الأفكار والخبرات',
        isPrivate: newIsPrivate,
        category: newCategory,
      });
      setNewName('');
      setNewDesc('');
      setShowCreateModal(false);
    } catch {
      setCreateError('تعذر إنشاء المجتمع الآن، تأكد من الاتصال ثم أعد المحاولة.');
    } finally {
      setIsCreating(false);
    }
  };

  const filtered = communities.filter((c) => {
    const matchesSearch =
      c.name.toLowerCase().includes(filterQuery.toLowerCase()) ||
      c.description.toLowerCase().includes(filterQuery.toLowerCase());
    if (activeTab === 'joined') return matchesSearch && c.isJoined;
    return matchesSearch;
  });

  return (
    <div className="w-full max-w-5xl mx-auto space-y-6">
      {/* Top Banner & Header */}
      <div className="bg-gradient-to-r from-zinc-950 via-[#0d0d10] to-black rounded-3xl p-6 sm:p-8 text-white relative overflow-hidden shadow-lg border border-zinc-800/80">
        <div className="relative z-10 max-w-xl">
          <div className="flex items-center gap-2 text-sky-300 text-xs font-semibold mb-2">
            <Users className="w-4 h-4" />
            <span>نظام إدارة المجتمعات والمجموعات</span>
          </div>
          <h2 className="text-xl sm:text-2xl font-bold tracking-tight">
            انضم إلى مجتمعات متخصصة تناسب اهتماماتك وشغفك
          </h2>
          <p className="text-xs sm:text-sm text-slate-300 mt-2 leading-relaxed">
            مجموعات عامة وخاصة مع حوكمة واضحة لحماية الخصوصية وتبادل المعرفة المفيدة.
          </p>

          <button
            onClick={() => setShowCreateModal(true)}
            className="mt-4 px-4 py-2.5 bg-white text-slate-900 hover:bg-slate-100 font-bold text-xs rounded-xl shadow transition-transform active:scale-95 flex items-center gap-2"
          >
            <Plus className="w-4 h-4" />
            <span>{t.createCommunity}</span>
          </button>
        </div>
      </div>

      {/* Filter and Tabs Controls */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-white dark:bg-[#0d0d10] p-3 rounded-2xl border border-slate-200/80 dark:border-zinc-800/80">
        <div className="flex items-center gap-1.5 w-full sm:w-auto">
          <button
            onClick={() => setActiveTab('all')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-colors ${
              activeTab === 'all'
                ? 'bg-blue-600 text-white'
                : 'text-slate-600 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-zinc-900'
            }`}
          >
            جميع المجتمعات
          </button>
          <button
            onClick={() => setActiveTab('joined')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-colors ${
              activeTab === 'joined'
                ? 'bg-blue-600 text-white'
                : 'text-slate-600 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-zinc-900'
            }`}
          >
            مجتمعاتي المسجلة
          </button>
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="absolute top-1/2 -translate-y-1/2 start-3 w-4 h-4 text-slate-400" />
          <input
            type="text"
            dir="auto"
            value={filterQuery}
            onChange={(e) => setFilterQuery(e.target.value)}
            placeholder="بحث في المجتمعات..."
            className="w-full h-9 ps-9 pe-3 text-xs bg-slate-100 dark:bg-zinc-900 rounded-xl text-slate-900 dark:text-white border-none focus:outline-none focus:ring-2 focus:ring-blue-500/40"
          />
        </div>
      </div>

      {/* Communities Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {filtered.map((comm) => (
          <div
            key={comm.id}
            className="bg-white dark:bg-[#0d0d10] border border-slate-200/80 dark:border-zinc-800/80 rounded-2xl overflow-hidden shadow-sm hover:shadow-md transition-shadow flex flex-col justify-between"
          >
            <div>
              {/* Cover Image */}
              <div className="h-32 w-full relative bg-slate-100 dark:bg-slate-800">
                <img
                  src={comm.coverImage}
                  alt={comm.name}
                  className="w-full h-full object-cover"
                />
                <div className="absolute top-3 end-3 bg-black/60 backdrop-blur-md px-2.5 py-1 rounded-lg text-white text-[10px] font-semibold flex items-center gap-1">
                  {comm.isPrivate ? (
                    <>
                      <Lock className="w-3 h-3 text-amber-400" />
                      <span>مجموعة خاصة</span>
                    </>
                  ) : (
                    <>
                      <Globe className="w-3 h-3 text-emerald-400" />
                      <span>مجتمع عام</span>
                    </>
                  )}
                </div>
              </div>

              {/* Body */}
              <div className="p-4 space-y-2">
                <div className="flex items-center justify-between text-[11px] text-blue-600 dark:text-blue-400 font-bold">
                  <span>{comm.category}</span>
                  <span className="text-slate-400 font-normal tabular-nums">
                    {comm.membersCount.toLocaleString()} عضو
                  </span>
                </div>

                <h3 className="font-bold text-sm text-slate-900 dark:text-white leading-snug">
                  {comm.name}
                </h3>

                <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2">
                  {comm.description}
                </p>

                {comm.rules && comm.rules.length > 0 && (
                  <div className="pt-2 border-t border-slate-100 dark:border-slate-800/80 text-[11px] text-slate-500 space-y-1">
                    <span className="font-semibold block text-[10px] uppercase text-slate-400">
                      القواعد الأساسية:
                    </span>
                    <p className="truncate">✓ {comm.rules[0]}</p>
                  </div>
                )}
              </div>
            </div>

            {/* Bottom Button */}
            <div className="p-4 pt-0">
              <button
                onClick={() => handleToggleJoin(comm.id)}
                className={`w-full py-2 px-3 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 ${
                  comm.isJoined
                    ? 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                    : 'bg-blue-600 hover:bg-blue-700 text-white shadow-sm'
                }`}
              >
                {comm.isJoined ? (
                  <>
                    <Check className="w-4 h-4 text-emerald-500" />
                    <span>{t.joined}</span>
                  </>
                ) : (
                  <>
                    <Users className="w-4 h-4" />
                    <span>{t.joinCommunity}</span>
                  </>
                )}
              </button>
            </div>
          </div>
        ))}
      </div>

      {hasMoreCommunities && (
        <div className="flex justify-center pt-2">
          <button
            type="button"
            onClick={loadMoreCommunities}
            disabled={loadingMoreCommunities}
            className="px-6 py-2.5 bg-white dark:bg-[#0d0d10] hover:bg-slate-50 dark:hover:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-2xl text-xs font-bold text-blue-600 dark:text-blue-400 shadow-sm disabled:opacity-50 flex items-center gap-2"
          >
            {loadingMoreCommunities && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>{loadingMoreCommunities ? 'جاري التحميل...' : 'عرض المزيد من المجتمعات'}</span>
          </button>
        </div>
      )}

      {/* Create Community Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#0d0d10] border border-slate-200 dark:border-zinc-800 rounded-3xl p-6 w-full max-w-md shadow-2xl animate-in zoom-in-95 space-y-4">
            <h3 className="font-bold text-base text-slate-900 dark:text-white">
              {t.createCommunity}
            </h3>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                اسم المجتمع
              </label>
              <input
                type="text"
                dir="auto"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="مثال: مطورو الويب الحديث"
                className="w-full bg-slate-50 dark:bg-slate-800 rounded-xl p-2.5 text-xs text-slate-900 dark:text-white border-none focus:ring-2 focus:ring-blue-500/40"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                الوصف والأهداف
              </label>
              <textarea
                dir="auto"
                value={newDesc}
                onChange={(e) => setNewDesc(e.target.value)}
                rows={3}
                placeholder="اشرح لمحة عن النقاشات والقيمة للمنضمين..."
                className="w-full bg-slate-50 dark:bg-slate-800 rounded-xl p-2.5 text-xs text-slate-900 dark:text-white border-none focus:ring-2 focus:ring-blue-500/40"
              />
            </div>

            <div className="flex items-center gap-3">
              <input
                type="checkbox"
                id="privateCheck"
                checked={newIsPrivate}
                onChange={(e) => setNewIsPrivate(e.target.checked)}
                className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
              />
              <label
                htmlFor="privateCheck"
                className="text-xs text-slate-700 dark:text-slate-300 cursor-pointer"
              >
                مجتمع خاص (يتطلب موافقة المشرفين للانضمام)
              </label>
            </div>

            {createError && (
              <p className="text-xs text-rose-500 bg-rose-500/10 border border-rose-500/30 rounded-xl px-3 py-2">
                {createError}
              </p>
            )}

            <div className="flex gap-2 pt-2">
              <button
                type="button"
                disabled={isCreating}
                onClick={() => {
                  setCreateError(null);
                  setShowCreateModal(false);
                }}
                className="flex-1 py-2 text-xs font-bold text-slate-600 dark:text-slate-400 bg-slate-100 dark:bg-slate-800 rounded-xl disabled:opacity-50"
              >
                إلغاء
              </button>
              <button
                type="button"
                disabled={!newName.trim() || isCreating}
                onClick={handleCreateCommunity}
                className="flex-1 py-2 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-xl shadow disabled:opacity-50"
              >
                {isCreating ? 'جاري الإنشاء...' : 'إنشاء المجتمع'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
