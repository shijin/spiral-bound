import { PRODUCT_NAME } from "../config/product";

const colorTokens = [
  "bg", "bg-elevated", "bg-sunken", "page",
  "text-primary", "text-secondary", "text-tertiary",
  "border-subtle", "border-strong",
  "accent", "accent-subtle", "success", "warning", "error",
] as const;

// A temporary screen for checking the tokens by eye in light and dark.
// It is removed once real screens exist.
export function TokenPreview() {
  function toggleTheme() {
    const root = document.documentElement;
    root.dataset.theme = root.dataset.theme === "dark" ? "light" : "dark";
  }

  return (
    <main className="min-h-screen bg-bg p-8 text-text-primary">
      <header className="mb-8 flex items-center justify-between">
        <h1 className="text-h1">{PRODUCT_NAME} tokens</h1>
        <button
          type="button"
          onClick={toggleTheme}
          className="rounded-md border border-border-strong bg-bg-elevated px-3 py-1.5 text-label"
        >
          Toggle light and dark
        </button>
      </header>

      <section className="mb-8 space-y-2">
        <p className="text-h1">Heading 1</p>
        <p className="text-h2">Heading 2</p>
        <p className="text-h3">Heading 3</p>
        <p className="text-h4">Heading 4</p>
        <p className="text-body">Body text for panels and notes.</p>
        <p className="text-meta text-text-secondary">Meta text, secondary colour</p>
        <p className="text-caption text-text-tertiary">Caption text, tertiary colour</p>
        <p className="text-label">Label text</p>
        <p className="text-body text-accent">Accent</p>
      </section>

      <section className="mb-8 rounded-lg border border-border-subtle bg-page p-8 font-screenplay text-screenplay">
        <p>EXT. FORT KOCHI JETTY - NIGHT</p>
        <p className="mt-[12pt]">Rain on the water. MEERA waits under a broken lamp.</p>
        <p className="mt-[12pt] ml-[2.2in]">MEERA</p>
        <p className="ml-[1in] max-w-[3.5in]">നീ എവിടെ ആയിരുന്നു? You said nine.</p>
        <p className="mt-[12pt] ml-[1in] max-w-[3.5in]">நீ எங்கே இருந்தாய்? तुम कहाँ थे?</p>
        <p className="mt-[12pt] italic">Italic Courier</p>
        <p className="font-bold">BOLD COURIER</p>
      </section>

      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {colorTokens.map((name) => (
          <div key={name} className="rounded-lg border border-border-subtle bg-bg-elevated p-3">
            <div
              className="mb-2 h-12 rounded-md border border-border-subtle"
              style={{ background: `var(--color-${name})` }}
            />
            <p className="text-caption text-text-secondary">{name}</p>
          </div>
        ))}
      </section>
    </main>
  );
}