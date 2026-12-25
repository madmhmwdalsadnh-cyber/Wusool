import React, { useState, useEffect } from 'react';
import { useSocial } from '../context/SocialContext';
import {
  Smartphone,
  ShieldCheck,
  AlertCircle,
  ArrowRight,
  KeyRound,
  RefreshCw,
  ExternalLink,
} from 'lucide-react';
import { PWAInstallButton } from './PWAInstallButton';
import { isInAppBrowser, getShareableAppOrigin } from '../utils/shareUrl';

const LIVE_WEB_APP_URL = getShareableAppOrigin();

export const MandatoryAuthScreen: React.FC = () => {
  const { loginWithGoogleReal, sendPhoneSmsOtp, confirmPhoneSmsOtp } = useSocial();

  const [phone, setPhone] = useState('');
  const [otpStep, setOtpStep] = useState<'phone' | 'otp'>('phone');
  const [otpCode, setOtpCode] = useState('');
  const [resendCooldown, setResendCooldown] = useState(0);
  const [errorMsg, setErrorMsg] = useState('');
  const [phoneProviderDisabled, setPhoneProviderDisabled] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const isLocalFileOrigin =
    typeof window !== 'undefined' &&
    window.location.protocol !== 'http:' &&
    window.location.protocol !== 'https:';
  const isRestrictedWebView = !isLocalFileOrigin && isInAppBrowser();

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = setInterval(() => {
      setResendCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [resendCooldown]);

  const handleGoogleAuth = async () => {
    setErrorMsg('');
    setPhoneProviderDisabled(false);
    if (isLocalFileOrigin) {
      setErrorMsg(
        'متصفح كروم ونظام Google يمنعان تسجيل الدخول عبر Google من داخل ملف محلي (file:// أو content://). افتح التطبيق عبر رابط الويب (https://) ثم اضغط "إضافة إلى الشاشة الرئيسية".'
      );
      return;
    }

    setIsSubmitting(true);
    try {
      await loginWithGoogleReal();
    } catch (err: any) {
      setErrorMsg(
        err?.message ||
          'تعذر إتمام تسجيل الدخول عبر Google. تأكد من السماح بالنوافذ المنبثقة ثم حاول مجدداً.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSendSms = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setErrorMsg('');
    setPhoneProviderDisabled(false);
    if (!phone.trim()) {
      setErrorMsg('يرجى إدخال رقم الهاتف مع رمز الدولة (مثال: +966501234567)');
      return;
    }

    setIsSubmitting(true);
    const res = await sendPhoneSmsOtp(phone, 'auth-recaptcha-box', 'signin');
    setIsSubmitting(false);

    if (res.ok) {
      setOtpStep('otp');
      setResendCooldown(60);
    } else {
      if (res.code === 'auth/operation-not-allowed') {
        setPhoneProviderDisabled(true);
      }
      if (res.error) {
        setErrorMsg(res.error);
      }
    }
  };

  const handleConfirmSms = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setIsSubmitting(true);
    const res = await confirmPhoneSmsOtp(otpCode);
    setIsSubmitting(false);

    if (!res.ok && res.error) {
      setErrorMsg(res.error);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black flex items-center justify-center p-4 overflow-y-auto">
      <div className="absolute top-1/4 start-1/4 w-96 h-96 bg-blue-600/10 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute bottom-1/4 end-1/4 w-96 h-96 bg-sky-500/10 rounded-full blur-3xl pointer-events-none" />

      <div className="relative w-full max-w-md bg-white dark:bg-[#0d0d10] border border-slate-200 dark:border-zinc-800 rounded-3xl p-6 sm:p-8 shadow-2xl space-y-6">
        <div className="text-center space-y-2">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-gradient-to-tr from-blue-600 to-sky-500 flex items-center justify-center text-white font-extrabold text-2xl shadow-lg shadow-blue-600/30">
            W
          </div>
          <h1 className="text-2xl font-black text-slate-900 dark:text-white tracking-tight">
            وصول | Wusool
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-xs mx-auto leading-relaxed">
            سجّل الدخول بحساب حقيقي عبر Google أو رسالة SMS لتأكيد هويتك والوصول للمحادثات والبث المباشر.
          </p>
        </div>

        {isLocalFileOrigin && (
          <div className="p-3.5 bg-amber-500/10 border border-amber-500/30 rounded-2xl text-xs space-y-2 text-amber-200">
            <div className="flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              <p className="leading-relaxed">
                أنت تفتح ملفاً محلياً من جهازك. لحماية الحسابات، لا تسمح Google بتسجيل الدخول عبر Google أو SMS إلا من خلال رابط الويب المباشر (<span dir="ltr">https://</span>).
              </p>
            </div>
            <a
              href={LIVE_WEB_APP_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full min-h-[42px] py-2 px-3 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl text-xs flex items-center justify-center gap-2 transition-colors"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>فتح نسخة الويب المباشرة لتسجيل الدخول</span>
            </a>
          </div>
        )}

        {isRestrictedWebView && (
          <div className="p-3.5 bg-amber-500/10 border border-amber-500/30 rounded-2xl text-xs space-y-2 text-amber-200">
            <div className="flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              <p className="leading-relaxed">
                متصفح التطبيقات (مثل Instagram أو WhatsApp) يمنع ملفات الحماية وتسجيل الدخول عبر Google. اضغط على قائمة <strong>«⋯»</strong> في الأعلى واختر <strong>«فتح في Chrome»</strong> أو انسخ الرابط وافتحه في متصفح خارجي.
              </p>
            </div>
          </div>
        )}

        {/* Google Sign-In */}
        <button
          type="button"
          onClick={handleGoogleAuth}
          disabled={isSubmitting}
          className="w-full min-h-[46px] py-3 px-4 bg-white dark:bg-zinc-900 hover:bg-slate-50 dark:hover:bg-zinc-800 border border-slate-300 dark:border-zinc-700 text-slate-800 dark:text-white font-bold text-xs rounded-2xl shadow-sm transition-all active:scale-[0.98] flex items-center justify-center gap-3 disabled:opacity-50"
        >
          <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24">
            <path
              fill="#4285F4"
              d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
            />
            <path
              fill="#34A853"
              d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
            />
            <path
              fill="#FBBC05"
              d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
            />
            <path
              fill="#EA4335"
              d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
            />
          </svg>
          <span>المتابعة عبر حساب Google</span>
        </button>

        {/* Divider */}
        <div className="relative flex items-center justify-center">
          <div className="border-t border-slate-200 dark:border-zinc-800 w-full" />
          <span className="bg-white dark:bg-[#0d0d10] px-3 text-[11px] font-semibold text-slate-400 shrink-0">
            أو الدخول برقم الهاتف (SMS)
          </span>
        </div>

        {/* Error banner */}
        {errorMsg && (
          <div className="p-3 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-rose-600 dark:text-rose-400 text-xs rounded-xl space-y-2 leading-relaxed">
            <div className="flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
            {phoneProviderDisabled && (
              <div className="pt-2 border-t border-rose-200/70 dark:border-rose-900/70 text-[11px] text-slate-700 dark:text-zinc-300 space-y-1">
                <p>يمكنك تسجيل الدخول فوراً عبر زر Google أعلاه، أو تفعيل خيار Phone من لوحة Firebase:</p>
                <a
                  href="https://console.firebase.google.com/project/exemplary-utility-kv4kj/authentication/providers"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-blue-600 dark:text-blue-400 font-bold hover:underline"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>تفعيل Phone Authentication في Firebase</span>
                </a>
              </div>
            )}
          </div>
        )}

        {/* Real Firebase Phone SMS Auth Form */}
        {otpStep === 'phone' ? (
          <form onSubmit={handleSendSms} className="space-y-3.5">
            <div>
              <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1.5">
                رقم الهاتف الدولي (مع مفتاح الدولة)
              </label>
              <div className="relative">
                <Smartphone className="w-4 h-4 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2" />
                <input
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+966501234567"
                  className="w-full h-11 ps-9 pe-3 text-xs bg-slate-50 dark:bg-zinc-900 rounded-xl text-slate-900 dark:text-white border border-slate-200 dark:border-zinc-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  dir="ltr"
                />
              </div>
              <p className="text-[11px] text-slate-400 mt-1">
                سيتم إرسال رمز تحقق حقيقي مكون من 6 أرقام عبر رسالة نصية SMS إلى هاتفك.
              </p>
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full min-h-[46px] py-3 bg-gradient-to-r from-blue-600 to-sky-600 hover:from-blue-700 hover:to-sky-700 text-white font-bold text-xs rounded-2xl shadow-lg shadow-blue-600/25 active:scale-[0.98] transition-all flex items-center justify-center gap-2 disabled:opacity-50"
            >
              <span>{isSubmitting ? 'جاري إرسال رسالة SMS...' : 'إرسال رمز التحقق عبر SMS'}</span>
              <ArrowRight className="w-4 h-4 rtl:rotate-180" />
            </button>
          </form>
        ) : (
          <form onSubmit={handleConfirmSms} className="space-y-3.5">
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400">
                  رمز التحقق المرسل إلى <span dir="ltr">{phone}</span>
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setOtpStep('phone');
                    setOtpCode('');
                    setErrorMsg('');
                  }}
                  className="text-[11px] font-semibold text-blue-600 dark:text-blue-400 hover:underline"
                >
                  تغيير الرقم
                </button>
              </div>
              <div className="relative">
                <KeyRound className="w-4 h-4 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  required
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ''))}
                  placeholder="000000"
                  className="w-full h-12 ps-9 pe-3 text-center tracking-[0.45em] font-bold text-base bg-slate-50 dark:bg-zinc-900 rounded-xl text-slate-900 dark:text-white border border-slate-200 dark:border-zinc-800 focus:outline-none focus:ring-2 focus:ring-blue-500 tabular-nums"
                  dir="ltr"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={isSubmitting || otpCode.length !== 6}
              className="w-full min-h-[46px] py-3 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white font-bold text-xs rounded-2xl shadow-lg active:scale-[0.98] transition-all flex items-center justify-center gap-2 disabled:opacity-50"
            >
              <span>{isSubmitting ? 'جاري تأكيد الرمز...' : 'تأكيد الرمز والدخول'}</span>
              <ArrowRight className="w-4 h-4 rtl:rotate-180" />
            </button>

            <button
              type="button"
              disabled={resendCooldown > 0 || isSubmitting}
              onClick={() => handleSendSms()}
              className="w-full py-2 text-xs font-semibold text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white disabled:opacity-50 flex items-center justify-center gap-1.5"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>
                {resendCooldown > 0
                  ? `إعادة إرسال الرمز بعد ${resendCooldown} ثانية`
                  : 'إعادة إرسال رسالة SMS'}
              </span>
            </button>
          </form>
        )}

        {/* Invisible reCAPTCHA anchor required by Firebase Phone Auth */}
        <div id="auth-recaptcha-box" />

        {!isLocalFileOrigin && (
          <div className="pt-1">
            <PWAInstallButton variant="sidebar" />
          </div>
        )}

        <div className="flex items-center justify-center gap-1.5 text-[11px] text-slate-400 pt-2 border-t border-slate-100 dark:border-zinc-800">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
          <span>مصادقة حقيقية عبر Google ورسائل SMS المشفرة</span>
        </div>
      </div>
    </div>
  );
};
