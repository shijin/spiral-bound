export type LockResult =
  | { readonly kind: "acquired"; readonly release: () => void }
  | { readonly kind: "held-elsewhere" }
  | { readonly kind: "unsupported" };

// Two tabs editing the same project would silently overwrite each other's
// saves. A browser-wide lock per project means only one tab can edit it.
// The short wait covers a tab that is releasing the lock as this one asks,
// for example during a quick reload.
export function lockProject(projectId: string, waitMs = 500): Promise<LockResult> {
  if (typeof navigator === "undefined" || !navigator.locks) return Promise.resolve({ kind: "unsupported" });
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), waitMs);
  return new Promise((resolve) => {
    navigator.locks
      .request(`project:${projectId}`, { signal: controller.signal }, () => {
        clearTimeout(timer);
        // Keeping this promise open holds the lock until release() is called.
        return new Promise<void>((release) => resolve({ kind: "acquired", release }));
      })
      .catch(() => resolve({ kind: "held-elsewhere" }));
  });
}