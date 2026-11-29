//so this is all of the angular imports that I need to get 
import { AfterViewInit,Component, ElementRef, NgZone, OnDestroy,viewChild,ViewChild,effect } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import {Subscription,firstValueFrom } from 'rxjs';

//now for the yjs imports 
import * as Y from 'yjs';
import { WebsocketProvider } from 'y-websocket';
import { yCollab, yUndoManagerKeymap } from 'y-codemirror.next';

//these are all of the code mirrior imports 
import { EditorState } from '@codemirror/state';
import { EditorView, drawSelection, highlightActiveLine, keymap, lineNumbers, placeholder} from '@codemirror/view';
import { defaultKeymap,indentWithTab} from '@codemirror/commands';
import { markdown,markdownLanguage} from '@codemirror/lang-markdown';
import { bracketMatching,indentOnInput,syntaxHighlighting } from '@codemirror/language';
import { autocompletion,closeBrackets,closeBracketsKeymap} from '@codemirror/autocomplete';

//these are the additional componets that I need to import 
import { livePreview,markDownStyle,wrapSelection } from '../additionalServices/livePreview/live-preview';
import { extractLinks,wikiCompletion,wikiLinks } from '../additionalServices/wikilinks/wikilinks';
import { NoteApiService } from '../../services/api/note-api.service';
import { NoteServiceService,WS_URL } from '../../services/notes/note-service.service';
import { User } from '../../services/user/user';
import { NoteModel } from '../../model/noteModel';

//fun fn after 'ms' of quiet flush() runs it now if pending 
//claude helped with this one 
function debounce(fn:()=>void,ms:number){
  let t:ReturnType<typeof setTimeout> | undefined;
  const d = () =>{
    clearTimeout(t);
    t = setTimeout(() => {t = undefined; fn();},ms);
  };
  d.flush = ()=> {if (t){clearTimeout(t);t=undefined; fn();}};
  return d;
}


@Component({
  selector: 'app-note-component',
  standalone: true,
  imports: [],
  templateUrl: './note-component.component.html',
  styleUrl: './note-component.component.css'
})

