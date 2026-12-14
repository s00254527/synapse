import { HttpClient } from '@angular/common/http';
import { DestroyRef, Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { GraphData,GraphLink,GraphNode } from '../../model/graphModel';
import { NoteModel } from '../../model/noteModel';

@Injectable({ providedIn: 'root' })
export class NotesGraphService {
  private http = inject(HttpClient);

  /** Calls your "get all notes" endpoint and maps it to nodes + links. */
  getGraph(vaultId?: number): Observable<GraphData> {
    return this.http
      .get<NoteModel[]>('/api/notes') // <- change to your real endpoint
      .pipe(map((notes) => this.toGraph(notes, vaultId)));
  }

  private toGraph(allNotes: NoteModel[], vaultId?: number): GraphData {
    // Ignore soft-deleted notes, and only keep the current vault if one is given
    const notes = allNotes.filter(
      (n) => !n.isDeleted && (vaultId === undefined || n.vaultId === vaultId),
    );

    const ids = new Set(notes.map((n) => n.noteId));
    const idByTitle = new Map(notes.map((n) => [n.title.toLowerCase().trim(), n.noteId]));

    const links: GraphLink[] = [];
    const seen = new Set<string>();

    for (const note of notes) {
      // 1) the optional `links` array (each entry is matched as a note title, or a noteId as text)
      // 2) any [[wikilinks]] found in the content
      const refs = [...(note.links ?? []), ...this.parseWikiLinks(note.content ?? '')];

      for (const ref of refs) {
        const target = this.resolve(ref, idByTitle, ids);
        if (target === undefined || target === note.noteId) continue; // dangling or self-link

        const key = [note.noteId, target].sort((a, b) => a - b).join('|'); // dedupe A->B and B->A
        if (seen.has(key)) continue;
        seen.add(key);
        links.push({ source: String(note.noteId), target: String(target) });
      }
    }

    const degree = new Map<number, number>();
    for (const l of links) {
      const sourceId = typeof l.source === 'string' ? Number(l.source) : l.source.noteId;
      const targetId = typeof l.target === 'string' ? Number(l.target) : l.target.noteId;
      degree.set(sourceId, (degree.get(sourceId) ?? 0) + 1);
      degree.set(targetId, (degree.get(targetId) ?? 0) + 1);
    }

    const nodes: GraphNode[] = notes.map((n) => ({
      noteId: n.noteId,
      title: n.title,
      degree: degree.get(n.noteId) ?? 0,
    }));

    return { nodes, links };
  }

  /** Turns a link reference into a noteId: tries title first, then a numeric id. */
  private resolve(
    ref: string,
    idByTitle: Map<string, number>,
    ids: Set<number>,
  ): number | undefined {
    const byTitle = idByTitle.get(ref.toLowerCase().trim());
    if (byTitle !== undefined) return byTitle;

    const asNumber = Number(ref);
    return Number.isInteger(asNumber) && ids.has(asNumber) ? asNumber : undefined;
  }
  //this is the parsing for the wikilinks.

  private parseWikiLinks(content: string): string[] {
    const out: string[] = [];
    // [[Title]] or [[Title|alias]] or [[Title#heading]]
    for (const m of content.matchAll(/\[\[([^\]|#]+)(?:[|#][^\]]*)?\]\]/g)) {
      out.push(m[1].trim());
    }
    return out;
  }

   async takeUntilDestroyed(destroyed:DestroyRef): DestroyRef{
     const destoryedNode = destroyed;
     if(destoryedNode === null){
      return destoryedNode;
     }
     return destoryedNode;
  }
}

