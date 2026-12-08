import { useEffect, useState } from "react";

/**
 * Keeps a panel on screen for a moment after it is closed, so it can play its
 * closing animation. "leaving" is true during that moment.
 */
export function usePresence(open: boolean, leaveMs = 180) {
  const [mounted, setMounted] = useState(open);
  const [wasOpen, setWasOpen] = useState(open);

  // Opening shows the panel straight away, in the same render.
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setMounted(true);
  }

  // Closing waits for the animation, then removes the panel.
  useEffect(() => {
    if (open || !mounted) return;
    const timer = window.setTimeout(() => setMounted(false), leaveMs);
    return () => window.clearTimeout(timer);
  }, [open, mounted, leaveMs]);

  return { mounted, leaving: mounted && !open };
}
