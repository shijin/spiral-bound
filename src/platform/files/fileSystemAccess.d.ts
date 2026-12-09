// The File System Access pickers exist only in Chromium browsers and are not in
// TypeScript's standard DOM types yet, so the small part we use is declared
// here. Everything is optional so code must check before using it.
interface FilePickerAcceptType {
  description?: string;
  accept: Record<string, string[]>;
}

interface Window {
  showSaveFilePicker?: (options?: { suggestedName?: string; types?: FilePickerAcceptType[] }) => Promise<FileSystemFileHandle>;
  showDirectoryPicker?: (options?: { id?: string; mode?: "read" | "readwrite" }) => Promise<FileSystemDirectoryHandle>;
  showOpenFilePicker?: (options?: { multiple?: boolean; types?: FilePickerAcceptType[] }) => Promise<FileSystemFileHandle[]>;
}

interface FileSystemHandle {
  queryPermission?: (descriptor?: { mode?: "read" | "readwrite" }) => Promise<PermissionState>;
  requestPermission?: (descriptor?: { mode?: "read" | "readwrite" }) => Promise<PermissionState>;
}