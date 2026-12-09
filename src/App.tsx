import { useMemo, useState, type KeyboardEvent } from "react";
import { PRODUCT_NAME } from "./config/product";
import { PAGE_LAYOUTS } from "./core/layout/pageSpec";
import { ScriptEditor, type ScriptOutline } from "./editor/ScriptEditor";
import { StructurePanel } from "./features/structure/StructurePanel";
import { SceneLabPanel } from "./features/sceneLab/SceneLabPanel";
import { castOfScene, sceneProgress } from "./features/sceneLab/sceneLab";
import { LabOverview } from "./features/sceneLab/LabOverview";
import { flaggedLinesByScene, overviewRows } from "./features/sceneLab/overview";
import { nameKey } from "./features/characters/characters";
import { LabIcon, ReviewIcon } from "./ui/icons";
import { Tip } from "./ui/Tip";
import { ACT_NAMES, actAt, actBands, percentAt, pinnedPercents, timelinePositions } from "./features/structure/tentPegs";
import { activeTemplate, templatesOnOffer } from "./features/structure/templates";
import { KeystrokeMeter } from "./features/dev/KeystrokeMeter";
import { CastView } from "./features/characters/CastView";
import { CharactersPanel } from "./features/characters/CharactersPanel";
import { RelationshipsPanel } from "./features/characters/RelationshipsPanel";
import { peopleOf } from "./features/characters/relationships";
import { StoryPanel } from "./features/story/StoryPanel";
import { daysLeft, mainDeadline } from "./features/story/clock";
import { dayLabel, dayOf, FLASHBACK_KEY, previousDay, TIME_KEY, timeLabel } from "./features/story/timeline";
import { castFromScript } from "./features/characters/characters";
import { GlossaryPanel, type TermRequest } from "./features/glossary/GlossaryPanel";
import { findTerm } from "./features/glossary/glossary";
import { useGlossary } from "./features/glossary/useGlossary";
import { NotebookPanel } from "./features/notebook/NotebookPanel";
import { elementText } from "./core/model/screenplay";
import { listScenes } from "./editor/scenes/sceneList";
import { DraftsPanel } from "./features/drafts/DraftsPanel";
import { ReviewPanel } from "./features/review/ReviewPanel";
import { CommentsPanel } from "./features/review/CommentsPanel";
import { useCommentCheck } from "./features/review/useCommentCheck";
import { UpdateReady } from "./platform/pwa/UpdateReady";
import { InstallSection, OtherCopyBanner } from "./platform/pwa/InstallHelp";
import { useInstall } from "./platform/pwa/useInstall";
import { noteFromComment, setResolved } from "./features/review/inbox";
import { ExportPdfButton } from "./features/export/ExportPdfButton";
import { usePdfExport } from "./features/export/usePdfExport";
import { useScriptExport } from "./features/export/useScriptExport";
import { makeDevProject } from "./features/project/devProject";
import { FileMenu, FileNotice, FileStatus } from "./features/project/FileMenu";
import { LockedBanner, NewerWorkPrompt } from "./features/project/SafetyBanners";
import { RestoredBanner, SaveStatus } from "./features/project/SaveStatus";
import { useProject } from "./features/project/useProject";
import { MyStories } from "./features/stories/MyStories";
import { BackupReminder, BackupSection } from "./features/backup/BackupSection";
import { useBackup } from "./features/backup/useBackup";
import { TitlePageEditor } from "./features/titlePage/TitlePageEditor";
import { SideRail, type View } from "./ui/SideRail";
import { useCentreOver } from "./ui/useCentreOver";
import { usePresence } from "./ui/usePresence";

// Temporary. Add ?long to the address to open the feature-length speed test
// script with the speed readout. The real app screens replace this later.
const isSpeedTest = new URLSearchParams(window.location.search).has("long");
const LAB_OPEN_KEY = "spiral-bound:scene-lab-open";
const COMMENTS_OPEN_KEY = "spiral-bound:comments-open";

