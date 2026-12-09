/// <reference types="vite-plugin-pwa/react" />
import { useState } from "react";
import { useRegisterSW } from "virtual:pwa-register/react";

/** How often a long-open app asks whether a newer version was published. */
const CHECK_EVERY_MS = 60 * 60 * 1000;

// A new version never replaces the app by itself, because that would reload
// the page under a writer in mid-sentence. Instead this offers it, and the
// writer chooses the moment. Their work is saved before the reload.
export function UpdateReady({ saveNow }: { saveNow: () => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    // This mounts after the page's load event, which the default waits for,
    // so without it the app would never register for offline use.
    immediate: true,
    onRegisteredSW(_url, registration) {
      if (!registration) return;
      // Without this, an app left open all day would only notice an update
      // the next time it was started.
      window.setInterval(() => {
        if (navigator.onLine) void registration.update().catch(() => undefined);
      }, CHECK_EVERY_MS);
    },
  });

  if (!needRefresh) return null;

  const update = async () => {
    setBusy(true);
    await saveNow();
    void updateServiceWorker(true);
    // The update reloads the page itself only when this page was already run
    // by the previous version. A window opened before the app was ever
    // installed for offline use is not, and would wait forever, so reload
    // anyway after a moment. The new version has taken over by then.
    window.setTimeout(() => window.location.reload(), 2500);
  };

  return (
    <div
      role="status"
      aria-label="Update ready"
      className="fixed right-4 bottom-12 z-50 flex items-center gap-3 rounded-xl border border-accent bg-bg-elevated px-4 py-3 shadow-xl shadow-black/30 animate-view-in"
    >
      <div className="flex flex-col">
        <span className="text-label font-semibold text-text-primary">A new version is ready</span>
        <span className="text-caption text-text-secondary">Your work is saved first.</span>
      </div>
      <button
        type="button"
        disabled={busy}
        onClick={() => void update()}
        className="inline-flex h-8 items-center rounded-lg bg-accent px-3 text-label font-semibold text-on-primary transition-opacity hover:opacity-90 disabled:opacity-50"
      >
        {busy ? "Updating…" : "Update now"}
      </button>
      <button
        type="button"
        onClick={() => setNeedRefresh(false)}
        className="inline-flex h-8 items-center rounded-lg border border-border-subtle px-3 text-label text-text-secondary hover:text-text-primary"
      >
        Later
      </button>
    </div>
  );
}
