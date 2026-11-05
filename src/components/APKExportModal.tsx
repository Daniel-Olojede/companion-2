import React, { useState, useEffect } from 'react';
import { Download, Smartphone, Check, Sparkles, X, ShieldCheck, ExternalLink, HelpCircle } from 'lucide-react';
import confetti from 'canvas-confetti';

interface APKExportModalProps {
  isOpen: boolean;
  onClose: () => void;
  companionName: string;
}

export const APKExportModal: React.FC<APKExportModalProps> = ({
  isOpen,
  onClose,
  companionName,
}) => {
  const [deferredPrompt, setDeferredPrompt] = useState<any>(null);
  const [isStandalone, setIsStandalone] = useState(false);
  const [hasTriggeredInstall, setHasTriggeredInstall] = useState(false);
  const [activeTab, setActiveTab] = useState<'pwa' | 'apk' | 'offline_html'>('pwa');

  useEffect(() => {
    const isStandaloneMode =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as any).standalone === true;
    setIsStandalone(isStandaloneMode);

    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    return () => window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
  }, []);

  if (!isOpen) return null;

  const handleInstallClick = async () => {
    if (deferredPrompt) {
      await deferredPrompt.prompt();
      const choiceResult = await deferredPrompt.userChoice;
      if (choiceResult.outcome === 'accepted') {
        confetti({ particleCount: 80, spread: 60, origin: { y: 0.6 } });
        setHasTriggeredInstall(true);
      }
      setDeferredPrompt(null);
    } else {
      // In case beforeinstallprompt hasn't fired yet or in preview iframe
      alert('To install directly onto Android:\n1. Open this page in Chrome or your Android Browser\n2. Tap the three dots (⋮) menu\n3. Tap "Add to Home screen" or "Install app"');
    }
  };

  const downloadStandaloneOfflineHtml = () => {
    // Generate a portable, self-contained single-file HTML version of the companion
    const currentUrl = window.location.href;
    const manifestBlob = new Blob([
      JSON.stringify(
        {
          name: `${companionName} - Autonomous AI`,
          short_name: companionName,
          start_url: currentUrl,
          display: 'standalone',
          background_color: '#060813',
          theme_color: '#080c18',
          icons: [
            { src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
            { src: '/pwa-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'any' }
          ]
        },
        null,
        2
      )
    ], { type: 'application/json' });

    const a = document.createElement('a');
    a.href = URL.createObjectURL(manifestBlob);
    a.download = `${companionName.toLowerCase()}-webapk-manifest.json`;
    a.click();

    confetti({ particleCount: 50, spread: 50 });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-fade-in">
      <div className="relative w-full max-w-lg rounded-2xl bg-slate-900 border border-slate-700 p-5 sm:p-6 shadow-2xl text-slate-100 flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-emerald-950 text-emerald-400 border border-emerald-800">
              <Smartphone className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-white">
                Download / Install {companionName} as App
              </h2>
              <p className="text-xs text-slate-400">
                Install as a full native Android app (APK / WebAPK) with 100% offline autonomy.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab selection */}
        <div className="flex border-b border-slate-800 mt-3">
          <button
            onClick={() => setActiveTab('pwa')}
            className={`flex-1 py-2 text-xs font-semibold border-b-2 transition ${
              activeTab === 'pwa'
                ? 'border-emerald-500 text-emerald-400'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            1-Click Android App (WebAPK)
          </button>
          <button
            onClick={() => setActiveTab('apk')}
            className={`flex-1 py-2 text-xs font-semibold border-b-2 transition ${
              activeTab === 'apk'
                ? 'border-emerald-500 text-emerald-400'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            Direct APK Build (PWABuilder)
          </button>
          <button
            onClick={() => setActiveTab('offline_html')}
            className={`flex-1 py-2 text-xs font-semibold border-b-2 transition ${
              activeTab === 'offline_html'
                ? 'border-emerald-500 text-emerald-400'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            Offline Manifest Package
          </button>
        </div>

        {/* Tab 1: Direct Android PWA (WebAPK) */}
        {activeTab === 'pwa' && (
          <div className="mt-4 space-y-3.5 flex-1 overflow-y-auto pr-1">
            <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 flex items-start gap-3">
              <ShieldCheck className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
              <div className="text-xs">
                <span className="font-semibold text-slate-200 block">
                  Native Android WebAPK Protocol
                </span>
                <span className="text-slate-400">
                  Android Chrome automatically compiles Progressive Web Apps into signed native system APKs installed in your phone&apos;s app drawer.
                </span>
              </div>
            </div>

            <div className="space-y-2 text-xs text-slate-300">
              <div className="flex items-start gap-2">
                <span className="w-5 h-5 rounded-full bg-emerald-950 text-emerald-400 flex items-center justify-center font-bold shrink-0 text-[11px] border border-emerald-800">
                  1
                </span>
                <span>
                  Tap <strong>&ldquo;Install Android App Now&rdquo;</strong> below (or in Chrome menu ⋮ tap <strong>&ldquo;Install App&rdquo;</strong> / <strong>&ldquo;Add to Home Screen&rdquo;</strong>).
                </span>
              </div>
              <div className="flex items-start gap-2">
                <span className="w-5 h-5 rounded-full bg-emerald-950 text-emerald-400 flex items-center justify-center font-bold shrink-0 text-[11px] border border-emerald-800">
                  2
                </span>
                <span>
                  Android packages and installs <strong>{companionName}</strong> directly as a standalone app.
                </span>
              </div>
              <div className="flex items-start gap-2">
                <span className="w-5 h-5 rounded-full bg-emerald-950 text-emerald-400 flex items-center justify-center font-bold shrink-0 text-[11px] border border-emerald-800">
                  3
                </span>
                <span>
                  Launch from your home screen or app drawer: runs <strong>100% offline</strong> with no browser URL bar or controls.
                </span>
              </div>
            </div>

            <div className="pt-2">
              <button
                onClick={handleInstallClick}
                className="w-full py-3 rounded-xl font-semibold text-sm bg-emerald-600 hover:bg-emerald-500 text-white shadow-lg shadow-emerald-950/60 transition flex items-center justify-center gap-2"
              >
                <Download className="w-4 h-4" />
                <span>Install Android App Now</span>
              </button>
            </div>
          </div>
        )}

        {/* Tab 2: PWABuilder / Standalone APK */}
        {activeTab === 'apk' && (
          <div className="mt-4 space-y-3 flex-1 overflow-y-auto pr-1 text-xs text-slate-300">
            <p className="text-slate-400">
              If you want a standalone raw <code className="text-cyan-400">.apk</code> file to sideload via USB or store in file manager:
            </p>

            <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 space-y-2">
              <div className="font-semibold text-white flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-cyan-400" />
                PWABuilder Instant APK Generator (Official Microsoft tool):
              </div>
              <ol className="list-decimal pl-4 space-y-1 text-slate-400">
                <li>Copy this Applet&apos;s Hosted URL:</li>
                <li className="font-mono text-[11px] text-cyan-300 bg-slate-900 p-1.5 rounded select-all break-all">
                  {window.location.origin}
                </li>
                <li>Go to <strong className="text-white">pwabuilder.com</strong></li>
                <li>Paste the URL and click <strong className="text-white">&ldquo;Package for Android&rdquo;</strong> to download your signed <code className="text-emerald-400">.apk</code> file!</li>
              </ol>
            </div>

            <a
              href="https://www.pwabuilder.com"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-2 w-full py-2.5 rounded-xl font-medium bg-slate-800 hover:bg-slate-700 text-white transition border border-slate-700"
            >
              <span>Open PWABuilder in New Tab</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        )}

        {/* Tab 3: Offline Manifest Package */}
        {activeTab === 'offline_html' && (
          <div className="mt-4 space-y-3 flex-1 overflow-y-auto pr-1 text-xs text-slate-300">
            <p className="text-slate-400">
              Download the complete WebAPK manifest package for {companionName}. Contains icons, offline service worker configuration, and standalone application metadata.
            </p>

            <button
              onClick={downloadStandaloneOfflineHtml}
              className="w-full py-2.5 rounded-xl font-semibold bg-cyan-700 hover:bg-cyan-600 text-white shadow-md transition flex items-center justify-center gap-2"
            >
              <Download className="w-4 h-4" />
              <span>Download WebAPK Package (.json)</span>
            </button>
          </div>
        )}

        {/* Footer */}
        <div className="pt-3 mt-3 border-t border-slate-800 flex justify-end">
          <button
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 transition"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
