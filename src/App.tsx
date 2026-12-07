import { useState } from "react";
import { PRODUCT_NAME } from "./config/product";
import { ScriptEditor } from "./editor/ScriptEditor";
import { KeystrokeMeter } from "./features/dev/KeystrokeMeter";
import { makeDevProject } from "./features/project/devProject";
import { FileMenu, FileNotice } from "./features/project/FileMenu";
import { ExportPdfButton } from "./features/export/ExportPdfButton";
import { usePdfExport } from "./features/export/usePdfExport";
import { RestoredBanner, SaveStatus } from "./features/project/SaveStatus";
import { useProject } from "./features/project/useProject";
import { TitlePageEditor } from "./features/titlePage/TitlePageEditor";
import { DraftsPanel } from "./features/drafts/DraftsPanel";
import { MyStories } from "./features/stories/MyStories";
import { ThemeToggle } from "./ui/ThemeToggle";

// Temporary. Add ?long to the address to open the feature-length speed test
// script with the speed readout. The real app screens replace this later.
const isSpeedTest = new URLSearchParams(window.location.search).has("long");

type View = "stories" | "script" | "title" | "drafts";

const tabClass = (active: boolean) =>
  "rounded-md px-3 py-1.5 text-label " +
  (active ? "bg-accent text-bg" : "text-text-secondary hover:text-text-primary");

export default function App() {
  const project = useProject({
    makeNew: () => makeDevProject(isSpeedTest ? "long" : "demo"),
    // The speed test always opens its own script.
    reopenLast: !isSpeedTest,
  });
  const [view, setView] = useState<View>("script");
  const pdf = usePdfExport(project.snapshot);

  if (project.state.status === "loading") {
    return <main className="p-4 text-body text-text-secondary">Opening…</main>;
  }
  const { contents, restoredFrom, openCount } = project.state;

  const onFileCommand = (command: "save" | "save-as" | "open") => {
    if (command === "open") void project.openFile().then(() => setView("script"));
    else void project.saveToFile(command);
  };

  return (
    <main className="min-h-screen bg-bg text-text-primary">
      <header className="flex items-center gap-4 p-4">
        <h1 className="text-h2">{PRODUCT_NAME}</h1>
        <nav className="flex gap-1" aria-label="Views">
          <button type="button" className={tabClass(view === "stories")} onClick={() => setView("stories")}>
            My Stories
          </button>
          <button type="button" className={tabClass(view === "script")} onClick={() => setView("script")}>
            Script
          </button>
          <button type="button" className={tabClass(view === "title")} onClick={() => setView("title")}>
            Title page
          </button>
          <button type="button" className={tabClass(view === "drafts")} onClick={() => setView("drafts")}>
            Drafts
          </button>
        </nav>
        <FileMenu file={project.file} onCommand={onFileCommand} />
        <ExportPdfButton busy={pdf.busy} onExport={() => void pdf.exportPdf()} />
        <div className="ml-auto flex items-center gap-3">
          <SaveStatus save={project.save} />
          <ThemeToggle />
        </div>
      </header>

      {pdf.error ? <FileNotice message={pdf.error} onDismiss={pdf.dismissError} /> : null}
      {project.notice ? <FileNotice message={project.notice} onDismiss={project.dismissNotice} /> : null}
      {restoredFrom ? <RestoredBanner from={restoredFrom} onDismiss={project.dismissRestored} /> : null}

      {/* The editor stays mounted while the title page is open, so its
          text and undo history are kept. */}
      <div hidden={view !== "script"}>
        {/* A new key when another file is opened, so the editor starts fresh with its text. */}
        <ScriptEditor
          key={`${contents.project.id}-${openCount}`}
          pageSpec={contents.project.settings.pageSpec}
          autoFocus={openCount > 0}
          initialElements={contents.screenplay.elements}
          onDocChange={project.onDocChange}
        />
      </div>
      {view === "title" ? <TitlePageEditor value={project.titlePage} onChange={project.setTitlePage} /> : null}
      {view === "stories" ? (
        <MyStories
          currentProjectId={contents.project.id}
          busy={project.file.busy}
          loadRecent={project.recentProjects}
          onCreate={(title, pageSpec) => void project.createProject({ title, pageSpec }).then(() => setView("script"))}
          onOpenRecent={(id) => void project.openStored(id).then(() => setView("script"))}
          onOpenFile={() => onFileCommand("open")}
        />
      ) : null}
      {view === "drafts" ? (
        <DraftsPanel
          revisions={project.revisions}
          busy={project.file.busy}
          onSaveNamed={(name) => void project.saveNamedDraft(name)}
          onRename={project.renameDraft}
          onRestore={(id) => {
            void project.restoreDraft(id).then(() => setView("script"));
          }}
          screenplayOf={project.draftScreenplay}
        />
      ) : null}

      {isSpeedTest ? <KeystrokeMeter elementCount={contents.screenplay.elements.length} /> : null}
    </main>
  );
}
