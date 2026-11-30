import type { SimulationLinkDatum,SimulationNodeDatum } from "d3-force";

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