import type { PageSpecId } from "../../core/layout/pageSpec";
import type { ScreenplayElement } from "../../core/model/screenplay";
import type { LayoutRequest, LayoutResult } from "../../workers/layoutEngine";

export type LayoutOptions = {
  spec: PageSpecId;
  showMoreContinued: boolean;
  sceneNumbers: boolean;
};

// Talks to the layout worker. Only the newest request matters: while one
// is running, later ones replace each other and only the last is sent.
export class LayoutClient {
  private worker: Worker;
  private nextId = 1;
  private busy = false;
  private pending: LayoutRequest | null = null;
  private onResult: (result: LayoutResult) => void;

  constructor(onResult: (result: LayoutResult) => void) {
    this.onResult = onResult;
    this.worker = new Worker(new URL("../../workers/layout.worker.ts", import.meta.url), { type: "module" });
    this.worker.onmessage = (e: MessageEvent<LayoutResult>) => {
      this.busy = false;
      // A newer request is waiting, so this result is already out of date.
      if (this.pending) {
        this.send(this.pending);
        this.pending = null;
        return;
      }
      this.onResult(e.data);
    };
  }

  request(elements: ScreenplayElement[], options: LayoutOptions) {
    const req: LayoutRequest = { id: this.nextId++, elements, ...options };
    if (this.busy) this.pending = req;
    else this.send(req);
  }

  private send(req: LayoutRequest) {
    this.busy = true;
    this.worker.postMessage(req);
  }

  dispose() {
    this.worker.terminate();
  }
}
