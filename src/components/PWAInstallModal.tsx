import React, { useState } from 'react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import {
  Download,
  Smartphone,
  Monitor,
  Share2,
  PlusSquare,
  CheckCircle2,
  X,
  Sparkles,
  Zap,
  Shield,
  Layers,
  ExternalLink,
  Copy,
  Check,
  QrCode,
  AlertCircle,
  HelpCircle,
} from 'lucide-react';
import {
  getDirectHtml5Url,
  getDirectZipUrl,
} from '../utils/downloadZip';
import { copyTextSafely } from '../utils/clipboard';

interface PWAInstallModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const PWAInstallModal: React.FC<PWAInstallModalProps> = ({ isOpen, onClose }) => {
  const {
    isInstallable,
    isInstalled,
    isIOS,
    isAndroid,
    isInIframe,
    getDirectAppUrl,
    install,
  } = usePWAInstall();

  const [installStatus, setInstallStatus] = useState<'idle' | 'installing' | 'success' | 'dismissed'>('idle');
  const [html5Status, setHtml5Status] = useState<'idle' | 'downloading' | 'done' | 'error'>('idle');
  const [zipStatus, setZipStatus] = useState<'idle' | 'downloading' | 'done' | 'error'>('idle');
  const [copied, setCopied] = useState(false);
  const [showQR, setShowQR] = useState(false);

  if (!isOpen) return null;

  const directUrl = getDirectAppUrl() || window.location.href;
  const isDevPreviewHost =
    typeof window !== 'undefined' &&
    (window.location.hostname.startsWith('ais-dev-') ||
      window.location.hostname.startsWith('ais-pre-'));

