import { useEffect, useRef, useState } from 'react';
import { registerSW } from 'virtual:pwa-register';

/**
 * Registrerer service worker i `prompt`-modus og sjekker for nye versjoner når
 * appen kommer tilbake i forgrunnen (viktig for installerte iOS PWA-er).
 */
export function PwaUpdateBanner() {
  const [needRefresh, setNeedRefresh] = useState(false);
  const updateFnRef = useRef<((reloadPage?: boolean) => Promise<void>) | null>(null);

  useEffect(() => {
    let registration: ServiceWorkerRegistration | undefined;
    const updateSW = registerSW({
      onNeedRefresh() {
        setNeedRefresh(true);
      },
      onRegisteredSW(_swUrl, reg) {
        registration = reg;
      }
    });
    updateFnRef.current = updateSW;

    const checkUpdate = () => {
      if (document.visibilityState === 'visible' && registration) {
        void registration.update().catch(() => {
          // Offline / nettverksfeil ignoreres stille
        });
      }
    };
    document.addEventListener('visibilitychange', checkUpdate);
    return () => {
      document.removeEventListener('visibilitychange', checkUpdate);
    };
  }, []);

  if (!needRefresh) return null;

  return (
    <div
      role="status"
      className="mx-4 mt-3 flex items-center justify-between gap-2 rounded-xl border border-app-cardio/45 bg-app-cardio/15 px-3 py-2 text-xs text-app-text"
    >
      <span>Ny versjon av Styrk er klar.</span>
      <button
        type="button"
        onClick={() => {
          void updateFnRef.current?.(true);
        }}
        className="rounded-lg bg-app-cardio px-2.5 py-1 text-[11px] font-semibold text-brand-blue-deep hover:brightness-110 shrink-0"
      >
        Oppdater
      </button>
    </div>
  );
}