export class NoteComponentComponent implements AfterViewInit,OnDestroy{

@ViewChild('host', { static: true }) host!: ElementRef<HTMLDivElement>;

//importing the Ydoc, websocket provider, the codemirrior editor a, and allowing for 
//'flushing' of a document 
private ydoc?: Y.Doc;
private provider?:WebsocketProvider;
private view?:EditorView;
private sub?:Subscription;
private flushPending?:() => void;
//adding everything to this compoent that we need 
//being a new ngZone, the router, the notes service and the api serivce 
constructor(
  private zone:NgZone,
  private router:Router,
  private route:ActivatedRoute,
  private notes:NoteServiceService,
  private api:NoteApiService,
  private users:User
){
  //whenever the name and colour changes in the nav it updates for everyone else
  effect(() => {
    const u = this.users.user();
    this.provider?.awareness.setLocalStateField('user',{
      name: u.name,
      color: u.color,
      colorLight: u.color,
    });
  });
}

//this is the initialisaiton method to subscribe to the api 
ngAfterViewInit() {
  //the same component instance is resused when :id changes, so subscribe 
  this.sub = this.route.paramMap.subscribe(p=> this.mount(p.get('id')!));
}
//this is the destroy mehod 
  ngOnDestroy() {
    this.sub?.unsubscribe();
    this.teardown();
  }
  //this is to teardown the editor, when linking to a new one 
private teardown(){
  this.flushPending?.();//ensuring that you dont loose the last edits 
  this.flushPending = undefined;
  this.view?.destroy();
  this.ydoc?.destroy();
  this.view = this.provider = this.ydoc = undefined;
}
//getting the new editor, using teardown first to get rid of the old one 
private mount(id:string){
  this.teardown();

  //this is to keep codemirrior and yjs out of angualrs change detection
  this.zone.runOutsideAngular(() =>{
    const ydoc = new Y.Doc();
    const provider = new WebsocketProvider(WS_URL,`note-${id}`,ydoc);
    this.ydoc = ydoc;
    this.provider = provider;
//using codemirror in Ytext for realtime .md like code 
    const ytext = ydoc.getText('codemirror');
    const meta = ydoc.getMap('meta');

  //changes so it gets what the user has already selected for color and name
    const u = this.users.user();
    provider.awareness.setLocalStateField('user',{
      name: u.name,
      color: u.color,
      colorLight: u.color
    });

    //this is to load the apiu and seed the y doc once the room has synced
    //const note$ = firstValueFrom(this.api.get(id));

    //updated to use number instead of string to macth note model
    const note$ = firstValueFrom(this.api.get(Number(id))); 

    note$.catch(() => {}); //handled below; avoids early unhandled rejection
//this is for the syncing of the notes and content, so it can be synced but also
//pushed to the db.
  let loadedNote: NoteModel | undefined; //declared outside of async
    const onSync = async (synced:boolean) =>{
      if(!synced) return;
      provider.off('sync',onSync);
      try{
        const note = await note$;
        //if this document isint a y doc then return
        if(this.ydoc !== ydoc) return;
        //else await this notes indexed by id, title and contnetn 
        loadedNote = note; //load the note passed from the api to the comp

        //await this.notes.ensureIndexed({id,title:note.title,content:note.content});
        //passes note from api instead making new object
        await this.notes.ensureIndexed(note);
        if(this.ydoc !== ydoc) return;
         if (meta.get('seeded') || ytext.length > 0) return;  // if the room already has content 
         //using transact to insert the note and its content into the webpage.
         ydoc.transact(()=>{
          ytext.insert(0,note.content ?? ''); //updated to allow for empty string
          meta.set('seeded',true);
         },'seed');
      }catch(e){
        console.error('Failed to load note',e);
      }
    };
    provider.on('sync',onSync);

//save to the api + publish the links debounced etc 
   // ---- save to API + publish [[links]] (debounced) ----
   //this is the failures of the save, otherwise saving 
      /*const save = debounce(
        () => this.api.save(Number(id), note.title, ytext.toString(), note.keys ?? null
      ).subscribe({ error: e => console.error('Save failed', e) }),
        1500,
      );*/
      //updated method:
      // const save = debounce(() => {
      //   if (!loadedNote) return;
      //   this.api.save(Number(id), loadedNote.title, ytext.toString(),loadedNote.keys ?? null
      //   ).subscribe({
      //     error: e => console.error('Save failed', e)
      //   });
      // }, 1500);

// David here, had to change this slightly so it finds the new title and sends it separent from the rest of the note data.
      const save = debounce(() => {
        if (!loadedNote) return;
        const title = this.api.notes().find(n => n.noteId === Number(id))?.title ?? loadedNote.title; // this finds the title separetly from the rest of the note :)
        this.api.save(Number(id), title, ytext.toString(), loadedNote.keys ?? null
        ).subscribe({
          error: e => console.error('Save failed', e)
        });
      }, 1500);
//this is publishing the links, extracting the text and pushing it to the ytext
      const publishLinks = debounce(
        () => this.notes.setLinks(id, extractLinks(ytext.toString())),
        500,
      );

      this.flushPending = () => { save.flush(); publishLinks.flush(); };
      //observing lenghts and trying to save the edits based off of the seed
      ytext.observe((_event, tr) => {
        publishLinks();
        // save only our own edits (not remote ones, not the initial seed)
        if (tr.local && tr.origin !== 'seed') save();
      });

      //this is the editor section 
      const state = EditorState.create({
        doc: ytext.toString(),
        //the "extensions" are code mirrior features that are used 
        //like line numebrs, bold, headings and text 
        extensions: [
          lineNumbers(),
          drawSelection(),
          highlightActiveLine(),
          indentOnInput(),
          bracketMatching(),
          EditorView.lineWrapping,//this can be removed depending on the final look
          placeholder('start new note...'),
          //using markdown languag as a base for the text 
          markdown({ base: markdownLanguage }),
          syntaxHighlighting(markDownStyle),
          livePreview,

          //adding the async for the wikilinks inline with the text so it can iterate and work
          wikiLinks(async target => {
            try {
              //adding routing for the 'notes' that are connected to each of the links
              const targetId = await this.notes.openByTitle(target);
              this.zone.run(() => this.router.navigate(['/note', targetId]));
            } catch (e) {
              console.error('Could not open link', e);
            }
          }),
          closeBrackets(),
          //this is the autocompletion thats not nessesiarrily working 
          //from testing but its included. 
          autocompletion({ override: [wikiCompletion(() => this.notes.titles())] }),
          //this is the keymap to remove inside of 
          keymap.of([
            { key: 'Mod-b', run: view => !!wrapSelection('**')(view) },
            { key: 'Mod-i', run:view => !!wrapSelection('*')(view) },
            ...closeBracketsKeymap,
            ...yUndoManagerKeymap, // collaborative undo (only undoes YOUR changes)
            indentWithTab,
            ...defaultKeymap,
          ]),
          //making the provier 'aware ' of the suncing collab
          yCollab(ytext, provider.awareness),
        ],
      });
      //this is for the elemetns of parents and children inside of the text editor view
      //if you need an explination I will go into detial zac/david/corhy
      this.view = new EditorView({ state, parent: this.host.nativeElement });
  });
}

}
