import { Component,ElementRef,ViewChild,AfterViewInit,OnDestroy,NgZone,inject,effect,untracked, Input, Output, EventEmitter, DestroyRef } from '@angular/core';
import { Router } from '@angular/router';
//this is the graph view, using d3 force 
import {D3DragEvent,drag} from 'd3-drag';
import {Simulation,forceCollide,forceLink,forceManyBody,forceSimulation,forceX,forceY} from 'd3-force';
import {pointer,select} from 'd3-selection';
import {D3ZoomEvent,ZoomBehavior,ZoomTransform,zoom,zoomIdentity} from  'd3-zoom';
import { NotesGraphService } from '../../services/graph/notes-graph-service';
import { GraphData,GraphLink,GraphNode } from '../../model/graphModel';
import { takeUntil } from 'rxjs';


@Component({
  selector: 'app-graph-view',
  standalone: true,
  imports: [],
  templateUrl: './graph-view.component.html',
  styleUrl: './graph-view.component.css'
})
export class GraphViewComponent {
  @ViewChild('canvas', { static: true }) canvasRef!: ElementRef<HTMLCanvasElement>;
  /** Optional: only show notes from this vault. */
  @Input() vaultId?: number;
  /** Emits the clicked node; node.id is the noteId. */
  @Output() nodeClick = new EventEmitter<GraphNode>();

  private graphService = inject(NotesGraphService);
  private zone = inject(NgZone);
  private destroyRef = inject(DestroyRef);

  private ctx!: CanvasRenderingContext2D;
  private sim?: Simulation<GraphNode, GraphLink>;
  private zoomBehavior?: ZoomBehavior<HTMLCanvasElement, unknown>;
  private resizeObserver?: ResizeObserver;

  private nodes: GraphNode[] = [];
  private links: GraphLink[] = [];
  private neighbours = new Map<number, Set<number>>();
  private transform: ZoomTransform = zoomIdentity;
  private hovered: GraphNode | null = null;
  private width = 0;
  private height = 0;
  private dpr = window.devicePixelRatio || 1;

  ngAfterViewInit(): void {
    const canvas = this.canvasRef.nativeElement;
    this.ctx = canvas.getContext('2d')!;

    // Keep d3's animation loop and pointer events out of Angular change detection
    this.zone.runOutsideAngular(() => {
      this.setupResize(canvas);
      this.setupInteractions(canvas);
    });

    this.graphService
      .getGraph(this.vaultId)
      .pipe(takeUntilDestroyed(this.destroyRef))//this is to be fixed, the pipe and creating 
      .subscribe((data) => this.zone.runOutsideAngular(() => this.setData(data)));
  }

  /** Call again with fresh data (e.g. after a note is created) to update the graph. */
  setData(data: GraphData): void {
    this.sim?.stop();

    this.nodes = data.nodes;
    this.links = data.links;

    this.neighbours.clear();
    for (const n of this.nodes) this.neighbours.set(n.noteId, new Set());
    for (const l of this.links) {
      const sourceId = typeof l.source === 'object' ? l.source.noteId : Number(l.source);
      const targetId = typeof l.target === 'object' ? l.target.noteId : Number(l.target);
      this.neighbours.get(sourceId)?.add(targetId);
      this.neighbours.get(targetId)?.add(sourceId);
    }

    // forceX/forceY (not forceCenter) so disconnected notes don't drift away
    this.sim = forceSimulation<GraphNode>(this.nodes)
      .force(
        'link',
        forceLink<GraphNode, GraphLink>(this.links).id((d) => d.noteId).distance(60).strength(0.5),
      )
      .force('charge', forceManyBody().strength(-120))
      .force('x', forceX(0).strength(0.05))
      .force('y', forceY(0).strength(0.05))
      .force('collide', forceCollide<GraphNode>((d) => this.radius(d) + 2))
      .on('tick', () => this.draw());
  }

  // ---------- setup ----------

  private setupResize(canvas: HTMLCanvasElement): void {
    this.resizeObserver = new ResizeObserver(() => {
      const rect = canvas.getBoundingClientRect();
      this.width = rect.width;
      this.height = rect.height;
      canvas.width = rect.width * this.dpr;
      canvas.height = rect.height * this.dpr;

      // Simulation is centred on (0,0), so shift the origin to the middle on first layout
      if (this.transform === zoomIdentity) {
        const t = zoomIdentity.translate(this.width / 2, this.height / 2);
        select(canvas).call(this.zoomBehavior!.transform, t);
      }
      this.draw();
    });
    this.resizeObserver.observe(canvas);
  }

