export type PersistenceStatus = "persisted" | "not-persisted" | "unsupported";

// Asking the browser to keep our storage makes it much less likely to be
// cleared when the disk fills up. It is never a guarantee, which is why the
// file on disk stays the source of truth.
export async function requestPersistentStorage(): Promise<PersistenceStatus> {
  if (typeof navigator === "undefined" || !navigator.storage?.persist) return "unsupported";
  try {
    return (await navigator.storage.persist()) ? "persisted" : "not-persisted";
  } catch {
    return "not-persisted";
  }
}