  const handleCopyLink = async () => {
    const ok = await copyTextSafely(directUrl);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    }
  };

  const handleInstallClick = async () => {
    setInstallStatus('installing');
    const outcome = await install();
    if (outcome === 'accepted') {
      setInstallStatus('success');
      setTimeout(() => {
        onClose();
      }, 2500);
    } else if (outcome === 'dismissed') {
      setInstallStatus('dismissed');
    } else {
      setInstallStatus('idle');
    }
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-3 sm:p-4 overflow-y-auto animate-in fade-in duration-200"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg bg-white dark:bg-[#0d0d10] border border-slate-200 dark:border-zinc-800 rounded-3xl shadow-2xl p-5 sm:p-6 overflow-hidden relative my-auto max-h-[90vh] overflow-y-auto animate-in zoom-in-95"
      >
        {/* Close button */}
        <button
          onClick={onClose}
          className="absolute top-4 start-4 p-2 text-slate-400 hover:text-slate-600 dark:hover:text-white rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          title="إغلاق"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Brand App Header */}
        <div className="flex flex-col items-center text-center pt-2 pb-3">
          <div className="relative mb-3">
            <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-gradient-to-tr from-indigo-600 via-indigo-500 to-violet-600 flex items-center justify-center shadow-xl shadow-indigo-500/30 p-1 border-2 border-white/20">
              <img
                src="/icon.svg"
                alt="Wusool Logo"
                className="w-full h-full rounded-xl object-cover"
              />
            </div>
            <span className="absolute -bottom-1 -end-1 bg-emerald-500 text-white rounded-full p-1 shadow-md">
              <Sparkles className="w-3.5 h-3.5" />
            </span>
          </div>

          <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <span>تنزيل وتثبيت تطبيق «وصول»</span>
            <span className="text-[10px] bg-indigo-100 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-400 font-bold px-2 py-0.5 rounded-full border border-indigo-200 dark:border-indigo-800">
              تطبيق مستقل
            </span>
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-sm">
            تطبيق ويب تقدمي (PWA) يعمل كأي تطبيق أصلي على أجهزة iPhone، Android، والكمبيوتر
          </p>
        </div>

        {/* SPECIAL EXPLANATION: Why Chrome preview iframe / ais-dev link behaves differently */}
        {(isInIframe || isDevPreviewHost) && (
          <div className="bg-amber-500/10 border border-amber-500/30 dark:border-amber-500/20 rounded-2xl p-3.5 mb-4 text-right">
            <div className="flex items-start gap-2.5">
              <AlertCircle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <div className="text-xs space-y-1">
                <p className="font-bold text-amber-900 dark:text-amber-200">
                  {isInIframe
                    ? 'لماذا لم يظهر تثبيت تطبيق «وصول» مباشرة من نافذة المعاينة؟'
                    : 'تنبيه مهم حول رابط المعاينة المؤقت في Chrome'}
                </p>
                <p className="text-slate-600 dark:text-slate-300 leading-relaxed text-[11px]">
                  {isInIframe
                    ? 'أنت تتصفح التطبيق الآن من داخل إطار المعاينة؛ متصفح Chrome لا يسمح بتثبيت تطبيقات الويب من داخل إطار مدمج.'
                    : 'رابط المعاينة الخاص (ais-dev) محمي بكوكيز جلستك فقط، لذلك قد ترفض خوادم تثبيت Chrome على أندرويد أو الأجهزة الأخرى قراءة ملف التثبيت منه حتى يتم نشر التطبيق (Deploy / Share).'}
                </p>
                <p className="text-amber-800 dark:text-amber-300 font-semibold text-[11px] pt-1">
                  💡 الحل لتثبيت «وصول» أو استخدامه في Chrome:
                </p>
                <p className="text-slate-600 dark:text-slate-300 text-[11px]">
                  افتح الرابط في تبويب Chrome مستقل من الزر أدناه (في نفس حسابك)، أو انشر التطبيق عبر زر المشاركة/النشر لتثبيته على أي هاتف آخر، أو استخدم «إضافة إلى الشاشة الرئيسية ← إنشاء اختصار».
                </p>
              </div>
            </div>
          </div>
        )}

        {/* CANNOT INSTALL TROUBLESHOOTING CARD */}
        <div className="bg-rose-500/10 border border-rose-500/30 dark:border-rose-500/20 rounded-2xl p-3.5 mb-3 text-right">
          <div className="flex items-start gap-2.5">
            <AlertCircle className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
            <div className="text-xs space-y-1">
              <p className="font-bold text-rose-900 dark:text-rose-200">
                إذا ظهرت لك رسالة: «لا يمكن تثبيت هذا التطبيق» في Chrome
              </p>
              <p className="text-slate-600 dark:text-slate-300 text-[11px] leading-relaxed">
                روابط المعاينة الخاصة تتطلب تسجيل الدخول بملفات تعريف الارتباط، لذا يفشل تثبيت WebAPK التلقائي عليها قبل النشر العام.
              </p>
              <p className="text-emerald-700 dark:text-emerald-400 font-bold text-[11px] pt-1">
                ✓ الحل الفوري المضمون في Chrome:
              </p>
              <p className="text-slate-700 dark:text-slate-200 text-[11px] leading-relaxed">
                افتح قائمة Chrome <strong>«⋮»</strong> ⬅️ اختر <strong>«إضافة إلى الشاشة الرئيسية» (Add to Home screen)</strong> ثم اختر <strong>«إنشاء اختصار»</strong> أو اضغط زر <strong>«تحميل ملف HTML5»</strong> بالأسفل.
              </p>
            </div>
          </div>
        </div>

        {/* PRIMARY ACTION BUTTONS: Direct link & Copy */}
        <div className="space-y-2.5 mb-4">
          <a
            href={directUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full py-3 px-4 bg-gradient-to-r from-indigo-600 via-indigo-700 to-violet-700 hover:from-indigo-700 hover:to-violet-800 text-white font-bold rounded-2xl shadow-lg shadow-indigo-600/25 flex items-center justify-center gap-2 text-xs sm:text-sm transition-all active:scale-[0.98]"
          >
            <ExternalLink className="w-4 h-4" />
            <span>فتح رابط التطبيق المستقل في نافذة جديدة</span>
          </a>

          <div className="flex gap-2">
            <button
              onClick={handleCopyLink}
              className="flex-1 py-2.5 px-3 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 font-bold rounded-xl text-xs flex items-center justify-center gap-1.5 transition-colors border border-slate-200 dark:border-slate-700"
            >
              {copied ? (
                <>
                  <Check className="w-4 h-4 text-emerald-500" />
                  <span className="text-emerald-600 dark:text-emerald-400 font-bold">تم نسخ الرابط المباشر!</span>
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4 text-indigo-500" />
                  <span>نسخ رابط التطبيق المباشر</span>
                </>
              )}
            </button>

            <button
              onClick={() => setShowQR(!showQR)}
              className="py-2.5 px-3 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 font-bold rounded-xl text-xs flex items-center justify-center gap-1.5 transition-colors border border-slate-200 dark:border-slate-700"
              title="مسح الرمز بكاميرا الجوال"
            >
              <QrCode className="w-4 h-4 text-indigo-500" />
              <span>{showQR ? 'إخفاء الرمز' : 'مسح بالهاتف'}</span>
            </button>
          </div>
        </div>

        {/* QR Code Section for Direct Mobile Scan */}
        {showQR && (
          <div className="p-4 bg-slate-50 dark:bg-slate-800/80 rounded-2xl border border-slate-200 dark:border-slate-700 text-center mb-4 animate-in fade-in">
            <p className="text-xs font-bold text-slate-800 dark:text-white mb-2">
              امسح الكود بكاميرا هاتفك لفتح وتثبيت التطبيق مباشرة:
            </p>
            <div className="inline-block p-2 bg-white rounded-xl shadow-md border border-slate-200">
              <img
                src={`https://api.qrserver.com/v1/create-qr-code/?size=160x160&data=${encodeURIComponent(
                  directUrl
                )}`}
                alt="QR Code"
                className="w-36 h-36 mx-auto"
                loading="lazy"
              />
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-2">
              وجّه كاميرا هاتفك (iPhone أو Android) نحو الرمز واضغط على الرابط الذي يظهر.
            </p>
          </div>
        )}

        {/* Installed State */}
        {isInstalled ? (
          <div className="bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 rounded-2xl p-4 text-center my-3 space-y-2">
            <div className="w-12 h-12 bg-emerald-600 text-white rounded-full flex items-center justify-center mx-auto shadow-md shadow-emerald-600/30">
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <h3 className="text-sm font-bold text-emerald-800 dark:text-emerald-300">
              التطبيق مثبت ومفعل على جهازك!
            </h3>
            <p className="text-xs text-emerald-700/80 dark:text-emerald-400">
              أنت تستخدم تطبيق «وصول» بشكل مستقل وسريع من شاشتك الرئيسية.
            </p>
          </div>
        ) : (
          <>
            {/* Direct Native Install Button (Active when browser supports beforeinstallprompt) */}
            {isInstallable && (
              <button
                onClick={handleInstallClick}
                disabled={installStatus === 'installing'}
                className="w-full my-2 py-3 px-4 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-2xl shadow-md flex items-center justify-center gap-2 text-xs sm:text-sm transition-all"
              >
                <Download className="w-4 h-4" />
                <span>
                  {installStatus === 'installing'
                    ? 'جاري تجهيز التثبيت...'
                    : 'تثبيت تطبيق وصول الآن على هذا الجهاز'}
                </span>
              </button>
            )}

            {/* Platform Instructions (Accordion / Visual steps) */}
            <div className="space-y-2.5 my-3">
              {/* iPhone / iPad */}
              <div className="bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80 rounded-2xl p-3 text-right">
                <h4 className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5 mb-1.5">
                  <Smartphone className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                  <span>خطوات التثبيت على iPhone و iPad (متصفح Safari):</span>
                </h4>
                <ol className="text-xs space-y-1.5 text-slate-600 dark:text-slate-300 ps-1">
                  <li className="flex items-center gap-2">
                    <span className="w-4 h-4 rounded-full bg-indigo-600 text-white text-[10px] font-bold flex items-center justify-center shrink-0">
                      1
                    </span>
                    <span>
                      افتح رابط التطبيق في <strong>Safari</strong> ثم اضغط على زر{' '}
                      <strong>المشاركة (Share)</strong> <Share2 className="w-3.5 h-3.5 inline mx-0.5 text-slate-500" />.
                    </span>
                  </li>
                  <li className="flex items-center gap-2">
                    <span className="w-4 h-4 rounded-full bg-indigo-600 text-white text-[10px] font-bold flex items-center justify-center shrink-0">
                      2
                    </span>
                    <span>
                      اختر <strong>«إضافة إلى الشاشة الرئيسية»</strong>{' '}
                      <PlusSquare className="w-3.5 h-3.5 inline mx-0.5 text-slate-500" /> (Add to Home Screen).
                    </span>
                  </li>
                  <li className="flex items-center gap-2">
                    <span className="w-4 h-4 rounded-full bg-indigo-600 text-white text-[10px] font-bold flex items-center justify-center shrink-0">
                      3
                    </span>
                    <span>اضغط على <strong>«إضافة» (Add)</strong>، وستجد أيقونة وصول على شاشة هاتفك فوراً!</span>
                  </li>
                </ol>
              </div>

              {/* Android / Chrome */}
              <div className="bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80 rounded-2xl p-3 text-right">
                <h4 className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5 mb-1.5">
                  <Smartphone className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  <span>خطوات التثبيت على أجهزة Android (متصفح Chrome):</span>
                </h4>
                <ol className="text-xs space-y-1.5 text-slate-600 dark:text-slate-300 ps-1">
                  <li className="flex items-center gap-2">
                    <span className="w-4 h-4 rounded-full bg-emerald-600 text-white text-[10px] font-bold flex items-center justify-center shrink-0">
                      1
                    </span>
                    <span>
                      افتح الرابط المباشر في متصفح <strong>Chrome</strong>.
                    </span>
                  </li>
                  <li className="flex items-center gap-2">
                    <span className="w-4 h-4 rounded-full bg-emerald-600 text-white text-[10px] font-bold flex items-center justify-center shrink-0">
                      2
                    </span>
                    <span>
                      اضغط على قائمة النقاط الثلاث <strong>«⋮»</strong> في أعلى المتصفح.
                    </span>
                  </li>
                  <li className="flex items-center gap-2">
                    <span className="w-4 h-4 rounded-full bg-emerald-600 text-white text-[10px] font-bold flex items-center justify-center shrink-0">
                      3
                    </span>
                    <span>
                      اضغط على <strong>«تثبيت التطبيق» (Install App)</strong> أو «إضافة للشاشة الرئيسية».
                    </span>
                  </li>
                </ol>
              </div>

              {/* APK Question & PWABuilder Helper */}
              <div className="bg-indigo-50/70 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800/60 rounded-2xl p-3 text-right">
                <h4 className="text-xs font-bold text-indigo-900 dark:text-indigo-200 flex items-center gap-1.5 mb-1.5">
                  <Download className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                  <span>هل تحتاج ملف تثبيت APK مباشر لهواتف أندرويد؟</span>
                </h4>
                <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed mb-2">
                  {isDevPreviewHost
                    ? 'أداة PWABuilder الخارجية لا تستطيع قراءة رابط المعاينة لأنه يتطلب تسجيل دخول لحسابك في Google. انشر التطبيق أولاً عبر النشر العام (Deploy) ليكون الرابط متاحاً للعامة، ثم افتح الرابط المنشور لتوليد APK أو تثبيته مباشرة.'
                    : 'تطبيق «وصول» التقدمي يمنحك تجربة الـ APK الأصلية بالضبط عند التثبيت من المتصفح. وإذا كنت بحاجة لحزمة APK مستقلة لمتجر Google Play أو للتثبيت اليدوي:'}
                </p>
                {!isDevPreviewHost && (
                  <a
                    href={`https://www.pwabuilder.com/reportcard?site=${encodeURIComponent(directUrl)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full py-2 px-3 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-xl text-xs flex items-center justify-center gap-1.5 transition-colors shadow-sm"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>توليد وتنزيل حزمة APK عبر أداة PWABuilder المعتمدة</span>
                  </a>
                )}
              </div>

              {/* Direct ZIP & HTML5 Download */}
              <div className="bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80 rounded-2xl p-3 text-right space-y-2">
                <h4 className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Download className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                  <span>تنزيل ملفات التطبيق (HTML5 أو ZIP):</span>
                </h4>
                <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                  يمكنك تنزيل التطبيق كملف HTML5 واحد جاهز للتشغيل أو كملف مشروع مضغوط ZIP.
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <a
                    href={getDirectHtml5Url()}
                    download={isInIframe ? undefined : 'wusool-app-v2.html'}
                    target={isInIframe ? '_blank' : undefined}
                    rel="noopener noreferrer"
                    onClick={() => {
                      setHtml5Status('done');
                      setTimeout(() => setHtml5Status('idle'), 3000);
                    }}
                    className="w-full py-2.5 px-3 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl text-xs flex items-center justify-center gap-2 transition-all shadow-sm active:scale-95"
                  >
                    <Download className="w-4 h-4" />
                    <span>
                      {html5Status === 'done' ? 'بدأ تنزيل HTML5' : 'تحميل ملف HTML5'}
                    </span>
                  </a>
                  <a
                    href={getDirectZipUrl()}
                    download={isInIframe ? undefined : 'wusool-app-v2.zip'}
                    target={isInIframe ? '_blank' : undefined}
                    rel="noopener noreferrer"
                    onClick={() => {
                      setZipStatus('done');
                      setTimeout(() => setZipStatus('idle'), 3000);
                    }}
                    className="w-full py-2.5 px-3 bg-slate-200 hover:bg-slate-300 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-800 dark:text-white font-bold rounded-xl text-xs flex items-center justify-center gap-2 transition-all active:scale-95"
                  >
                    <Download className="w-4 h-4" />
                    <span>
                      {zipStatus === 'done' ? 'بدأ تنزيل ZIP' : 'تحميل ملف ZIP'}
                    </span>
                  </a>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-3 pt-1 text-[11px]">
                  <a
                    href={getDirectHtml5Url()}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-blue-600 dark:text-blue-400 hover:underline font-semibold flex items-center gap-1"
                  >
                    <ExternalLink className="w-3 h-3" />
                    <span>رابط Chrome المباشر لـ HTML5</span>
                  </a>
                  <span className="text-slate-400">•</span>
                  <a
                    href={getDirectZipUrl()}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-blue-600 dark:text-blue-400 hover:underline font-semibold flex items-center gap-1"
                  >
                    <ExternalLink className="w-3 h-3" />
                    <span>رابط Chrome المباشر لـ ZIP</span>
                  </a>
                </div>
              </div>
            </div>

            {/* Features pills */}
            <div className="grid grid-cols-2 gap-2 mt-3">
              <div className="p-2.5 bg-slate-50 dark:bg-slate-800/40 rounded-xl border border-slate-100 dark:border-slate-800 flex items-center gap-2">
                <Zap className="w-4 h-4 text-amber-500 shrink-0" />
                <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">سرعة فائقة واستجابة فورية</span>
              </div>
              <div className="p-2.5 bg-slate-50 dark:bg-slate-800/40 rounded-xl border border-slate-100 dark:border-slate-800 flex items-center gap-2">
                <Smartphone className="w-4 h-4 text-indigo-500 shrink-0" />
                <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">شاشة كاملة بدون شريط عنوان</span>
              </div>
            </div>
          </>
        )}

        {/* Footer Dismiss Button */}
        <div className="pt-3 mt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
          <p className="text-[10px] text-slate-400">
            تطبيق وصول © 2026 - تجربة مستخدم آمنة
          </p>
          <button
            onClick={onClose}
            className="px-4 py-1.5 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors"
          >
            إغلاق
          </button>
        </div>
      </div>
    </div>
  );
};
