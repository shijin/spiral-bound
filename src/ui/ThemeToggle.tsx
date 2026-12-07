// Switches between the light and dark colours.
export function ThemeToggle() {
  function toggleTheme() {
    const root = document.documentElement;
    root.dataset.theme = root.dataset.theme === "dark" ? "light" : "dark";
  }

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label="Toggle light and dark"
      title="Light or dark"
      className="rounded-md border border-border-strong bg-bg px-3 py-1.5 text-label hover:bg-accent-subtle"
    >
      ◐
    </button>
  );
}
