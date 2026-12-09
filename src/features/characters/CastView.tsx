import { useState, type ReactNode } from "react";

type Tab = "characters" | "relationships";

// The Cast view holds two pages: character profiles and the relationships
// between characters. The tab is remembered for this browser tab.
const TAB_KEY = "spiral-bound:cast-tab";

function savedTab(): Tab {
  try {
    return sessionStorage.getItem(TAB_KEY) === "relationships" ? "relationships" : "characters";
  } catch {
    return "characters";
  }
}

export function CastView(props: { characters: ReactNode; relationships: ReactNode; relationshipCount: number }) {
  const [tab, setTab] = useState<Tab>(savedTab);
  const pick = (next: Tab) => {
    try {
      sessionStorage.setItem(TAB_KEY, next);
    } catch {
      // Not kept, which only means the tab starts on Characters next time.
    }
    setTab(next);
  };
  const tabs: { id: Tab; label: string }[] = [
    { id: "characters", label: "Characters" },
    { id: "relationships", label: `Relationships${props.relationshipCount ? ` (${props.relationshipCount})` : ""}` },
  ];
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex shrink-0 items-center justify-between border-b border-border-subtle bg-bg px-4 py-2">
        <h2 className="text-h3">Cast</h2>
        <div role="tablist" aria-label="Cast" className="flex gap-0.5 rounded-xl border border-border-subtle bg-bg-sunken p-1">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              className={
                "rounded-lg px-3 py-1 text-label transition-colors " +
                (tab === t.id ? "bg-bg-elevated font-semibold text-text-primary shadow-sm" : "text-text-secondary hover:text-text-primary")
              }
              onClick={() => pick(t.id)}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>
      <div role="tabpanel" aria-label={tab === "characters" ? "Characters" : "Relationships"} className="min-h-0 flex-1">
        {tab === "characters" ? props.characters : props.relationships}
      </div>
    </div>
  );
}
