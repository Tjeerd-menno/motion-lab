import { scaleLinear, scaleUtc, scaleBand } from "d3-scale";
import { area, line } from "d3-shape";
import { animate } from "motion";
import { CHANNELS, LIMIT, Y_MAX, formatTime, formatValue, nearestSample, samplesForPlot, samplesInRange, summarize } from "../data/model";
import type { ChannelId, Sample, RangeSeconds } from "../data/model";

export type ChartKind = "trend" | "comparison" | "spark-a" | "spark-b";
export interface ChartInput {
  readonly kind: ChartKind;
  readonly samples: readonly Sample[];
  readonly range: RangeSeconds;
  readonly mode: "line" | "area";
  readonly channels: readonly ChannelId[];
  readonly animated: boolean;
}

const NS = "http://www.w3.org/2000/svg";
type Attrs = Record<string, string | number>;
function node<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Attrs = {}, text?: string): SVGElementTagNameMap[K] {
  const element = document.createElementNS(NS, tag);
  for (const [key, value] of Object.entries(attrs)) element.setAttribute(key, String(value));
  if (text !== undefined) element.textContent = text;
  return element;
}
function add(parent: SVGElement, tag: keyof SVGElementTagNameMap, attrs: Attrs = {}, text?: string) {
  const child = node(tag, attrs, text);
  parent.append(child);
  return child;
}
function gradient(defs: SVGElement, id: string, color: string) {
  const g = add(defs, "linearGradient", { id, x1: 0, x2: 0, y1: 0, y2: 1 });
  add(g, "stop", { offset: "0%", "stop-color": color, "stop-opacity": .24 });
  add(g, "stop", { offset: "100%", "stop-color": color, "stop-opacity": 0 });
}
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
let nextId = 0;

