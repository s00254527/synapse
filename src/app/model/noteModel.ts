//this is for d3 to see the note model with 'simulating the links'
import type { SimulationLinkDatum,SimulationNodeDatum } from "d3-force";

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

//this is michaels edits for the node graph view
export interface GraphNode extends SimulationNodeDatum{
  noteId:number;
  title:string;
  degree:number; //number of connections used for node size 
}

//this si for the linking 
export interface GraphLink extends SimulationLinkDatum<GraphNode>{
  source:string | GraphNode;
  target:string | GraphNode;

}
//this is the string of graph data 
export interface GraphData{
  nodes:GraphNode[];
  links:GraphLink[];
}