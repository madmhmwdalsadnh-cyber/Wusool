import React from 'react';
import { signOut } from 'firebase/auth';
import { auth } from '../firebase';
import { AlertTriangle, RefreshCw, LogOut } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
}

interface ParsedFirestoreError {
  title: string;
  description: string;
  upgradeUrl?: string;
}

function parseFriendlyError(error: Error | null): ParsedFirestoreError {
  if (!error) {
    return {
      title: 'حدث خطأ غير متوقع',
      description: 'تعذر إكمال تشغيل التطبيق مؤقتاً. اضغط على إعادة المحاولة لتحديث الصفحة.',
    };
  }

  const raw = error.message || '';
  let parsedErrorText = raw;
  try {
    const json = JSON.parse(raw);
    if (json && typeof json.error === 'string') {
      parsedErrorText = json.error;
    }
  } catch {
    // not JSON
  }

  if (parsedErrorText.toLowerCase().includes('quota exceeded')) {
    return {
      title: 'تم تجاوز الحد اليومي لقاعدة البيانات',
      description:
        'تم بلوغ الحد المجاني اليومي لعمليات Firestore، وسيتم تجديد الحصة تلقائياً في منتصف الليل بتوقيت المحيط الهادئ.',
      upgradeUrl:
        'https://console.firebase.google.com/project/exemplary-utility-kv4kj/firestore/databases/ai-studio-remixwusoolsocia-99606c16-9078-41ae-a601-02de7c2f62e7/data?openUpgradeDialog=true',
    };
  }

  if (
    parsedErrorText.toLowerCase().includes('permission') ||
    parsedErrorText.toLowerCase().includes('insufficient')
  ) {
    return {
      title: 'تعذر الوصول للبيانات (صلاحيات الحساب)',
      description:
        'انتهت صلاحية جلسة المصادقة أو لا تتوفر صلاحية لقراءة هذا المسار. جرّب تحديث الصفحة أو تسجيل الخروج والدخول مجدداً.',
    };
  }

  if (
    parsedErrorText.toLowerCase().includes('offline') ||
    parsedErrorText.toLowerCase().includes('network')
  ) {
    return {
      title: 'مشكلة في الاتصال بالشبكة',
      description: 'تعذر الاتصال بخوادم التطبيق. تأكد من اتصالك بالإنترنت ثم أعد المحاولة.',
    };
  }

  return {
    title: 'حدث عطل مؤقت في التطبيق',
    description: 'نعتذر عن هذا الخلل. يمكنك إعادة تحميل الصفحة أو إعادة تسجيل الدخول للمتابعة.',
  };
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('Application ErrorBoundary caught:', error, info);
  }

  handleReload = () => {
    window.location.reload();
  };

  handleResetAndSignOut = async () => {
    try {
      await signOut(auth);
    } catch {
      // ignore
    }
    try {
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((r) => r.unregister().catch(() => false)));
      }
    } catch {
      // ignore
    }
    window.location.reload();
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const friendly = parseFriendlyError(this.state.error);

    return (
      <div
        dir="rtl"
        className="min-h-screen bg-black text-white flex items-center justify-center p-4"
      >
        <div className="w-full max-w-md bg-[#0d0d10] border border-zinc-800 rounded-3xl p-6 sm:p-8 shadow-2xl space-y-5 text-center">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-rose-500/15 border border-rose-500/30 text-rose-400 flex items-center justify-center">
            <AlertTriangle className="w-7 h-7" />
          </div>

          <div className="space-y-2">
            <h2 className="text-lg font-extrabold text-white">{friendly.title}</h2>
            <p className="text-xs text-zinc-400 leading-relaxed">{friendly.description}</p>
          </div>

          {friendly.upgradeUrl && (
            <a
              href={friendly.upgradeUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="block w-full py-2.5 px-4 bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-300 rounded-xl text-xs font-bold transition-colors"
            >
              عرض تفاصيل الحصة والترقية في Firebase
            </a>
          )}

          <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
            <button
              type="button"
              onClick={this.handleReload}
              className="flex-1 min-h-[44px] py-2.5 px-4 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-colors"
            >
              <RefreshCw className="w-4 h-4" />
              <span>إعادة تحميل التطبيق</span>
            </button>

            <button
              type="button"
              onClick={this.handleResetAndSignOut}
              className="flex-1 min-h-[44px] py-2.5 px-4 bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-200 rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-colors"
            >
              <LogOut className="w-4 h-4" />
              <span>تسجيل الخروج وإعادة البدء</span>
            </button>
          </div>
        </div>
      </div>
    );
  }
}
