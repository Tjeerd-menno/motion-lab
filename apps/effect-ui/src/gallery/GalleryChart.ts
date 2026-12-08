import { Effect, Schema, Stream } from "effect";
import { Component, Mount } from "effect/ui";
import { animate } from "motion";
import { chartIds, charts, dataset, interpolateDataset, scene, W, H } from "./geometry";
import type { ChartId, Dataset } from "./geometry";

function createGalleryChart(host: HTMLDivElement, id: ChartId, seed: number) {
  const ns="http://www.w3.org/2000/svg";
  const svg=document.createElementNS(ns,"svg");
  svg.setAttribute("class","gallery-svg");
  svg.setAttribute("viewBox",`0 0 ${W} ${H}`);
  svg.setAttribute("role","img");
  const meta=charts.find(c=>c[0]===id)!;
  svg.setAttribute("aria-label",meta[1]+" — "+meta[2]);
  host.append(svg);
  let current:Dataset=dataset(seed);
  let previousSeed=seed;
  let running:{stop():void}|undefined;
  function paint(values:Dataset,target:Dataset) {
    current=values;
    // Keep marks stable across frames rather than replacing the entire SVG.
    const existing=new Map(Array.from(svg.children).map(el=>[el.getAttribute("data-key"),el]));
    let cursor:Element|null=svg.firstElementChild;
    for(const mark of scene(id,values,target)){
      let el=existing.get(mark.key);
      if(!el||el.localName!==mark.tag){
        el?.remove();el=document.createElementNS(ns,mark.tag);el.setAttribute("data-key",mark.key);
      }
      existing.delete(mark.key);
      for(const [k,v] of Object.entries(mark.attrs))el.setAttribute(k,String(v));
      if(mark.text!==undefined){if(el.textContent!==mark.text)el.textContent=mark.text;}
      if(mark.title!==undefined){
        let title=el.querySelector<SVGTitleElement>("title");
        if(!title){title=document.createElementNS(ns,"title");el.append(title);}
        if(title.textContent!==mark.title)title.textContent=mark.title;
      }
      if(el!==cursor)svg.insertBefore(el,cursor);
      cursor=el.nextElementSibling;
    }
    existing.forEach(el=>el.remove());
  }
  paint(current,current);
  return {
    update(nextSeed:number,animated:boolean){
      const target=dataset(nextSeed);
      if(nextSeed===previousSeed&&animated)return;
      previousSeed=nextSeed;running?.stop();
      const from=current;
      if(!animated||id==="control"||from.every((v,i)=>v===target[i])){paint(target,target);return;}
      running=animate(0,1,{duration:.45,ease:"easeInOut",onUpdate:t=>paint(interpolateDataset(from,target,t),target)});
    },
    dispose(){running?.stop();svg.remove();}
  };
}

export const GalleryChart=Mount.make("MotionLabGalleryChart",{
  args:{id:Schema.Literals(chartIds),seed:Schema.Number,animated:Schema.Boolean}
},(host:HTMLDivElement,args,changes)=>Effect.gen(function*(){
  const chart=yield* Effect.sync(()=>createGalleryChart(host,args.id,args.seed));
  return yield* Stream.runForEach(changes,next=>Effect.sync(()=>chart.update(next.seed,next.animated))).pipe(
    Effect.ensuring(Effect.sync(chart.dispose)),
    Effect.as(Component.noop)
  );
}));
