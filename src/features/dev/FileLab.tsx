import { useState } from "react";
import { PRODUCT_NAME } from "../../config/product";
import { readProjectFile } from "../../core/format/read";
import { writeProjectFile, type ProjectContents } from "../../core/format/write";
import { makeSampleContents } from "../../core/testing/sampleProject";
import {
  chooseSaveTarget,
  openProjectFile,
  supportsFileSystemAccess,
  writeToTarget,
  type FileTarget,
} from "../../platform/files/files";

const buttonClass = "rounded-md border border-border-strong bg-bg px-3 py-1.5 text-label";

// A temporary panel for trying save and open by hand in each browser.
// It is removed once the real Studio has its own file menu.
export function FileLab() {
  const [contents, setContents] = useState<ProjectContents>(() => makeSampleContents());
  const [target, setTarget] = useState<FileTarget | null>(null);
  const [status, setStatus] = useState("Nothing saved yet.");

  async function save(chooseNew: boolean) {
    let current = target;
    if (!current || chooseNew) {
      const chosen = await chooseSaveTarget(contents.project.title);
      if (!chosen.ok) return setStatus(`Save: ${chosen.error.kind}`);
      current = chosen.value;
      setTarget(current);
    }
    const now = new Date().toISOString();
    const bytes = await writeProjectFile(contents, {
      savedAt: now,
      appVersion: "0.1.0",
      createdBy: { app: PRODUCT_NAME, appVersion: "0.1.0" },
    });
    const written = await writeToTarget(current, bytes);
    setStatus(written.ok ? `Saved ${current.name} at ${new Date(now).toLocaleTimeString()}` : `Save: ${written.error.kind}`);
  }

  async function open() {
    const opened = await openProjectFile();
    if (!opened.ok) return setStatus(`Open: ${opened.error.kind}`);
    const result = await readProjectFile(opened.value.bytes);
    if (!result.ok) return setStatus(`Open: ${result.error.kind}`);
    setContents(result.value.contents);
    setTarget(opened.value.target);
    const problems = result.value.problems.length === 0 ? "none" : result.value.problems.join(" ");
    setStatus(
      `Opened "${result.value.contents.project.title}" with ${result.value.contents.screenplay.elements.length} elements. Problems: ${problems}`,
    );
  }

  function rename(title: string) {
    setContents({ ...contents, project: { ...contents.project, title } });
  }

  return (
    <section className="rounded-lg border border-border-subtle bg-bg-elevated p-6">
      <h2 className="mb-1 text-h3">File lab</h2>
      <p className="mb-4 text-meta text-text-secondary">
        {supportsFileSystemAccess() ? "This browser saves directly to a file." : "This browser saves by downloading."}
      </p>
      <label className="mb-4 block text-label">
        Project title
        <input
          className="mt-1 block w-80 rounded-md border border-border-strong bg-bg px-2 py-1 text-body"
          value={contents.project.title}
          onChange={(event) => rename(event.target.value)}
        />
      </label>
      <div className="mb-4 flex flex-wrap gap-2">
        <button type="button" className={buttonClass} onClick={() => void save(true)}>Save as</button>
        <button type="button" className={buttonClass} onClick={() => void save(false)}>Save</button>
        <button type="button" className={buttonClass} onClick={() => void open()}>Open</button>
      </div>
      <p className="text-body">{status}</p>
    </section>
  );
}