export function createChart(host: HTMLElement) {
  const id = "effect-chart-" + ++nextId;
  const svg = node("svg", { class: "chart-svg" });
  const info = document.createElement("div");
  info.className = "inspection";
  host.replaceChildren(svg, info);
  let input: ChartInput | undefined;
  let end = 0, areaOpacity = 0;
  let barHeights: number[] = [];
  let pointer: number | null = null, keyboardTime: number | null = null;
  let animation: { stop(): void } | undefined;

  function trend(model: ChartInput) {
    const W = 940, H = 330, L = 58, R = 916, T = 24, B = 288;
    const start = end - model.range * 1000;
    const x = scaleUtc().domain([new Date(start), new Date(end)]).range([L, R]);
    const y = scaleLinear().domain([0, Y_MAX]).range([B, T]);
    const visible = samplesInRange(model.samples, start, end);
    const plot = samplesForPlot(model.samples, start, end);
    svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
    const defs = add(svg, "defs");
    const clip = add(defs, "clipPath", { id: id + "-clip" });
    add(clip, "rect", { x: L, y: T, width: R - L, height: B - T });
    CHANNELS.forEach(c => gradient(defs, id + "-" + c.id, c.color));
    add(svg, "text", { x: L, y: 12, class: "axis-label" }, "MBq");
    for (const tick of y.ticks(6)) {
      add(svg, "line", { x1: L, x2: R, y1: y(tick), y2: y(tick), class: "gridline" });
      add(svg, "text", { x: L - 10, y: y(tick), class: "axis-label", "text-anchor": "end", "dominant-baseline": "middle" }, String(tick));
    }
    for (let i = 0; i < 5; i++) {
      const t = start + (end - start) * i / 4;
      add(svg, "line", { x1: x(t), x2: x(t), y1: T, y2: B, class: "gridline vertical" });
      add(svg, "text", { x: x(t), y: B + 23, class: "axis-label", "text-anchor": i === 0 ? "start" : i === 4 ? "end" : "middle" }, formatTime(t));
    }
    const group = add(svg, "g", { "clip-path": `url(#${id}-clip)` });
    add(group, "rect", { x: L, y: T, width: R - L, height: y(LIMIT) - T, fill: "var(--danger)", opacity: .055 });
    for (const c of CHANNELS.filter(c => model.channels.includes(c.id))) {
      const valid = (s: Sample) => s[c.id] !== null;
      const path = line<Sample>().defined(valid).x(s => x(s.timestamp)).y(s => y(s[c.id]!))(plot);
      const fill = area<Sample>().defined(valid).x(s => x(s.timestamp)).y0(B).y1(s => y(s[c.id]!))(plot);
      if (fill) add(group, "path", { d: fill, fill: `url(#${id}-${c.id})`, opacity: areaOpacity });
      if (path) add(group, "path", { d: path, fill: "none", stroke: c.color, "stroke-width": 2.3, "stroke-linejoin": "round", "stroke-linecap": "round", "vector-effect": "non-scaling-stroke" });
      visible.forEach((s, i) => {
        if (!valid(s)) return;
        const v = s[c.id]!;
        if (v >= LIMIT || i === visible.length - 1 || ((i === 0 || !valid(visible[i - 1])) && (i === visible.length - 1 || !valid(visible[i + 1])))) {
          add(group, "circle", { cx: x(s.timestamp), cy: y(v), r: v >= LIMIT ? 4 : 3, fill: v >= LIMIT ? "var(--danger)" : c.color });
        }
      });
    }
    add(group, "line", { x1: L, x2: R, y1: y(LIMIT), y2: y(LIMIT), stroke: "var(--danger)", "stroke-dasharray": "5 5" });
    add(svg, "text", { x: R - 5, y: y(LIMIT) - 7, class: "limit-label", "text-anchor": "end" }, "LIMIT · " + LIMIT);
    const selected = pointer !== null ? nearestSample(visible, +x.invert(pointer)) : keyboardTime !== null ? nearestSample(visible, keyboardTime) : undefined;
    if (selected) {
      const px = x(selected.timestamp);
      add(group, "line", { x1: px, x2: px, y1: T, y2: B, stroke: "var(--muted)", "stroke-dasharray": "4 4" });
      const values = CHANNELS.filter(c => model.channels.includes(c.id)).map(c => {
        const value = selected[c.id];
        if (value !== null) add(group, "circle", { cx: px, cy: y(value), r: 5, fill: c.color, stroke: "var(--panel)", "stroke-width": 2 });
        return c.label + ": " + (value === null ? "Missing" : formatValue(value) + " MBq");
      });
      info.textContent = formatTime(selected.timestamp) + " UTC · " + values.join(" · ");
    } else info.textContent = "Inspect a point · hover or use arrow keys";
    add(svg, "rect", { x: L, y: T, width: R-L, height: B-T, fill: "transparent", class: "pointer-overlay" });
  }

  function comparison(model: ChartInput) {
    const visible = samplesInRange(model.samples, (model.samples.at(-1)?.timestamp ?? 0) - model.range * 1000, model.samples.at(-1)?.timestamp ?? 0);
    const stats = CHANNELS.map(c => summarize(visible, c.id));
    const groups = ["Mean", "Maximum"];
    const x = scaleBand<string>().domain(groups).range([44,448]).padding(.38);
    const sub = scaleBand<string>().domain(CHANNELS.map(c => c.id)).range([0,x.bandwidth()]).padding(.16);
    const y = scaleLinear().domain([0,Y_MAX]).range([178,14]);
    svg.setAttribute("viewBox","0 0 460 220");
    for (const tick of y.ticks(4)) {
      add(svg,"line",{ x1:44,x2:448,y1:y(tick),y2:y(tick),class:"gridline" });
      add(svg,"text",{ x:36,y:y(tick),class:"axis-label","text-anchor":"end","dominant-baseline":"middle" },String(tick));
    }
    groups.forEach((group,i) => {
      add(svg,"text",{x:x(group)!+x.bandwidth()/2,y:203,class:"axis-label","text-anchor":"middle"},group);
      CHANNELS.forEach((c,j) => {
        const v = i === 0 ? stats[j].mean : stats[j].max;
        const px = x(group)! + sub(c.id)!;
        if (v === null) {
          add(svg,"text",{x:px+sub.bandwidth()/2,y:172,class:"axis-label","text-anchor":"middle"},"N/A");
          return;
        }
        const displayed = barHeights[i*2+j] ?? v;
        const bar = add(svg,"rect",{x:px,y:y(displayed),width:sub.bandwidth(),height:178-y(displayed),rx:4,fill:c.color});
        add(bar,"title",{},c.label+" "+group+": "+formatValue(v)+" MBq");
        add(svg,"text",{x:px+sub.bandwidth()/2,y:y(v)-7,class:"bar-value","text-anchor":"middle"},formatValue(v));
      });
    });
    add(svg,"line",{x1:44,x2:448,y1:y(LIMIT),y2:y(LIMIT),stroke:"var(--danger)","stroke-dasharray":"5 5"});
  }

  function spark(model: ChartInput) {
    const c = CHANNELS[model.kind === "spark-a" ? 0 : 1];
    const latest = model.samples.at(-1)?.timestamp ?? 0;
    const points = samplesInRange(model.samples, latest-model.range*1000, latest);
    const x = scaleLinear().domain([latest-model.range*1000,latest]).range([0,240]);
    const y = scaleLinear().domain([0,Y_MAX]).range([64,2]);
    const valid = (s: Sample) => s[c.id] !== null;
    const path = line<Sample>().defined(valid).x(s=>x(s.timestamp)).y(s=>y(s[c.id]!))(points);
    const fill = area<Sample>().defined(valid).x(s=>x(s.timestamp)).y0(66).y1(s=>y(s[c.id]!))(points);
    svg.setAttribute("viewBox","0 0 240 66");
    const defs = add(svg,"defs"); gradient(defs,id,c.color);
    if(fill) add(svg,"path",{d:fill,fill:`url(#${id})`});
    if(path) add(svg,"path",{d:path,fill:"none",stroke:c.color,"stroke-width":1.7,"vector-effect":"non-scaling-stroke"});
  }

  function render() {
    if (!input) return;
    svg.replaceChildren();
    info.hidden = input.kind !== "trend";
    if (input.kind === "trend") trend(input);
    else if (input.kind === "comparison") comparison(input);
    else spark(input);
  }

  function pointerMove(event: PointerEvent) {
    if (input?.kind !== "trend") return;
    const matrix = svg.getScreenCTM();
    if (!matrix) return;
    const pt = svg.createSVGPoint(); pt.x=event.clientX; pt.y=event.clientY;
    pointer=Math.max(58,Math.min(916,pt.matrixTransform(matrix.inverse()).x));
    keyboardTime=null; info.setAttribute("aria-live","off"); render();
  }
  function clear() { pointer=null; keyboardTime=null; render(); }
  function key(event: KeyboardEvent) {
    if(input?.kind!=="trend" || !["ArrowLeft","ArrowRight","Home","End","Escape"].includes(event.key)) return;
    event.preventDefault();
    if(event.key==="Escape") { clear(); return; }
    const visible=samplesInRange(input.samples,end-input.range*1000,end);
    if(!visible.length) return;
    const current=keyboardTime===null ? visible.length-1 : visible.indexOf(nearestSample(visible,keyboardTime)!);
    const index=event.key==="Home"?0:event.key==="End"?visible.length-1:Math.max(0,Math.min(visible.length-1,current+(event.key==="ArrowLeft"?-1:1)));
    pointer=null; keyboardTime=visible[index].timestamp; info.setAttribute("aria-live","polite"); render();
  }
  svg.addEventListener("pointermove",pointerMove);
  svg.addEventListener("pointerdown",pointerMove);
  svg.addEventListener("pointerleave",clear);
  svg.addEventListener("keydown",key);
  svg.addEventListener("blur",clear);

  function update(next: ChartInput) {
    animation?.stop();
    const previous=input;
    input=next;
    const latest=next.samples.at(-1), target=latest?.timestamp ?? 0;
    const critical=CHANNELS.some(c=>latest?.[c.id]==null || latest[c.id]!>=LIMIT);
    const targetArea=next.mode==="area"?1:0;
    const stats=CHANNELS.map(c=>summarize(samplesInRange(next.samples,target-next.range*1000,target),c.id));
    const targets=[...stats.map(s=>s.mean??0),...stats.map(s=>s.max??0)];
    svg.setAttribute("role",next.kind==="trend"?"group":"img");
    svg.setAttribute("aria-label",next.kind==="trend"?"Activity trend in MBq. Use arrow keys, Home, End and Escape.":next.kind==="comparison"?"Mean and maximum activity":"Activity sparkline");
    if(next.kind==="trend") svg.setAttribute("tabindex","0"); else svg.removeAttribute("tabindex");
    svg.classList.toggle("sparkline",next.kind.startsWith("spark"));
    const canAnimate=!!previous && next.animated && !critical;
    const scroll=canAnimate && previous!.range===next.range && target>=end && target-end<=2000;
    const fromEnd=scroll?end:target, fromArea=canAnimate?areaOpacity:targetArea;
    const fromBars=targets.map((v,i)=>canAnimate && v<LIMIT && barHeights.length?barHeights[i]:v);
    const frame=(progress:number)=>{
      end=lerp(fromEnd,target,progress);
      areaOpacity=lerp(fromArea,targetArea,progress);
      barHeights=targets.map((v,i)=>lerp(fromBars[i],v,progress));
      render();
    };
    const needsAnimation=next.kind==="trend"?(fromEnd!==target||fromArea!==targetArea):next.kind==="comparison"?targets.some((v,i)=>v!==fromBars[i]):false;
    if(needsAnimation) {
      frame(0);
      animation=animate(0,1,{duration:next.kind==="comparison"?.32:fromArea!==targetArea?.25:.24,ease:"easeOut",onUpdate:frame});
    } else frame(1);
  }
  function dispose() {
    animation?.stop();
    svg.removeEventListener("pointermove",pointerMove);
    svg.removeEventListener("pointerdown",pointerMove);
    svg.removeEventListener("pointerleave",clear);
    svg.removeEventListener("keydown",key);
    svg.removeEventListener("blur",clear);
    host.replaceChildren();
  }
  return { update, dispose };
}
