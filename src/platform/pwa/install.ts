// Installing the app: Chrome and Edge offer an install prompt the app can
// show from its own button. Safari and Firefox do not, so the app explains
// their own steps instead. Kept apart from React so it can be tested.

/** The part of Chrome's install prompt event the app uses. Not in TypeScript's DOM types. */
export type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

export type BrowserKind = "chromium" | "safari-mac" | "ios" | "firefox" | "other";

export function browserKind(userAgent: string): BrowserKind {
  if (/iPhone|iPad|iPod/.test(userAgent)) return "ios";
  if (/Firefox\//.test(userAgent)) return "firefox";
  if (/Edg\/|Chrome\/|Chromium\//.test(userAgent)) return "chromium";
  if (/Safari\//.test(userAgent) && /Macintosh/.test(userAgent)) return "safari-mac";
  return "other";
}

/** How to install in this browser, in plain words, when the app's own button is not on offer. */
export function installSteps(kind: BrowserKind): string {
  switch (kind) {
    case "chromium":
      return "Look for the install icon at the right end of the address bar. Or open the browser menu (the three dots) and choose the option to install this page as an app. If you see neither, it may already be installed: check your Start menu or desktop.";
    case "safari-mac":
      return "In Safari's menu bar, choose File, then Add to Dock.";
    case "ios":
      return "Tap the Share button, then Add to Home Screen.";
    case "firefox":
      return "Firefox cannot install apps. Open this page in Chrome or Edge to install it, or keep using it here in a tab.";
    case "other":
      return "Open this page in Chrome or Edge to install it as an app.";
  }
}

/** The app's address without the part after # or ?, so a review link or a test flag does not count as a different place. */
function placeOf(href: string): string {
  const url = new URL(href);
  return `${url.origin}${url.pathname.replace(/index\.html$/, "")}`.replace(/\/?$/, "/");
}

/** True when the app runs from its real address. */
export function isHomeAddress(href: string, home: string): boolean {
  return placeOf(href) === placeOf(home);
}

/** The address to show the writer, short: "127.0.0.1:4173". */
export function shortAddress(href: string): string {
  const url = new URL(href);
  return `${url.host}${url.pathname === "/" ? "" : url.pathname.replace(/\/$/, "")}`;
}

// Chrome fires its install prompt once, early, and only to listeners already
// there. So it is caught as soon as this file loads, before React starts, and
// kept until the writer presses Install.
let waiting: InstallPromptEvent | null = null;
const listeners = new Set<() => void>();

export function caughtInstallPrompt(): InstallPromptEvent | null {
  return waiting;
}

export function onInstallChange(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function forgetInstallPrompt(): void {
  waiting = null;
  listeners.forEach((l) => l());
}

if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (event) => {
    // Stops Chrome's own mini bar; the app shows its Install button instead.
    event.preventDefault();
    waiting = event as InstallPromptEvent;
    listeners.forEach((l) => l());
  });
  window.addEventListener("appinstalled", forgetInstallPrompt);
}
