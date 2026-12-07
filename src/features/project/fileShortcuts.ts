export type FileCommand = "save" | "save-as" | "open";

type KeyLike = Pick<KeyboardEvent, "code" | "ctrlKey" | "metaKey" | "shiftKey" | "altKey">;

// Ctrl on Windows, Cmd on a Mac. The physical key is used rather than the
// letter, so the shortcuts also work with a Malayalam, Tamil or Hindi keyboard.
export function fileCommandFor(event: KeyLike): FileCommand | null {
  if (!(event.ctrlKey || event.metaKey) || event.altKey) return null;
  if (event.code === "KeyS") return event.shiftKey ? "save-as" : "save";
  if (event.code === "KeyO" && !event.shiftKey) return "open";
  return null;
}
