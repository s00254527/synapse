export interface NoteModel {
  noteId: number;
  vaultId: number;
  folderId?: number | null;
  title: string;
  content: string | null;
  createdAt?: string | null;
  updatedAt?: string | null;
  isDeleted?: boolean | null;
  keys?: string | null;
}
//updated to match api & sql note model