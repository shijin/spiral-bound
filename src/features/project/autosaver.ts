// Decides when to save. The first change starts a short timer; changes
// made while it runs are picked up by the same save, so at most about one
// second of typing is ever unsaved. Saves never overlap: a change during a
// save schedules one more.

export class Autosaver {
  private timer: ReturnType<typeof setTimeout> | undefined;
  private dirty = false;
  private saving: Promise<void> | null = null;
  private readonly save: () => Promise<void>;
  private readonly delayMs: number;

  constructor(save: () => Promise<void>, delayMs = 1000) {
    this.save = save;
    this.delayMs = delayMs;
  }

  /** Call on every change. Cheap: it only starts a timer. */
  changed(): void {
    this.dirty = true;
    if (this.timer === undefined) this.timer = setTimeout(() => void this.run(), this.delayMs);
  }

  /** Save now if anything is waiting, for example when the tab is hidden. */
  async flush(): Promise<void> {
    clearTimeout(this.timer);
    this.timer = undefined;
    if (this.saving) await this.saving;
    if (this.dirty) await this.run();
  }

  dispose(): void {
    clearTimeout(this.timer);
    this.timer = undefined;
  }

  private async run(): Promise<void> {
    this.timer = undefined;
    if (this.saving) {
      // Try again once the current save is done.
      await this.saving;
      if (this.dirty && this.timer === undefined) this.timer = setTimeout(() => void this.run(), this.delayMs);
      return;
    }
    this.dirty = false;
    this.saving = this.save().finally(() => {
      this.saving = null;
    });
    await this.saving;
  }
}
