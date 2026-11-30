import { Component,ElementRef,ViewChild,AfterViewInit,OnDestroy,NgZone,inject,effect,untracked } from '@angular/core';
import { Router } from '@angular/router';
//this is the graph view, using d3 force 
import {D3DragEvent,drag} from 'd3-drag';
import {Simulation,forceCollide,forceLink,forceManyBody,forceSimulation,forceX,forceY} from 'd3-force';
import {pointer,select} from 'd3-selection';
import {D3ZoomEvent,ZoomBehavior,ZoomTransform,zoom,zoomIdentity} from  'd3-zoom';
import { NotesGraphService } from '../../services/graph/notes-graph-service';
import { GraphData,GraphLink,GraphNode } from '../../model/graphModel';


@Component({
  selector: 'app-graph-view',
  standalone: true,
  imports: [],
  templateUrl: './graph-view.component.html',
  styleUrl: './graph-view.component.css'
})
export class GraphViewComponent {

}
