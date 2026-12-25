import React, { useState } from 'react';
import { useSocial } from '../context/SocialContext';
import { useRealtime } from '../context/RealtimeContext';
import { translations } from '../utils/translations';
import {
  Settings,
  User,
  Lock,
  Bell,
  Palette,
  Download,
  Server,
  LogOut,
  Smartphone,
  CheckCircle,
  Globe,
  Moon,
  Sun,
  Shield,
  RefreshCw,
  Check,
  Radio,
  BellRing,
} from 'lucide-react';

interface SettingsViewProps {
  onOpenProfile: () => void;
  onOpenPhoneVerify: () => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  onOpenProfile,
  onOpenPhoneVerify,
}) => {
  const {
    lang,
    setLang,
    theme,
    setTheme,
    user,
    settings,
    updateUserSettings,
    exportRealUserDataBackup,
    notificationPermission,
    requestBackgroundNotifications,
    sendTestBackgroundNotification,
    logout,
  } = useSocial();
  const { isConnected, onlineUsers, liveRooms } = useRealtime();
  const t = translations[lang];

  const [exportStatus, setExportStatus] = useState<'idle' | 'done'>('idle');
  const [bgTestState, setBgTestState] = useState<'idle' | 'sent' | 'denied'>('idle');
  const [serverHealth, setServerHealth] = useState<{
    status: string;
    uptimeSeconds: number;
    connectedClients: number;
    activeLiveStreams: number;
  } | null>(null);
  const [checkingHealth, setCheckingHealth] = useState(false);

  const handleTestBgNotification = async () => {
    const ok = await sendTestBackgroundNotification();
    setBgTestState(ok ? 'sent' : 'denied');
    setTimeout(() => setBgTestState('idle'), 3000);
  };

  const handleExportBackup = async () => {
    const ok = await exportRealUserDataBackup();
    if (ok) {
      setExportStatus('done');
      setTimeout(() => setExportStatus('idle'), 3000);
    }
  };

  const handleCheckServerHealth = async () => {
    setCheckingHealth(true);
    try {
      const res = await fetch('/api/health');
      if (res.ok) {
        const data = await res.json();
        setServerHealth(data);
      }
    } catch {
      setServerHealth(null);
    } finally {
      setCheckingHealth(false);
    }
  };

  const ToggleRow = ({
    label,
    desc,
    checked,
    onChange,
  }: {
    label: string;
    desc: string;
    checked: boolean;
    onChange: (val: boolean) => void;
  }) => (
    <div className="flex items-center justify-between gap-4 py-3 border-b last:border-b-0 border-slate-100 dark:border-zinc-800/80">
      <div className="min-w-0">
        <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">{label}</p>
        <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5">{desc}</p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`w-11 h-6 rounded-full transition-colors p-0.5 shrink-0 ${
          checked ? 'bg-blue-600' : 'bg-slate-300 dark:bg-zinc-700'
        }`}
      >
        <span
          className={`block w-5 h-5 rounded-full bg-white shadow transition-transform ${
            checked ? 'ltr:translate-x-5 rtl:-translate-x-5' : 'translate-x-0'
          }`}
        />
      </button>
    </div>
  );

  return (
    <div className="w-full max-w-4xl mx-auto space-y-6 pb-8">
      {/* Header */}
      <div className="bg-gradient-to-r from-zinc-950 via-[#0d0d10] to-black rounded-3xl p-6 text-white border border-zinc-800/80 flex items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-blue-400 text-xs font-bold mb-1">
            <Settings className="w-4 h-4" />
            <span>إعدادات التطبيق الكاملة</span>
          </div>
          <h2 className="text-xl font-bold">{t.settings}</h2>
          <p className="text-xs text-zinc-400 mt-1">
            تحكم حقيقي في الحساب، الخصوصية، المكالمات، الإشعارات، المظهر، والنسخ الاحتياطي.
          </p>
        </div>
      </div>

      {/* 1. Account & SMS Verification */}
      <section className="bg-white dark:bg-[#0d0d10] border border-slate-200/80 dark:border-zinc-800/80 rounded-3xl p-5 space-y-4">
        <div className="flex items-center gap-2 text-blue-500 text-xs font-bold">
          <User className="w-4 h-4" />
          <span>الحساب والهوية</span>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 p-3.5 bg-slate-50 dark:bg-zinc-950 rounded-2xl border border-slate-200/60 dark:border-zinc-800">
          <div className="flex items-center gap-3">
            <img
              src={user?.avatar}
              alt={user?.name}
              className="w-12 h-12 rounded-full object-cover ring-2 ring-blue-500"
            />
            <div>
              <p className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                <span>{user?.name}</span>
                {user?.isVerified && <CheckCircle className="w-4 h-4 text-blue-500" />}
              </p>
              <p className="text-xs text-slate-500 dark:text-zinc-400" dir="ltr">
                {user?.email || user?.phoneNumber || user?.handle}
              </p>
            </div>
          </div>

          <button
            onClick={onOpenProfile}
            className="min-h-[40px] px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold"
          >
            تعديل صفحتي الشخصية
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div>
            <p className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
              <Smartphone className="w-4 h-4 text-emerald-500" />
              <span>توثيق رقم الهاتف عبر رسائل SMS</span>
            </p>
            <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5">
              {user?.phoneVerified
                ? `موثق برقم ${user.phoneNumber || 'هاتفك الحقيقي'}`
                : 'اربط رقم هاتفك برسالة تحقق SMS حقيقية لحماية الحساب.'}
            </p>
          </div>

          <button
            onClick={onOpenPhoneVerify}
            className={`min-h-[40px] px-4 py-2 rounded-xl text-xs font-bold ${
              user?.phoneVerified
                ? 'bg-emerald-500/15 text-emerald-500 border border-emerald-500/30'
                : 'bg-amber-500 hover:bg-amber-600 text-black'
            }`}
          >
            {user?.phoneVerified ? 'تغيير أو تحديث الرقم' : 'توثيق الرقم عبر SMS'}
          </button>
        </div>
      </section>

      {/* 2. Privacy & Calls/Messages Permissions */}
      <section className="bg-white dark:bg-[#0d0d10] border border-slate-200/80 dark:border-zinc-800/80 rounded-3xl p-5 space-y-4">
        <div className="flex items-center gap-2 text-emerald-500 text-xs font-bold">
          <Lock className="w-4 h-4" />
          <span>الخصوصية والمراسلة والمكالمات</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-zinc-300 mb-1.5">
              من يمكنه مراسلتك
            </label>
            <select
              value={settings.whoCanMessage}
              onChange={(e) =>
                updateUserSettings({ whoCanMessage: e.target.value as 'everyone' | 'friends' })
              }
              className="w-full h-11 px-3 bg-slate-100 dark:bg-zinc-900 rounded-xl text-xs text-slate-900 dark:text-white border border-slate-200 dark:border-zinc-800"
            >
              <option value="everyone">الجميع</option>
              <option value="friends">الأصدقاء المضافون فقط</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-zinc-300 mb-1.5">
              من يمكنه الاتصال بك (صوت / فيديو)
            </label>
            <select
              value={settings.whoCanCall}
              onChange={(e) =>
                updateUserSettings({ whoCanCall: e.target.value as 'everyone' | 'friends' })
              }
              className="w-full h-11 px-3 bg-slate-100 dark:bg-zinc-900 rounded-xl text-xs text-slate-900 dark:text-white border border-slate-200 dark:border-zinc-800"
            >
              <option value="everyone">الجميع</option>
              <option value="friends">الأصدقاء المضافون فقط</option>
            </select>
          </div>
        </div>

        <div>
          <ToggleRow
            label="إظهار حالة الاتصال (متصل الآن)"
            desc="السماح للأعضاء برؤيتك ضمن قائمة المتصلين الآن."
            checked={settings.showOnlineStatus}
            onChange={(val) => updateUserSettings({ showOnlineStatus: val })}
          />
          <ToggleRow
            label="مؤشرات قراءة الرسائل"
            desc="عرض علامة القراءة في المحادثات."
            checked={settings.showReadReceipts}
            onChange={(val) => updateUserSettings({ showReadReceipts: val })}
          />
          <ToggleRow
            label="حساب خاص"
            desc="إعطاء الأولوية للأصدقاء فقط في التفاعل المباشر."
            checked={settings.privateAccount}
            onChange={(val) => updateUserSettings({ privateAccount: val })}
          />
        </div>
      </section>

      {/* 3. Notifications & Media */}
      <section className="bg-white dark:bg-[#0d0d10] border border-slate-200/80 dark:border-zinc-800/80 rounded-3xl p-5 space-y-2">
        <div className="flex items-center gap-2 text-amber-500 text-xs font-bold mb-2">
          <Bell className="w-4 h-4" />
          <span>الإشعارات والوسائط</span>
        </div>

        <ToggleRow
          label="إشعارات الإعجابات والتعليقات"
          desc="تنبيه فوري عند التفاعل مع منشوراتك أو مقاطع الريلز."
          checked={settings.notifyLikes && settings.notifyComments}
          onChange={(val) => updateUserSettings({ notifyLikes: val, notifyComments: val })}
        />
        <ToggleRow
          label="إشعارات طلبات الصداقة"
          desc="تنبيه عند استلام طلب صداقة جديد."
          checked={settings.notifyFriends}
          onChange={(val) => updateUserSettings({ notifyFriends: val })}
        />
        <ToggleRow
          label="إشعارات البث المباشر"
          desc="تنبيه عندما يبدأ أحد أصدقائك بثاً مباشراً."
          checked={settings.notifyLive}
          onChange={(val) => updateUserSettings({ notifyLive: val })}
        />
        <ToggleRow
          label="التشغيل التلقائي للريلز"
          desc="تشغيل الفيديوهات تلقائياً فور فتح تبويب الريلز."
          checked={settings.autoplayReels}
          onChange={(val) => updateUserSettings({ autoplayReels: val })}
        />
        <ToggleRow
          label="وضع توفير البيانات"
          desc="تقليل استهلاك البيانات عند تصفح الوسائط."
          checked={settings.dataSaver}
          onChange={(val) => updateUserSettings({ dataSaver: val })}
        />
      </section>

      {/* 3b. Background Runtime & System Alerts */}
      <section className="bg-white dark:bg-[#0d0d10] border border-slate-200/80 dark:border-zinc-800/80 rounded-3xl p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-blue-500 text-xs font-bold">
            <Radio className="w-4 h-4" />
            <span>التشغيل في الخلفية وإشعارات النظام</span>
          </div>
          <span
            className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${
              notificationPermission === 'granted'
                ? 'bg-emerald-500/15 text-emerald-500'
                : notificationPermission === 'denied'
                ? 'bg-rose-500/15 text-rose-500'
                : 'bg-amber-500/15 text-amber-500'
            }`}
          >
            {notificationPermission === 'granted'
              ? 'إشعارات النظام مفعّلة'
              : notificationPermission === 'denied'
              ? 'الإشعارات محظورة من المتصفح'
              : notificationPermission === 'unsupported'
              ? 'غير مدعوم في هذا المتصفح'
              : 'بانتظار إذن الإشعارات'}
          </span>
        </div>

        <div>
          <ToggleRow
            label="تشغيل التطبيق في الخلفية"
            desc="إبقاء الاتصال الفوري والمكالمات والمزامنة وتحكم الوسائط نشطة عند تصغير التطبيق أو تبديل التبويب."
            checked={settings.runInBackground}
            onChange={(val) => updateUserSettings({ runInBackground: val })}
          />
          <ToggleRow
            label="إشعارات الخلفية الفورية"
            desc="إظهار تنبيهات النظام عند وصول مكالمة واردة أو رسالة جديدة أو طلب صداقة أو بث مباشر أثناء الخلفية."
            checked={settings.backgroundAlerts}
            onChange={(val) => updateUserSettings({ backgroundAlerts: val })}
          />
        </div>

        <div className="flex flex-wrap items-center gap-2.5 pt-1">
          {notificationPermission !== 'granted' && notificationPermission !== 'unsupported' && (
            <button
              type="button"
              onClick={requestBackgroundNotifications}
              className="min-h-[40px] px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5"
            >
              <BellRing className="w-4 h-4" />
              <span>تفعيل إشعارات النظام في الخلفية</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleTestBgNotification}
            className="min-h-[40px] px-4 py-2 bg-slate-100 dark:bg-zinc-900 hover:bg-slate-200 dark:hover:bg-zinc-800 text-slate-800 dark:text-white rounded-xl text-xs font-bold flex items-center gap-1.5"
          >
            <Bell className="w-4 h-4 text-blue-500" />
            <span>
              {bgTestState === 'sent'
                ? 'تم إرسال إشعار تجريبي!'
                : bgTestState === 'denied'
                ? 'يرجى منح إذن الإشعارات أولاً'
                : 'اختبار إشعار الخلفية'}
            </span>
          </button>
        </div>

        {notificationPermission === 'denied' && (
          <p className="text-[11px] text-rose-500 leading-relaxed">
            تم حظر الإشعارات في المتصفح. افتح إعدادات الموقع من شريط العنوان وامنح إذن الإشعارات لاستقبال التنبيهات في الخلفية.
          </p>
        )}
      </section>

      {/* 4. Appearance & Language */}
      <section className="bg-white dark:bg-[#0d0d10] border border-slate-200/80 dark:border-zinc-800/80 rounded-3xl p-5 space-y-4">
        <div className="flex items-center gap-2 text-violet-500 text-xs font-bold">
          <Palette className="w-4 h-4" />
          <span>المظهر واللغة</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
            className="min-h-[48px] p-3 bg-slate-100 dark:bg-zinc-900 rounded-2xl flex items-center justify-between text-xs font-bold text-slate-900 dark:text-white"
          >
            <span className="flex items-center gap-2">
              {theme === 'dark' ? <Moon className="w-4 h-4 text-blue-400" /> : <Sun className="w-4 h-4 text-amber-500" />}
              <span>المظهر الحالي</span>
            </span>
            <span className="text-blue-500">{theme === 'dark' ? t.darkMode : t.lightMode}</span>
          </button>

          <button
            onClick={() => setLang(lang === 'ar' ? 'en' : 'ar')}
            className="min-h-[48px] p-3 bg-slate-100 dark:bg-zinc-900 rounded-2xl flex items-center justify-between text-xs font-bold text-slate-900 dark:text-white"
          >
            <span className="flex items-center gap-2">
              <Globe className="w-4 h-4 text-emerald-500" />
              <span>{t.language}</span>
            </span>
            <span className="text-blue-500">{lang === 'ar' ? 'العربية' : 'English'}</span>
          </button>
        </div>
      </section>

      {/* 5. Real Data Backup & Server Health */}
      <section className="bg-white dark:bg-[#0d0d10] border border-slate-200/80 dark:border-zinc-800/80 rounded-3xl p-5 space-y-4">
        <div className="flex items-center gap-2 text-sky-500 text-xs font-bold">
          <Server className="w-4 h-4" />
          <span>النسخ الاحتياطي وحالة الخادم</span>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 bg-slate-50 dark:bg-zinc-950 rounded-2xl border border-slate-200/60 dark:border-zinc-800">
          <div>
            <p className="text-xs font-bold text-slate-900 dark:text-white">{t.cloudBackup}</p>
            <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5">
              {settings.lastBackupDate
                ? `${t.lastBackup} ${settings.lastBackupDate}`
                : 'تصدير بياناتك ومنشوراتك ورسائلك كملف JSON حقيقي.'}
            </p>
          </div>
          <button
            onClick={handleExportBackup}
            className="min-h-[42px] px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5"
          >
            {exportStatus === 'done' ? <Check className="w-4 h-4" /> : <Download className="w-4 h-4" />}
            <span>{exportStatus === 'done' ? 'تم تنزيل النسخة' : t.backupNow}</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 bg-slate-50 dark:bg-zinc-950 rounded-2xl border border-slate-200/60 dark:border-zinc-800">
          <div className="space-y-1">
            <p className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Shield className="w-4 h-4 text-emerald-500" />
              <span>خادم الوقت الفعلي (WebSocket & WebRTC)</span>
            </p>
            <p className="text-[11px] text-slate-500 dark:text-zinc-400">
              الحالة: {isConnected ? 'متصل الآن' : 'جاري إعادة الاتصال...'} · متصلون الآن:{' '}
              {onlineUsers.length} · بثوث نشطة: {liveRooms.length}
            </p>
            {serverHealth && (
              <p className="text-[11px] text-emerald-500 font-mono" dir="ltr">
                uptime: {serverHealth.uptimeSeconds}s | sockets: {serverHealth.connectedClients} | live:{' '}
                {serverHealth.activeLiveStreams}
              </p>
            )}
          </div>
          <button
            onClick={handleCheckServerHealth}
            disabled={checkingHealth}
            className="min-h-[40px] px-3.5 py-2 bg-slate-200 dark:bg-zinc-900 hover:bg-zinc-800 text-slate-800 dark:text-white rounded-xl text-xs font-bold flex items-center gap-1.5"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${checkingHealth ? 'animate-spin' : ''}`} />
            <span>فحص الخادم</span>
          </button>
        </div>
      </section>

      {/* Logout */}
      <button
        onClick={logout}
        className="w-full min-h-[48px] py-3 bg-rose-600/15 hover:bg-rose-600/25 border border-rose-500/30 text-rose-500 rounded-2xl text-xs font-bold flex items-center justify-center gap-2"
      >
        <LogOut className="w-4 h-4" />
        <span>{t.logout}</span>
      </button>
    </div>
  );
};
