// Light or dark, remembered on this device. Dark is the default look.
export type Theme = "light" | "dark";

const KEY = "spiral-bound:theme";

function saved(): Theme {
  try {
    return localStorage.getItem(KEY) === "light" ? "light" : "dark";
  } catch {
    // Private browsing can block storage. Fall back to the default.
    return "dark";
  }
}

export function applySavedTheme() {
  document.documentElement.dataset.theme = saved();
}

export function toggleTheme() {
  const next: Theme = document.documentElement.dataset.theme === "light" ? "dark" : "light";
  document.documentElement.dataset.theme = next;
  try {
    localStorage.setItem(KEY, next);
  } catch {
    // Not remembered, but the switch still works for this visit.
  }
}
