import { useState } from "react";
import { PRODUCT_NAME } from "./config/product";
import type { TitlePage } from "./core/model/screenplay";
import { ScriptEditor } from "./editor/ScriptEditor";
import { FileLab } from "./features/dev/FileLab";
import { KeystrokeMeter } from "./features/dev/KeystrokeMeter";
import { makeDemoElements } from "./features/dev/demoScript";
import { makeLongScript } from "./features/dev/longScript";
import { TitlePageEditor } from "./features/titlePage/TitlePageEditor";
import { TokenPreview } from "./ui/TokenPreview";

// Temporary. Add ?long to the address to load the feature-length speed test
// script with the speed readout. The real app screens replace this later.
const isSpeedTest = new URLSearchParams(window.location.search).has("long");
const elements = isSpeedTest ? makeLongScript() : makeDemoElements();

type View = "script" | "title";

const tabClass = (active: boolean) =>
  "rounded-md px-3 py-1.5 text-label " +
  (active ? "bg-accent text-bg" : "text-text-secondary hover:text-text-primary");

export default function App() {
  const [view, setView] = useState<View>("script");
  const [titlePage, setTitlePage] = useState<TitlePage>({ authors: [] });

  return (
    <main>
      <header className="flex items-center gap-4 p-4">
        <h1 className="text-h2">{PRODUCT_NAME}</h1>
        <nav className="flex gap-1" aria-label="Views">
          <button type="button" className={tabClass(view === "script")} onClick={() => setView("script")}>
            Script
          </button>
          <button type="button" className={tabClass(view === "title")} onClick={() => setView("title")}>
            Title page
          </button>
        </nav>
      </header>

      {/* The editor stays mounted while the title page is open, so its
          text and undo history are kept. */}
      <div hidden={view !== "script"}>
        <ScriptEditor initialElements={elements} />
      </div>
      {view === "title" ? <TitlePageEditor value={titlePage} onChange={setTitlePage} /> : null}

      {isSpeedTest ? <KeystrokeMeter elementCount={elements.length} /> : null}
      {isSpeedTest ? null : <FileLab />}
      {isSpeedTest ? null : <TokenPreview />}
    </main>
  );
}
