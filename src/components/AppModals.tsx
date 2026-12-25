import React, { useState, useEffect } from 'react';
import { useSocial } from '../context/SocialContext';
import { translations } from '../utils/translations';
import {
  X,
  ShieldAlert,
  Smartphone,
  CheckCircle,
  AlertCircle,
  Lock,
  RefreshCw,
  ExternalLink,
  BellRing,
} from 'lucide-react';

interface ModalsProps {
  reportModal: { open: boolean; targetId: string } | null;
  onCloseReport: () => void;
  phoneModalOpen: boolean;
  onClosePhoneModal: () => void;
  authModalOpen: boolean;
  onCloseAuthModal: () => void;
  notifsModalOpen: boolean;
  onCloseNotifsModal: () => void;
}

export const AppModals: React.FC<ModalsProps> = ({
  reportModal,
  onCloseReport,
  phoneModalOpen,
  onClosePhoneModal,
  authModalOpen,
  onCloseAuthModal,
  notifsModalOpen,
  onCloseNotifsModal,
}) => {
  const {
    lang,
    reportContent,
    sendPhoneSmsOtp,
    confirmPhoneSmsOtp,
    loginWithGoogleReal,
    notifications,
    setNotifications,
    notificationPermission,
    requestBackgroundNotifications,
    user,
  } = useSocial();
  const t = translations[lang];

  // Report State
  const [reportReason, setReportReason] = useState(t.spam);
  const [reportSubmittedSuccess, setReportSubmittedSuccess] = useState(false);

  // Real SMS Phone Linking State
  const [phoneNumber, setPhoneNumber] = useState('');
  const [otpStep, setOtpStep] = useState<'phone' | 'otp'>('phone');
  const [otpCode, setOtpCode] = useState('');
  const [phoneError, setPhoneError] = useState('');
  const [phoneSuccess, setPhoneSuccess] = useState(false);
  const [isSendingSms, setIsSendingSms] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [authError, setAuthError] = useState('');
  const [phoneProviderDisabled, setPhoneProviderDisabled] = useState(false);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = setInterval(() => {
      setResendCooldown((p) => (p > 0 ? p - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [resendCooldown]);

  const handleReportSubmit = async () => {
    if (!reportModal) return;
    await reportContent('post', reportModal.targetId, reportReason);
    setReportSubmittedSuccess(true);
    setTimeout(() => {
      setReportSubmittedSuccess(false);
      onCloseReport();
    }, 1400);
  };

  const handleSendOtp = async () => {
    setPhoneError('');
    setPhoneProviderDisabled(false);
    if (!phoneNumber.trim()) {
      setPhoneError('أدخل رقم الهاتف مع رمز الدولة مثل +9665XXXXXXXX');
      return;
    }
    setIsSendingSms(true);
    const mode = user ? 'link' : 'signin';
    const res = await sendPhoneSmsOtp(phoneNumber, 'modal-recaptcha-box', mode);
    setIsSendingSms(false);
    if (res.ok) {
      setOtpStep('otp');
      setResendCooldown(60);
    } else {
      if (res.code === 'auth/operation-not-allowed') {
        setPhoneProviderDisabled(true);
      }
      if (res.error) {
        setPhoneError(res.error);
      }
    }
  };

  const handleConfirmOtp = async () => {
    setPhoneError('');
    setIsSendingSms(true);
    const res = await confirmPhoneSmsOtp(otpCode);
    setIsSendingSms(false);
    if (res.ok) {
      setPhoneSuccess(true);
      setTimeout(() => {
        setPhoneSuccess(false);
        setOtpStep('phone');
        setOtpCode('');
        onClosePhoneModal();
      }, 1500);
    } else if (res.error) {
      setPhoneError(res.error);
    }
  };

  const handleGoogleLogin = async () => {
    setAuthError('');
    try {
      await loginWithGoogleReal();
      onCloseAuthModal();
    } catch (err: any) {
      setAuthError(
        err?.message || 'تعذر إتمام تسجيل الدخول عبر Google. تأكد من السماح بالنوافذ المنبثقة ثم حاول مجدداً.'
      );
    }
  };

  const handleMarkAllRead = () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
  };

  return (
    <>
      {/* 1. Report Content Modal */}
      {reportModal && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#0d0d10] border border-slate-200 dark:border-zinc-800 rounded-3xl p-6 w-full max-w-md shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-zinc-800">
              <div className="flex items-center gap-2 text-rose-600">
                <ShieldAlert className="w-5 h-5" />
                <h3 className="font-bold text-slate-900 dark:text-white">{t.report}</h3>
              </div>
              <button onClick={onCloseReport} className="text-slate-400 hover:text-slate-600 dark:hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>

            {reportSubmittedSuccess ? (
              <div className="py-6 text-center space-y-2">
                <CheckCircle className="w-12 h-12 text-emerald-500 mx-auto" />
                <p className="font-bold text-sm text-slate-900 dark:text-white">
                  {t.reportSubmitted}
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  {t.reportReason}:
                </p>
                <div className="space-y-2">
                  {[t.spam, t.harassment, t.copyright, t.violence].map((reason, idx) => (
                    <label
                      key={idx}
                      className={`flex items-center gap-3 p-3 rounded-xl border text-xs cursor-pointer transition-colors ${
                        reportReason === reason
                          ? 'border-blue-600 bg-blue-50/50 dark:bg-blue-950/40 text-blue-900 dark:text-blue-200 font-bold'
                          : 'border-slate-200 dark:border-zinc-800 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      <input
                        type="radio"
                        name="reportReason"
                        checked={reportReason === reason}
                        onChange={() => setReportReason(reason)}
                        className="text-blue-600"
                      />
                      <span>{reason}</span>
                    </label>
                  ))}
                </div>

                <button
                  onClick={handleReportSubmit}
                  className="w-full min-h-[44px] py-2.5 bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs rounded-xl shadow transition-colors"
                >
                  {t.submitReport}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 2. Real SMS Phone Verification Modal */}
      {phoneModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#0d0d10] border border-slate-200 dark:border-zinc-800 rounded-3xl p-6 w-full max-w-md shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-zinc-800">
              <div className="flex items-center gap-2 text-blue-600 dark:text-blue-400">
                <Smartphone className="w-5 h-5" />
                <h3 className="font-bold text-slate-900 dark:text-white">
                  {t.verifyPhoneTitle}
                </h3>
              </div>
              <button onClick={onClosePhoneModal} className="text-slate-400 hover:text-slate-600 dark:hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>

            {phoneSuccess ? (
              <div className="py-6 text-center space-y-2">
                <CheckCircle className="w-12 h-12 text-emerald-500 mx-auto" />
                <p className="font-bold text-sm text-slate-900 dark:text-white">
                  تم تأكيد رقم هاتفك وتوثيق الحساب برسالة SMS بنجاح!
                </p>
              </div>
            ) : otpStep === 'phone' ? (
              <div className="space-y-4">
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  أدخل رقم هاتفك بالصيغة الدولية لاستلام رسالة SMS حقيقية تحتوي على رمز تحقق من 6 أرقام.
                </p>
                <input
                  type="tel"
                  value={phoneNumber}
                  onChange={(e) => setPhoneNumber(e.target.value)}
                  placeholder="+966501234567"
                  className="w-full h-11 p-3 bg-slate-50 dark:bg-zinc-900 rounded-xl text-xs text-slate-900 dark:text-white border border-slate-200 dark:border-zinc-800 focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  dir="ltr"
                />
                {phoneError && (
                  <div className="p-3 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 rounded-xl space-y-2 text-xs text-rose-600 dark:text-rose-400">
                    <div className="flex items-start gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{phoneError}</span>
                    </div>
                    {phoneProviderDisabled && (
                      <div className="pt-2 border-t border-rose-200/70 dark:border-rose-900/70 text-[11px] text-slate-700 dark:text-zinc-300 space-y-1.5">
                        <p className="font-bold">لتفعيل توثيق الهاتف (SMS) في Firebase:</p>
                        <p>1. افتح لوحة Firebase Authentication &gt; Sign-in method</p>
                        <p>2. اختر Add new provider ثم فعّل خيار Phone واحفظ التغييرات</p>
                        <a
                          href="https://console.firebase.google.com/project/exemplary-utility-kv4kj/authentication/providers"
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 text-blue-600 dark:text-blue-400 font-bold hover:underline"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          <span>فتح إعدادات Sign-in method في Firebase</span>
                        </a>
                      </div>
                    )}
                  </div>
                )}
                <button
                  onClick={handleSendOtp}
                  disabled={isSendingSms}
                  className="w-full min-h-[44px] py-2.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-bold text-xs rounded-xl shadow transition-colors"
                >
                  {isSendingSms ? 'جاري إرسال SMS...' : t.sendOtp}
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-600 dark:text-slate-400">{t.enterOtp}</span>
                  <button
                    type="button"
                    onClick={() => {
                      setOtpStep('phone');
                      setPhoneError('');
                    }}
                    className="text-blue-600 dark:text-blue-400 font-semibold hover:underline"
                  >
                    تغيير الرقم
                  </button>
                </div>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ''))}
                  placeholder={t.otpPlaceholder}
                  className="w-full h-12 p-3 text-center tracking-[0.45em] font-bold text-lg bg-slate-50 dark:bg-zinc-900 rounded-xl text-slate-900 dark:text-white border border-slate-200 dark:border-zinc-800 focus:ring-2 focus:ring-blue-500 focus:outline-none tabular-nums"
                  dir="ltr"
                />
                {phoneError && (
                  <div className="p-2.5 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 rounded-xl flex items-start gap-2 text-xs text-rose-600 dark:text-rose-400">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{phoneError}</span>
                  </div>
                )}
                <button
                  onClick={handleConfirmOtp}
                  disabled={isSendingSms || otpCode.length !== 6}
                  className="w-full min-h-[44px] py-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold text-xs rounded-xl shadow transition-colors"
                >
                  {isSendingSms ? 'جاري التحقق...' : t.confirmOtp}
                </button>
                <button
                  type="button"
                  disabled={resendCooldown > 0 || isSendingSms}
                  onClick={handleSendOtp}
                  className="w-full py-1.5 text-xs text-slate-500 hover:text-slate-800 dark:hover:text-white disabled:opacity-50 flex items-center justify-center gap-1.5"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>
                    {resendCooldown > 0
                      ? `إعادة الإرسال بعد ${resendCooldown} ثانية`
                      : 'إعادة إرسال رسالة SMS'}
                  </span>
                </button>
              </div>
            )}

            <div id="modal-recaptcha-box" />
          </div>
        </div>
      )}

      {/* 3. Google Sign-In Modal */}
      {authModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#0d0d10] border border-slate-200 dark:border-zinc-800 rounded-3xl p-6 w-full max-w-sm shadow-2xl space-y-5">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-zinc-800">
              <h3 className="font-bold text-slate-900 dark:text-white">{t.googleAuth}</h3>
              <button onClick={onCloseAuthModal} className="text-slate-400 hover:text-slate-600 dark:hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="text-center space-y-3">
              <div className="w-14 h-14 mx-auto rounded-2xl bg-blue-50 dark:bg-blue-950 flex items-center justify-center text-blue-600">
                <Lock className="w-7 h-7" />
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                تسجيل دخول حقيقي وآمن عبر نافذة Google الرسمية لمزامنة بياناتك وإعداداتك.
              </p>
            </div>

            {authError && (
              <div className="p-2.5 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 rounded-xl flex items-start gap-2 text-xs text-rose-600 dark:text-rose-400">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{authError}</span>
              </div>
            )}

            <button
              onClick={handleGoogleLogin}
              className="w-full min-h-[44px] py-3 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-xl shadow-lg shadow-blue-600/20 transition-all flex items-center justify-center gap-2"
            >
              <span>متابعة بحساب Google</span>
            </button>
          </div>
        </div>
      )}

      {/* 4. Instant Notifications Modal */}
      {notifsModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#0d0d10] border border-slate-200 dark:border-zinc-800 rounded-3xl p-6 w-full max-w-md shadow-2xl space-y-4 max-h-[80vh] flex flex-col">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-zinc-800">
              <h3 className="font-bold text-slate-900 dark:text-white">{t.notifications}</h3>
              <div className="flex items-center gap-2">
                {notifications.length > 0 && (
                  <button
                    onClick={handleMarkAllRead}
                    className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline"
                  >
                    {t.markAllRead}
                  </button>
                )}
                <button onClick={onCloseNotifsModal} className="text-slate-400 hover:text-slate-600 dark:hover:text-white">
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {notificationPermission === 'default' && (
              <div className="p-3 bg-blue-50 dark:bg-blue-950/40 border border-blue-200/80 dark:border-blue-800/60 rounded-2xl flex items-center justify-between gap-3">
                <p className="text-[11px] text-slate-700 dark:text-blue-200 leading-relaxed">
                  فعّل إشعارات النظام لتصلك الرسائل والمكالمات حتى أثناء عمل التطبيق في الخلفية.
                </p>
                <button
                  type="button"
                  onClick={requestBackgroundNotifications}
                  className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-[11px] font-bold shrink-0 flex items-center gap-1"
                >
                  <BellRing className="w-3.5 h-3.5" />
                  <span>تفعيل</span>
                </button>
              </div>
            )}

            <div className="flex-1 overflow-y-auto space-y-3 divide-y divide-slate-100 dark:divide-zinc-800/60">
              {notifications.length > 0 ? (
                notifications.map((item) => (
                  <div key={item.id} className="pt-3 first:pt-0 flex items-start gap-3">
                    <div
                      className={`w-2.5 h-2.5 rounded-full mt-1.5 shrink-0 ${
                        item.read ? 'bg-transparent' : 'bg-blue-600 ring-2 ring-blue-300'
                      }`}
                    />
                    <div className="flex-1">
                      <p className="text-xs font-bold text-slate-900 dark:text-white leading-tight">
                        {item.title}
                      </p>
                      <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5">
                        {item.content}
                      </p>
                      <span className="text-[10px] text-slate-400 mt-1 block">
                        {item.timestamp}
                      </span>
                    </div>
                  </div>
                ))
              ) : (
                <div className="py-10 text-center text-xs text-slate-400">
                  {t.emptyNotifications}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
};
