import { useEffect, useState, useSyncExternalStore } from "react";
import { APP_HOME } from "../../config/product";
import { browserKind, caughtInstallPrompt, forgetInstallPrompt, isHomeAddress, onInstallChange, shortAddress } from "./install";

function runningInstalled(): boolean {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    // Safari on iPhone and iPad says so this way instead.
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

// What the app knows about being installed, and the Install action.
export function useInstall() {
  const prompt = useSyncExternalStore(onInstallChange, caughtInstallPrompt);
  const [installed, setInstalled] = useState(runningInstalled);

  useEffect(() => {
    const media = window.matchMedia("(display-mode: standalone)");
    const update = () => setInstalled(runningInstalled());
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

  const install = async () => {
    if (!prompt) return;
    await prompt.prompt();
    // The prompt can be shown only once, whatever the writer chose.
    forgetInstallPrompt();
  };

  return {
    /** True when this window is the installed app rather than a browser tab. */
    installed,
    /** Set when the browser lets the app's own button install it (Chrome and Edge). */
    install: prompt && !installed ? install : null,
    browser: browserKind(navigator.userAgent),
    /** True when running from somewhere other than the real address, such as a test build. */
    elsewhere: !isHomeAddress(window.location.href, APP_HOME),
    address: shortAddress(window.location.href),
  };
}
