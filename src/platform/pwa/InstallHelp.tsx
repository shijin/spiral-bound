import { useState } from "react";
import { APP_HOME, PRODUCT_NAME } from "../../config/product";
import { installSteps } from "./install";
import type { useInstall } from "./useInstall";

type Install = ReturnType<typeof useInstall>;

const smallButton = "rounded-md border border-border-strong bg-bg px-3 py-1 text-label hover:bg-accent-subtle";
const primarySmall = "rounded-md bg-accent px-3 py-1 text-label text-bg";
const HIDE_KEY = "spiral-bound:other-copy-hidden";

// The "Install the app" part of My Stories: what installing gives, and how
// to do it in this browser.
export function InstallSection({ install }: { install: Install }) {
  return (
    <section aria-label="Install the app" className="flex flex-col gap-3">
      <h2 className="text-h2">Install the app</h2>
      {install.installed ? (
        <p data-testid="install-state" className="text-body text-text-secondary">
          You are using the installed app. It opens from your Start menu, dock or home screen, and works without the
          internet.
        </p>
      ) : (
        <>
          <p className="text-body text-text-secondary">
            Installed, {PRODUCT_NAME} opens in its own window from your Start menu, dock or home screen, and works without
            the internet. Your stories stay the same: the app and this page share them.
          </p>
          {install.install ? (
            <div>
              <button type="button" className={primarySmall} onClick={() => void install.install?.()}>
                Install {PRODUCT_NAME}
              </button>
            </div>
          ) : (
            <p data-testid="install-state" className="text-meta text-text-secondary">
              {installSteps(install.browser)}
            </p>
          )}
          <p className="text-caption text-text-tertiary">
            Install it from {APP_HOME.replace(/^https:\/\//, "").replace(/\/$/, "")} only. A copy installed from
            another address keeps its stories apart from this one.
          </p>
        </>
      )}
    </section>
  );
}

// Shown in an installed copy that runs from somewhere other than the real
// address, such as an old test build. Its stories are kept apart from the
// real app's, so this says how to move them across.
export function OtherCopyBanner({ install, onBackUp }: { install: Install; onBackUp: () => void }) {
  const [hidden, setHidden] = useState(() => sessionStorage.getItem(HIDE_KEY) === "1");
  if (!install.installed || !install.elsewhere || hidden) return null;
  return (
    <div role="status" aria-label="Another copy of the app" className="flex flex-wrap items-center justify-center gap-3 bg-accent-subtle px-4 py-2 text-label">
      <span>
        This installed copy runs from {install.address}, not the real app, and keeps its own stories. To move them: Back up
        all stories here, then use Restore from a backup in the real app.
      </span>
      <button type="button" className={primarySmall} onClick={onBackUp}>
        Back up all stories
      </button>
      <a className={smallButton} href={APP_HOME} target="_blank" rel="noreferrer">
        Open the real app
      </a>
      <button
        type="button"
        className={smallButton}
        onClick={() => {
          sessionStorage.setItem(HIDE_KEY, "1");
          setHidden(true);
        }}
      >
        Hide
      </button>
    </div>
  );
}
