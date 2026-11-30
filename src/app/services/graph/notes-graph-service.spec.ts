import { TestBed } from '@angular/core/testing';

import { NotesGraphService } from '../notes-graph-service';

describe('NotesGraphService', () => {
  let service: NotesGraphService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(NotesGraphService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });
});