  private setupInteractions(canvas: HTMLCanvasElement): void {
    const sel = select(canvas);

    // Zoom + pan. Don't start a pan when the pointer is on a node (that's a drag).
    this.zoomBehavior = zoom<HTMLCanvasElement, unknown>()
      .scaleExtent([0.1, 8])
      .filter((event: MouseEvent) => event.type === 'wheel' || !this.nodeAt(event))
      .on('zoom', (event: D3ZoomEvent<HTMLCanvasElement, unknown>) => {
        this.transform = event.transform;
        this.draw();
      });
    sel.call(this.zoomBehavior).on('dblclick.zoom', null);

    // Drag nodes
    sel.call(
      drag<HTMLCanvasElement, unknown, GraphNode | undefined>()
        .subject((event) => this.nodeAt(event.sourceEvent ?? event, [event.x, event.y]))
        .on('start', (event) => {
          if (!event.subject) return;
          if (!event.active) this.sim?.alphaTarget(0.3).restart();
          event.subject.fx = event.subject.x;
          event.subject.fy = event.subject.y;
        })
        .on('drag', (event: D3DragEvent<HTMLCanvasElement, unknown, GraphNode | undefined>) => {
          if (!event.subject) return;
          const [x, y] = this.transform.invert([event.x, event.y]);
          event.subject.fx = x;
          event.subject.fy = y;
        })
        .on('end', (event) => {
          if (!event.subject) return;
          if (!event.active) this.sim?.alphaTarget(0);
          event.subject.fx = null;
          event.subject.fy = null;
        }),
    );

    // Hover highlight
    sel.on('mousemove', (event: MouseEvent) => {
      const node = this.nodeAt(event) ?? null;
      if (node !== this.hovered) {
        this.hovered = node;
        canvas.style.cursor = node ? 'pointer' : 'default';
        this.draw();
      }
    });
    sel.on('mouseleave', () => {
      this.hovered = null;
      this.draw();
    });

    // Click -> back inside Angular's zone so parent handlers trigger change detection
    sel.on('click', (event: MouseEvent) => {
      const node = this.nodeAt(event);
      if (node) this.zone.run(() => this.nodeClick.emit(node));
    });
  }

  // ---------- helpers ----------

  /** Finds the node under the pointer, accounting for zoom/pan. */
  private nodeAt(event: MouseEvent, xy?: [number, number]): GraphNode | undefined {
    const [px, py] = xy ?? pointer(event, this.canvasRef.nativeElement);
    const [x, y] = this.transform.invert([px, py]);
    return this.sim?.find(x, y, 12 / this.transform.k);
  }

  private radius(d: GraphNode): number {
    return 4 + Math.sqrt(d.degree) * 2;
  }

  private isActive(id: number): boolean {
    if (!this.hovered) return true;
    return id === this.hovered.noteId|| !!this.neighbours.get(this.hovered.noteId)?.has(id);
  }

  // ---------- rendering ----------

  private draw(): void {
    const { ctx, transform: t } = this;
    if (!ctx) return;

    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.width, this.height);
    ctx.save();
    ctx.translate(t.x, t.y);
    ctx.scale(t.k, t.k);

    // Links
    ctx.lineWidth = 1 / t.k;
    for (const l of this.links) {
      const s = l.source as GraphNode;
      const tg = l.target as GraphNode;
      const highlighted =
        this.hovered && (s.noteId === this.hovered.noteId || tg.noteId === this.hovered.noteId);
      ctx.strokeStyle = highlighted
        ? 'rgba(167,139,250,0.9)'
        : this.hovered
          ? 'rgba(150,150,150,0.08)'
          : 'rgba(150,150,150,0.35)';
      ctx.beginPath();
      ctx.moveTo(s.x!, s.y!);
      ctx.lineTo(tg.x!, tg.y!);
      ctx.stroke();
    }

    // Nodes
    for (const n of this.nodes) {
      const active = this.isActive(n.noteId);
      ctx.globalAlpha = active ? 1 : 0.15;
      ctx.fillStyle = n === this.hovered ? '#a78bfa' : '#c9c9c9';
      ctx.beginPath();
      ctx.arc(n.x!, n.y!, this.radius(n), 0, 2 * Math.PI);
      ctx.fill();
    }

    // Labels: only when zoomed in, or for the hovered node and its neighbours
    ctx.font = `${12 / t.k}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#e5e5e5';
    for (const n of this.nodes) {
      const showAll = t.k > 1.4;
      const showHover = this.hovered && this.isActive(n.noteId);
      if (!showAll && !showHover) continue;
      ctx.globalAlpha = this.isActive(n.noteId) ? 1 : 0.15;
      ctx.fillText(n.title, n.x!, n.y! + this.radius(n) + 12 / t.k);
    }

    ctx.globalAlpha = 1;
    ctx.restore();
  }

  ngOnDestroy(): void {
    this.sim?.stop();
    this.resizeObserver?.disconnect();
    select(this.canvasRef.nativeElement).on('.zoom', null).on('.drag', null);
  }
}
