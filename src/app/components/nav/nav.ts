import { Component, inject, signal } from '@angular/core';
import { Router, NavigationEnd } from '@angular/router';
import { filter } from 'rxjs';
import { MatToolbarModule } from '@angular/material/toolbar';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatSelectModule } from '@angular/material/select';
import { MatButtonModule } from '@angular/material/button';
import { MatMenuModule } from '@angular/material/menu';
import { MatInputModule } from '@angular/material/input';
import { User } from '../../services/user/user';
import { NoteApiService } from '../../services/api/note-api.service';
import { NoteModel } from '../../model/noteModel';

@Component({
  selector: 'app-nav',
  imports: [MatToolbarModule, MatFormFieldModule, MatSelectModule, MatButtonModule, MatMenuModule, MatInputModule],
  templateUrl: './nav.html'
})
export class Nav {
  private router = inject(Router);
  api = inject(NoteApiService)
  users = inject(User);




  //keeps the dropdown in sync with the url (e.g. after clicking a [[link]])
  current = signal<number | null>(null);

  constructor() {
    this.router.events
      .pipe(filter(e => e instanceof NavigationEnd))
      .subscribe(() => {
        const match = this.router.url.match(/\/note\/(\d+)/);
        this.current.set(match ? Number(match[1]) : null);
      });
  
    this.api.loadNotes();
  }

  open(id: number) {
    this.router.navigate(['/note', id]);
  }

  //rename the selected note, keeping its content the same
  rename(title: string) {
    const id = this.current();
    if (!id) return;
    this.api.get(id).subscribe(note => {
      this.api.save(id, title, note.content ?? '', note.keys ?? null)
        .subscribe(() => this.api.loadNotes());
    });
  }

  //delete
  delete(id: number | null) {
    if (!id) return;
    if (!confirm('Are you sure you want to delete this note?')) return;
    this.api.delete(id).subscribe({
      next: () => {
        //get the updated list, then move to a note that still exists
        this.api.getAll().subscribe(notes => {
          this.api.notes.set(notes);
          if (notes.length > 0) {
            this.router.navigate(['/note', notes[0].noteId]);
          } else {
            //no notes left so make a blank one
            this.api.create('Untitled').subscribe(note => {
              this.api.loadNotes();
              this.router.navigate(['/note', note.noteId]);
            });
          }
        });
      },
      error: e => console.error('Delete failed', e)
    });
  }
}