export default function App() {
  const project = useProject({
    makeNew: () => makeDevProject(isSpeedTest ? "long" : "demo"),
    // The speed test always opens its own script.
    reopenLast: !isSpeedTest,
  });
  const [view, setView] = useState<View>("script");
  const glossary = useGlossary();
  const [glossaryOpen, setGlossaryOpen] = useState(false);
  const [termRequest, setTermRequest] = useState<TermRequest>(null);
  const backup = useBackup({
    saveNow: project.saveNow,
    openProjectId: project.state.status === "ready" ? project.state.contents.project.id : null,
  });
  const install = useInstall();
  const pdf = usePdfExport(project.snapshot);
  const scriptExport = useScriptExport(project.snapshot);
  // Places in the top bar and status bar that the script editor fills.
  const [toolbarSlot, setToolbarSlot] = useState<HTMLElement | null>(null);
  const [statusSlot, setStatusSlot] = useState<HTMLElement | null>(null);
  const [scenesSlot, setScenesSlot] = useState<HTMLElement | null>(null);
  // The toolbar sits over the centre of the page, not the centre of the window.
  const [bar, setBar] = useState<HTMLElement | null>(null);
  const [barLeft, setBarLeft] = useState<HTMLElement | null>(null);
  const [barRight, setBarRight] = useState<HTMLElement | null>(null);
  const [pageArea, setPageArea] = useState<HTMLElement | null>(null);
  const toolbarX = useCentreOver(bar, pageArea, toolbarSlot, barLeft, barRight);
  const glossaryPanel = usePresence(glossaryOpen);
  // The Scene Lab beside the page. Remembered, as writers tend to keep it open or closed.
  const [labOpen, setLabOpen] = useState(() => localStorage.getItem(LAB_OPEN_KEY) === "1");
  // Review comments beside the page. Only one side panel at a time, so the page keeps its room.
  const [commentsOpen, setCommentsOpen] = useState(
    () => localStorage.getItem(COMMENTS_OPEN_KEY) === "1" && localStorage.getItem(LAB_OPEN_KEY) !== "1",
  );
  const showLab = (open: boolean) => {
    localStorage.setItem(LAB_OPEN_KEY, open ? "1" : "0");
    setLabOpen(open);
    if (open) {
      localStorage.setItem(COMMENTS_OPEN_KEY, "0");
      setCommentsOpen(false);
    }
  };
  const showComments = (open: boolean) => {
    localStorage.setItem(COMMENTS_OPEN_KEY, open ? "1" : "0");
    setCommentsOpen(open);
    if (open) {
      localStorage.setItem(LAB_OPEN_KEY, "0");
      setLabOpen(false);
    }
  };
  const toggleLab = () => showLab(!labOpen);
  const openLab = () => showLab(true);
  const labPanel = usePresence(labOpen && view === "script");
  const commentsPanel = usePresence(commentsOpen && view === "script");
  const commentCheck = useCommentCheck({
    shares: project.shares,
    comments: project.reviewComments,
    updateShares: project.updateShares,
    updateComments: project.updateReviewComments,
  });
  // Lines with open review comments, highlighted on the page with a count.
  const commentCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const c of project.reviewComments) {
      if (!c.resolvedAt && c.elementId) counts.set(c.elementId, (counts.get(c.elementId) ?? 0) + 1);
    }
    return counts;
  }, [project.reviewComments]);
  const [focusLine, setFocusLine] = useState<{ elementId: string; count: number } | null>(null);
  // The scenes and pages as the editor last laid them out, for the Structure view.
  const [outline, setOutline] = useState<ScriptOutline | null>(null);
  const [jumpTo, setJumpTo] = useState<{ sceneId: string; count: number } | null>(null);

  if (project.state.status === "loading") {
    return <main className="p-4 text-body text-text-secondary">Opening…</main>;
  }
  const { contents, restoredFrom, openCount } = project.state;
  const title = project.titlePage.title?.trim() || contents.project.title || "Untitled";
  const details = [project.titlePage.draftLabel, PAGE_LAYOUTS[contents.project.settings.pageSpec].label]
    .filter(Boolean)
    .join(" · ");

  // The story's structure template: the mentor's from the glossary file, three act, or the writer's own.
  const templates = templatesOnOffer(glossary.glossary?.templates ?? []);
  const pegs = activeTemplate(templates, project.structureChoice).template.pegs;
  // Only the pegs of the template in use get a badge on their scene.
  const inTemplate = new Set(pegs.map((p) => p.name.trim().toLocaleLowerCase()));
  const pegBadges = new Map(
    project.pegNotes
      .filter((n) => n.sceneId && inTemplate.has(n.peg.trim().toLocaleLowerCase()))
      .map((n) => [n.sceneId!, n.peg] as const),
  );
  const showTerm = (term?: string) => {
    if (term) {
      const found = glossary.glossary ? findTerm(glossary.glossary.terms, term) : null;
      setTermRequest((r) => ({ term: found?.term ?? term, count: (r?.count ?? 0) + 1 }));
    }
    setGlossaryOpen(true);
  };
  const actLabel =
    pegs.length > 0 && outline && outline.totalPages > 0
      ? (() => {
          const at = percentAt(outline.currentPage, outline.totalPages);
          const pinned = pinnedPercents(
            pegs,
            project.pegNotes,
            (id) => outline.cards.find((c) => c.id === id)?.page,
            outline.totalPages,
          );
          return `${ACT_NAMES[actAt(at, actBands(pegs, timelinePositions(pegs, pinned)))]} · ${at}%`;
        })()
      : null;

  // Read from the script only while the Cast or Story view is showing.
  const castNow = view === "characters" || view === "story" ? castFromScript(project.snapshot()?.screenplay.elements ?? []) : [];
  const hasTerm = (term: string) => (glossary.glossary ? findTerm(glossary.glossary.terms, term) !== null : false);
  const labProgress = new Map([...project.sceneLab].map(([id, entry]) => [id, sceneProgress(entry).started] as const));
  const labScene = outline?.cards.find((c) => c.id === outline.currentSceneId) ?? null;
  const labEntry = labScene ? project.sceneLab.get(labScene.id) : undefined;
  const labProgressHere = sceneProgress(labEntry);
  const answersOf = (id: string) => project.sceneLab.get(id)?.answers;
  // The story day of the scene the cursor is in, as the writer set it.
  // Where the scene stands against each deadline, as plain facts. Not for a flashback.
  const flashbackHere = labEntry?.answers?.[FLASHBACK_KEY] === "yes";
  const clockFacts = flashbackHere
    ? []
    : project.deadlines.flatMap((d) => {
        const fact = daysLeft(dayOf(labEntry?.answers), d);
        return fact ? [{ id: d.id, what: d.what.trim() || "A deadline", fact }] : [];
      });
  const main = mainDeadline(project.deadlines);
  const mainLeft = main && !flashbackHere ? daysLeft(dayOf(labEntry?.answers), main) : null;
  const dayHere = labScene ? dayLabel({ day: dayOf(labEntry?.answers), time: timeLabel(labEntry?.answers?.[TIME_KEY]), flashback: labEntry?.answers?.[FLASHBACK_KEY] === "yes" }) : null;
  // Worked out only while the Scene Lab is showing.
  const labElements = labPanel.mounted ? (project.snapshot()?.screenplay.elements ?? []) : [];
  const labCast = labScene ? castOfScene(labElements, labScene.id, labEntry?.extraCast) : [];
  const everyone = labPanel.mounted
    ? [
        ...new Set([
          ...castFromScript(labElements).map((c) => c.key),
          ...project.characters.map((c) => nameKey(c.name)).filter(Boolean),
        ]),
      ].sort()
    : [];
  const profileOf = (name: string) => {
    const found = project.characters.find((c) => nameKey(c.name) === name);
    return found
      ? { name: found.name, ws: { wound: found.fields.wound, want: found.fields.want, worldview: found.fields.worldview } }
      : null;
  };

  // The overview of every scene, worked out only while it is showing.
  const labRows =
    view === "lab" && outline
      ? overviewRows(
          outline.cards,
          project.sceneLab,
          flaggedLinesByScene(project.snapshot()?.screenplay.elements ?? [], project.lineFlags),
        )
      : [];
  const openComments = project.reviewComments.filter((c) => !c.resolvedAt).length;
  // Line texts as they are now, worked out only while the comments panel is showing.
  const lineTexts = commentsPanel.mounted
    ? new Map((project.snapshot()?.screenplay.elements ?? []).map((e) => [e.id, elementText(e)] as const))
    : new Map<string, string>();
  const goToScene = (sceneId: string) => {
    setView("script");
    setJumpTo((j) => ({ sceneId, count: (j?.count ?? 0) + 1 }));
  };

  // Escape closes the side panel that has the keyboard, and puts the writer back on the page.
  const closePanelOnEscape = (event: KeyboardEvent) => {
    if (event.key !== "Escape" || !(event.target instanceof Element)) return;
    const panel = event.target.closest("aside")?.getAttribute("aria-label");
    if (panel === "Glossary") setGlossaryOpen(false);
    else if (panel === "Scene Lab") showLab(false);
    else if (panel === "Review comments") showComments(false);
    else return;
    event.preventDefault();
    if (view === "script") document.querySelector<HTMLElement>(".sp-page")?.focus();
  };

  const onFileCommand = (command: "save" | "save-as" | "open") => {
    if (command === "open") void project.openFile().then(() => setView("script"));
    else void project.saveToFile(command);
  };

  return (
    <div className="flex h-screen bg-bg text-text-primary" onKeyDown={closePanelOnEscape}>
      {/* The first thing Tab reaches, so keyboard users need not step through the whole rail. */}
      <a
        href="#main-content"
        className="sr-only z-50 rounded-lg bg-accent px-3 py-2 text-label font-semibold text-on-primary focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
        onClick={(e) => {
          e.preventDefault();
          const page = view === "script" ? document.querySelector<HTMLElement>(".sp-page") : null;
          (page ?? document.getElementById("main-content"))?.focus();
        }}
      >
        Skip to {view === "script" ? "the script" : "the main content"}
      </a>
      <UpdateReady saveNow={project.saveNow} />
      <SideRail
        view={view}
        onChange={setView}
        glossaryOpen={glossaryOpen}
        onToggleGlossary={() => setGlossaryOpen((o) => !o)}
        onInstall={install.install}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <header
          ref={setBar}
          className="relative z-10 flex h-14 shrink-0 items-center justify-between gap-4 border-b border-border-subtle bg-bg px-4"
        >
          <h1 className="sr-only">{PRODUCT_NAME}</h1>
          <div ref={setBarLeft} className="flex max-w-72 min-w-32 flex-col">
            <span className="truncate text-label font-semibold tracking-wide">{title}</span>
            <span className="truncate text-micro text-text-tertiary">{details}</span>
          </div>
          <div
            ref={setToolbarSlot}
            className={
              "absolute top-1/2 flex -translate-x-1/2 -translate-y-1/2 justify-center transition-[left,opacity] duration-300 ease-(--ease-out-soft) " +
              (toolbarX === null ? "opacity-0" : "opacity-100")
            }
            style={{ left: toolbarX ?? "50%" }}
          />
          <div ref={setBarRight} className="flex items-center gap-1.5">
            {view === "script" ? (
              <button
                type="button"
                aria-label="Scene Lab"
                aria-pressed={labOpen}
                onClick={toggleLab}
                className={
                  "group/tip relative mr-1 flex h-9 items-center gap-1.5 rounded-lg border px-2.5 text-label font-semibold transition-colors " +
                  (labOpen
                    ? "border-accent bg-accent-subtle text-accent"
                    : "border-border-subtle text-text-secondary hover:border-border-strong hover:text-text-primary")
                }
              >
                <LabIcon />
                <span className="hidden xl:inline">Scene Lab</span>
                <Tip label="Think about this scene" align="end" />
              </button>
            ) : null}
            {view === "script" && (project.shares.length > 0 || project.reviewComments.length > 0) ? (
              <button
                type="button"
                aria-label="Review comments"
                aria-pressed={commentsOpen}
                onClick={() => showComments(!commentsOpen)}
                className={
                  "group/tip relative mr-1 flex h-9 items-center gap-1.5 rounded-lg border px-2.5 text-label font-semibold transition-colors " +
                  (commentsOpen
                    ? "border-accent bg-accent-subtle text-accent"
                    : "border-border-subtle text-text-secondary hover:border-border-strong hover:text-text-primary")
                }
              >
                <ReviewIcon />
                {openComments > 0 ? (
                  <span data-testid="open-comments" className="rounded-full bg-accent px-1.5 text-micro font-bold text-on-primary">
                    {openComments}
                  </span>
                ) : null}
                <Tip label="Comments from your reviewers" align="end" />
              </button>
            ) : null}
            <FileMenu file={project.file} onCommand={onFileCommand} />
            <ExportPdfButton
              busy={pdf.busy}
              onExport={() => void pdf.exportPdf()}
              onExportScript={(format) => void scriptExport.exportScript(format)}
            />
          </div>
        </header>

        {project.newerWork ? <NewerWorkPrompt question={project.newerWork} onChoose={project.chooseNewerWork} /> : null}
        {project.readOnly ? <LockedBanner onRetry={project.retryLock} /> : null}
        {pdf.error ? <FileNotice message={pdf.error} onDismiss={pdf.dismissError} /> : null}
        {scriptExport.error ? <FileNotice message={scriptExport.error} onDismiss={scriptExport.dismissError} /> : null}
        {project.notice ? <FileNotice message={project.notice} onDismiss={project.dismissNotice} /> : null}
        {backup.message ? <FileNotice message={backup.message} onDismiss={backup.dismissMessage} /> : null}
        <OtherCopyBanner install={install} onBackUp={() => void backup.downloadAll()} />
        <BackupReminder backup={backup} onOpenBackups={() => setView("stories")} />
        {restoredFrom ? <RestoredBanner from={restoredFrom} onDismiss={project.dismissRestored} /> : null}

        <div className="flex min-h-0 flex-1">
          {/* The scene cards, filled by the script editor. */}
          <div ref={setScenesSlot} hidden={view !== "script"} className="shrink-0" />
          <main id="main-content" tabIndex={-1} ref={setPageArea} className="min-h-0 min-w-0 flex-1 overflow-auto bg-desk outline-none">
            {/* The editor stays mounted while other views are open, so its
                text and undo history are kept. */}
            <div hidden={view !== "script"} className="animate-view-in">
              {/* A new key when another file is opened, so the editor starts fresh with its text. */}
              <ScriptEditor
                key={`${contents.project.id}-${openCount}`}
                pageSpec={contents.project.settings.pageSpec}
                autoFocus={openCount > 0}
              readOnly={project.readOnly}
                initialElements={contents.screenplay.elements}
                onDocChange={project.onDocChange}
                toolbarTarget={view === "script" ? toolbarSlot : null}
                statusTarget={view === "script" ? statusSlot : null}
                scenesTarget={scenesSlot}
                sceneNumbers={contents.project.settings.sceneNumbers}
                sceneMeta={project.sceneMeta}
                onSceneMetaChange={project.setSceneMeta}
                onSceneNumbersChange={project.setSceneNumbers}
                sequences={project.sequences}
                onSequencesChange={project.setSequences}
                pegBadges={pegBadges}
                labProgress={labProgress}
                lineFlags={project.lineFlags}
                commentCounts={commentCounts}
                onOpenLineComments={(elementId) => {
                  showComments(true);
                  setFocusLine((f) => ({ elementId, count: (f?.count ?? 0) + 1 }));
                }}
                onOutline={setOutline}
                jumpTo={jumpTo}
              />
            </div>
            <div key={view} hidden={view === "script"} className="animate-view-in">
            {view === "structure" ? (
              <StructurePanel
                templates={templates}
                hasMentorTemplates={(glossary.glossary?.templates?.length ?? 0) > 0}
                choice={project.structureChoice}
                onChoiceChange={project.setStructureChoice}
                notes={project.pegNotes}
                outline={outline}
                readOnly={project.readOnly}
                onChange={project.changePeg}
                onGoToScene={goToScene}
                onOpenGlossary={showTerm}
                hasTerm={(term) => (glossary.glossary ? findTerm(glossary.glossary.terms, term) !== null : false)}
              />
            ) : null}
            {view === "story" ? (
              <StoryPanel
                theme={project.theme}
                people={peopleOf(castNow, project.characters)}
                cards={outline?.cards ?? null}
                answersOf={answersOf}
                readOnly={project.readOnly}
                onThemeChange={project.changeTheme}
                onOpenScene={(sceneId) => {
                  openLab();
                  goToScene(sceneId);
                }}
                onOpenGlossary={showTerm}
                hasTerm={hasTerm}
                deadlines={project.deadlines}
                clock={project.clock}
                onDeadlinesChange={project.setDeadlines}
                onEscalationChange={project.setEscalation}
              />
            ) : null}
            {view === "lab" ? (
              <LabOverview
                cards={outline?.cards ?? null}
                rows={labRows}
                onOpenScene={(sceneId) => {
                  openLab();
                  goToScene(sceneId);
                }}
              />
            ) : null}
            {view === "characters" ? (
              <CastView
                relationshipCount={project.relationships.length}
                characters={
                  <CharactersPanel
                    characters={project.characters}
                    cast={castNow}
                    readOnly={project.readOnly}
                    onChange={project.setCharacters}
                    explain={{
                      has: (term) => (glossary.glossary ? findTerm(glossary.glossary.terms, term) !== null : false),
                      show: showTerm,
                    }}
                  />
                }
                relationships={
                  <RelationshipsPanel
                    relationships={project.relationships}
                    people={peopleOf(castNow, project.characters)}
                    cards={outline?.cards ?? []}
                    readOnly={project.readOnly}
                    onChange={project.setRelationships}
                  />
                }
              />
            ) : null}
            {view === "notes" ? (
              <NotebookPanel
                notes={project.notes}
                readOnly={project.readOnly}
                onChange={project.setNotes}
                targets={{
                  characters: project.characters.map((c) => ({ id: c.id, name: c.name })),
                  sequences: project.sequences.map((s) => ({ id: s.id, name: s.name })),
                  scenes: listScenes(
                    (project.snapshot()?.screenplay.elements ?? []).map((e) => ({
                      id: e.id,
                      type: e.type,
                      sceneNumber: e.sceneNumber ?? null,
                      text: elementText(e),
                    })),
                  ).map((card) => ({ id: card.id, label: `${card.number}. ${card.heading}` })),
                }}
              />
            ) : null}
            {view === "title" ? <TitlePageEditor value={project.titlePage} onChange={project.setTitlePage} /> : null}
            {view === "stories" ? (
              <MyStories
                // A new key after a restore, so the list is read again.
                key={backup.restoreCount}
                currentProjectId={contents.project.id}
                busy={project.file.busy}
                loadRecent={project.recentProjects}
                onCreate={(newTitle, pageSpec) =>
                  void project.createProject({ title: newTitle, pageSpec }).then(() => setView("script"))
                }
                onOpenRecent={(id) => void project.openStored(id).then(() => setView("script"))}
                onOpenFile={() => onFileCommand("open")}
                onImport={(picked) => void project.importScript(picked).then(() => setView("script"))}
                onRename={project.renameStory}
                onDuplicate={project.duplicateStory}
                onRemove={project.removeStory}
                backups={<BackupSection backup={backup} />}
                install={<InstallSection install={install} />}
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
            {view === "review" ? (
              <ReviewPanel
                shares={project.shares}
                onSharesChange={project.updateShares}
                screenplayNow={() => project.snapshot()?.screenplay ?? null}
                cards={outline?.cards ?? null}
                currentSceneId={outline?.currentSceneId ?? null}
                fallbackTitle={title}
                readOnly={project.readOnly}
                comments={project.reviewComments}
                check={commentCheck}
              />
            ) : null}
            </div>
            {isSpeedTest ? <KeystrokeMeter elementCount={contents.screenplay.elements.length} /> : null}
          </main>
          {labPanel.mounted ? (
            <SceneLabPanel
              leaving={labPanel.leaving}
              scene={labScene}
              entry={labEntry}
              previousDay={labScene && outline ? previousDay(outline.cards, labScene.id, answersOf) : null}
              clockFacts={clockFacts}
              readOnly={project.readOnly}
              onChange={project.changeLabAnswer}
              momentum={{
                cast: labCast,
                everyone,
                profileOf,
                onChange: project.changeMomentumAnswer,
                onExtra: project.setSceneExtra,
              }}
              onClose={toggleLab}
              onOpenGlossary={showTerm}
              hasTerm={hasTerm}
              line={outline?.currentLine ?? null}
              lineFlags={outline?.currentLine ? (project.lineFlags.get(outline.currentLine.id) ?? []) : []}
              onFlag={project.flagLine}
            />
          ) : null}
          {commentsPanel.mounted ? (
            <CommentsPanel
              leaving={commentsPanel.leaving}
              scene={labScene}
              cards={outline?.cards ?? []}
              comments={project.reviewComments}
              textOf={(id) => lineTexts.get(id)}
              check={commentCheck}
              readOnly={project.readOnly}
              onResolve={(c, resolved) =>
                project.updateReviewComments((current) => setResolved(current, c.id, c.shareId, resolved, new Date().toISOString()))
              }
              onSaveToNotebook={(c) => project.setNotes([...project.notes, noteFromComment(c, new Date().toISOString())])}
              onGoToScene={goToScene}
              focusLine={focusLine}
              onClose={() => showComments(false)}
            />
          ) : null}
          {glossaryPanel.mounted ? (
            <GlossaryPanel
              leaving={glossaryPanel.leaving}
              state={glossary.state}
              request={termRequest}
              onLoad={(file) => void glossary.load(file)}
              onRemove={() => void glossary.remove()}
              onClose={() => setGlossaryOpen(false)}
            />
          ) : null}
        </div>

        <footer className="flex h-8 shrink-0 items-center gap-5 border-t border-border-subtle bg-bg px-4 text-caption text-text-secondary">
          <div ref={setStatusSlot} className="flex items-center gap-5" />
          {actLabel && view === "script" ? <span data-testid="act-status">{actLabel}</span> : null}
          {dayHere && view === "script" ? (
            <span data-testid="day-status">{[dayHere, mainLeft].filter(Boolean).join(" · ")}</span>
          ) : null}
          {labScene && view === "script" ? (
            <span>
              Scene Lab: {labProgressHere.count} of {labProgressHere.total}
            </span>
          ) : null}
          {openComments > 0 && view === "script" ? (
            <span>
              {openComments} open review {openComments === 1 ? "comment" : "comments"}
            </span>
          ) : null}
          <FileStatus file={project.file} />
          <SaveStatus save={project.save} />
          <span className="ml-auto hidden lg:inline">Tab: next element · Enter: new line · Alt+1 to 7: element</span>
        </footer>
      </div>
    </div>
  );
}
