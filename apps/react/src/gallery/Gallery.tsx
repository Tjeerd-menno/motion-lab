import { createElement, useLayoutEffect, useRef, useState } from "react";
import { animate } from "motion/react";
import { charts, dataset, interpolateDataset, scene, W, H } from "./geometry";
import type { ChartId, Dataset, Mark } from "./geometry";

const svgNames: Record<string,string> = {
  "stroke-width":"strokeWidth","stroke-dasharray":"strokeDasharray","stroke-linejoin":"strokeLinejoin",
  "text-anchor":"textAnchor","font-size":"fontSize","vector-effect":"vectorEffect"
};
function renderMark(mark: Mark) {
  const props = Object.fromEntries(Object.entries(mark.attrs).map(([k,v])=>[svgNames[k]??k,v]));
  return createElement(mark.tag,{...props,key:mark.key},mark.title ? <title>{mark.title}</title> : null,mark.text);
}
function Chart({id, seed, animated}: {id:ChartId;seed:number;animated:boolean}) {
  const [values,setValues]=useState<Dataset>(()=>dataset(seed));
  const current=useRef(values);
  const target=dataset(seed);
  useLayoutEffect(()=>{
    const next=dataset(seed);
    const from=current.current;
    const frame=(t:number)=>{
      const result=interpolateDataset(from,next,t);
      current.current=result;setValues(result);
    };
    // Quality-control readings are deliberately not visually interpolated.
    if(!animated || id==="control" || from.every((v,i)=>v===next[i])) {frame(1);return;}
    const running=animate(0,1,{duration:.45,ease:"easeInOut",onUpdate:frame});
    return ()=>running.stop();
  },[seed,animated,id]);
  const marks=scene(id,values,target);
  const meta=charts.find(c=>c[0]===id)!;
  return <svg className="gallery-svg" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={meta[1]+" — "+meta[2]}>{marks.map(renderMark)}</svg>;
}
export function Gallery({animated}: {animated:boolean}) {
  const [seed,setSeed]=useState(1);
  return <section className="gallery" aria-label="Chart gallery">
    <div className="panel-header gallery-heading"><div><div className="eyebrow">04 / CHART GALLERY</div><h2>Visualisation catalogue</h2><p>16 additional chart types · synthetic dataset {seed} · same seed in both applications</p></div>
      <button className="button" onClick={()=>setSeed(s=>s+1)}>Update all charts</button>
    </div>
    <p className="gallery-note">Hover over chart marks for values where available. Transitions are illustrative, not live readings; the control chart always updates immediately. Use Presentation motion above to disable animations.</p>
    <div className="gallery-grid">{charts.map(([id,title,description])=><article className="panel gallery-card" key={id}>
      <h3>{title}</h3><p>{description}</p><Chart id={id} seed={seed} animated={animated}/>
    </article>)}</div>
  </section>;
}
