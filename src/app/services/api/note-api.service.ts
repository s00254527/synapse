import { Injectable, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { NoteModel as ApiNote } from '../../model/noteModel';

@Injectable({
  providedIn: 'root'
})
export class NoteApiService {
  private http = inject(HttpClient);
  //private base = '/api/notes'; // <- change to your API

  private base = 'http://34.240.140.12:5000/api/Notes'; //hosted api ec2

  //the list of notes the dropdown shows
  notes = signal<ApiNote[]>([]);

  //get all notes from the api and update the list
  loadNotes() {
    this.getAll().subscribe({
      next: notes => this.notes.set(notes),
      error: e => console.error('Could not load notes', e)
    });
  }

  //getting the id of the doc that we pull into a new route.
  get(id: number) {
    return this.http.get<ApiNote>(`${this.base}/${id}`);
    // if your API returns NoteModel: .pipe(map(n => ({ id: n.id, title: n.Title, content: n.Contenet })))
  }

  // get all notes
  getAll() {
    return this.http.get<ApiNote[]>(this.base);
  }

//saving the text doc - codemirrior for the applicaiton
  save(id: number, title: string, content: string, keys: string | null) {
    return this.http.put<void>(`${this.base}/${id}`, {
      title,
      content,
      keys
    });
  }
  
  // create
  create(title: string) {
    return this.http.post<ApiNote>(this.base, {
      vaultId: 1,
      title,
      content: '',
      keys: null //currently in the api, i have keys as a nullable type so we have the option to not link notes if needs
      //post prototype, i (zac) plan to use keys to aid in creation of graph view and relationships between notes
    });
  }

// delete
delete(id: number) {
  return this.http.delete<void>(`${this.base}/${id}`);
}


}
