import type { LibraryItem } from "./types.ts";

export interface LibraryDraft {
  notes: string;
  folder: string;
}

const DEFAULT_FOLDER = "默认文献夹";

/**
 * Notes and folder names typed but not saved, by item id. Kept outside the
 * page, so picking another item or leaving the library does not drop them.
 */
const drafts = new Map<string, LibraryDraft>();

const savedDraft = (item: LibraryItem): LibraryDraft => ({
  notes: item.aiNotes || "",
  folder: item.folder || DEFAULT_FOLDER,
});

export const readDraft = (item: LibraryItem | null): LibraryDraft =>
  item ? (drafts.get(item.id) ?? savedDraft(item)) : { notes: "", folder: DEFAULT_FOLDER };

export function keepDraft(item: LibraryItem, draft: LibraryDraft): void {
  const saved = savedDraft(item);
  if (draft.notes === saved.notes && draft.folder === saved.folder) drafts.delete(item.id);
  else drafts.set(item.id, draft);
}

/** After a save: text typed while it was on its way is still a draft. */
export function dropDraft(id: string, saved?: LibraryDraft): void {
  if (!saved || drafts.get(id) === saved) drafts.delete(id);
}

export const hasDraft = (id: string): boolean => drafts.has(id);
export const hasLibraryDrafts = (): boolean => drafts.size > 0;
