import { scaleBand, scaleLinear } from "d3-scale";
import { arc, area, line, pie, curveStepAfter } from "d3-shape";
import type { PieArcDatum } from "d3-shape";
import type { ScaleLinear } from "d3-scale";

export const charts = [
  ["horizontal","Horizontal bar","Activity by detector"],
  ["stacked","Stacked bar","Composition by batch"],
  ["stacked-area","Stacked area","Component contributions over time"],
  ["step","Step line","Discrete setpoint changes"],
  ["pie","Pie","Batch composition"],
  ["donut","Donut","Relative component share"],
  ["scatter","Scatter","Observed correlation"],
  ["bubble","Bubble","Correlation with a third variable"],
  ["histogram","Histogram","Frequency distribution"],
  ["heatmap","Heatmap","Intensity by channel and hour"],
  ["radar","Radar","Normalised device characteristics"],
  ["gauge","Gauge","Instrument utilisation"],
  ["waterfall","Waterfall","Signed activity contributions"],
  ["box","Box plot","Quartiles and Tukey whiskers"],
  ["spectrum","Energy spectrum","Simulated counts by energy bin"],
  ["control","Control chart","QC readings and fixed reference limits"]
] as const;
export type ChartId = typeof charts[number][0];
export const chartIds = charts.map(c=>c[0]);
export type Dataset = readonly number[];
export type Mark = { key:string; tag:"line"|"rect"|"circle"|"path"|"text"; attrs:Record<string,string|number>; text?:string; title?:string };
export const W=360,H=208;
const L=42,R=342,T=16,B=172;
const colors=["var(--chart-1)","var(--chart-2)","var(--chart-3)","var(--chart-4)","var(--chart-5)"];
const muted="var(--muted)",grid="var(--grid)",danger="var(--danger)";
const fmt=(v:number)=>v.toFixed(1);
export function dataset(seed:number):number[]{
  let state=(seed+1)>>>0;
  return Array.from({length:160},()=>{
    state=(Math.imul(state,1664525)+1013904223)>>>0;
    return state/4294967296;
  });
}
export function interpolateDataset(a:Dataset,b:Dataset,t:number):number[]{
  if(t<=0)return [...a];if(t>=1)return [...b];
  return b.map((v,i)=>(a[i]??v)+(v-(a[i]??v))*t);
}
export function histogram(values:Dataset,edges:Dataset):number[]{
  return edges.slice(0,-1).map((lo,i)=>values.filter(v=>v>=lo&&(i===edges.length-2?v<=edges[i+1]:v<edges[i+1])).length);
}
function quantile(s:Dataset,p:number){
  const i=(s.length-1)*p,lo=Math.floor(i);
  return s[lo]+(s[Math.min(lo+1,s.length-1)]-s[lo])*(i-lo);
}
export function boxSummary(values:Dataset){
  if(!values.length)return undefined;
  const s=[...values].sort((a,b)=>a-b),q1=quantile(s,.25),median=quantile(s,.5),q3=quantile(s,.75);
  const f=1.5*(q3-q1),inside=s.filter(v=>v>=q1-f&&v<=q3+f);
  return {q1,median,q3,low:inside[0],high:inside[inside.length-1],outliers:s.filter(v=>v<q1-f||v>q3+f)};
}
export function waterfall(values:Dataset){
  let total=0;
  return [...values.map(v=>{const start=total;total+=v;return {start,end:total};}),{start:0,end:total}];
}

export function scene(id:ChartId,values:Dataset,target:Dataset=values):Mark[]{
  const out:Mark[]=[];
  const n=(i:number)=>values[i]??.5, a=(i:number)=>target[i]??.5;
  const put=(tag:Mark["tag"],key:string,attrs:Mark["attrs"],text?:string,title?:string)=>{
    const m:Mark={tag,key,attrs};if(text!==undefined)m.text=text;if(title!==undefined)m.title=title;out.push(m);
  };
  const rect=(key:string,x:number,y:number,width:number,height:number,fill:string,title?:string)=>put("rect",key,{x,y,width:Math.max(0,width),height:Math.max(0,height),fill,rx:2},undefined,title);
  const txt=(key:string,x:number,y:number,text:string,anchor="middle",fill=muted,size=10)=>put("text",key,{x,y,fill,"font-size":size,"text-anchor":anchor},text);
  const ln=(key:string,x1:number,y1:number,x2:number,y2:number,stroke=grid,dash="")=>put("line",key,{x1,y1,x2,y2,stroke,"stroke-dasharray":dash});
  const dot=(key:string,cx:number,cy:number,r:number,fill:string,title?:string)=>put("circle",key,{cx,cy,r,fill},undefined,title);
  const path=(key:string,d:string|null,fill:string,stroke="none",opacity=1)=>{if(d)put("path",key,{d,fill,stroke,"stroke-width":1.8,opacity,"stroke-linejoin":"round"});};
  const axes=(y:ScaleLinear<number,number>,ticks=y.ticks(4))=>{
    ticks.forEach((v,i)=>{ln("gy"+i,L,y(v),R,y(v),grid,"3 4");txt("ty"+i,L-6,y(v)+3,String(v),"end");});
    ln("baseline",L,B,R,B);
  };
  const xTicks=(x:ScaleLinear<number,number>,ticks:number[])=>ticks.forEach((v,i)=>txt("xt"+i,x(v),B+17,String(v)));
  const xy=(x:number,y:number):[number,number]=>[x,y];
  const lp=line<[number,number]>().x(p=>p[0]).y(p=>p[1]);
  const xs=(max:number)=>scaleLinear().domain([0,max]).range([L,R]);
  const ys=(max:number)=>scaleLinear().domain([0,max]).range([B,T]);

  switch(id){
    case "horizontal":{
      const x=scaleLinear().domain([0,100]).range([L+10,R-25]),y=scaleBand<string>().domain(["A","B","C","D","E"]).range([T,B]).padding(.24);
      y.domain().forEach((label,i)=>{
        const v=15+80*n(i),actual=15+80*a(i),yy=y(label)!;
        txt("label"+i,L,yy+y.bandwidth()/2+3,label,"end");
        rect("bar"+i,x(0),yy,x(v)-x(0),y.bandwidth(),colors[i],label+": "+fmt(actual));
        txt("v"+i,x(v)+4,yy+y.bandwidth()/2+3,fmt(actual),"start");
      });xTicks(x,[0,25,50,75,100]);break;
    }
    case "stacked":{
      const y=ys(120),x=scaleBand<string>().domain(["B1","B2","B3","B4","B5"]).range([L,R]).padding(.35);axes(y);
      x.domain().forEach((label,i)=>{let sum=0;
        for(let j=0;j<3;j++){const v=10+30*n(i*3+j);rect("b"+i+"-"+j,x(label)!,y(sum+v),x.bandwidth(),y(sum)-y(sum+v),colors[j],label+" / C"+(j+1)+": "+fmt(10+30*a(i*3+j)));sum+=v;}
        txt("x"+i,x(label)!+x.bandwidth()/2,B+17,label);
      });break;
    }
    case "stacked-area":{
      const x=xs(11),y=ys(120);axes(y);xTicks(x,[0,3,6,9,11]);const sums=Array<number>(12).fill(0);
      for(let j=0;j<3;j++){const p=sums.map((lo,i)=>({i,lo,hi:lo+10+30*n(j*12+i)}));
        path("area"+j,area<typeof p[number]>().x(v=>x(v.i)).y0(v=>y(v.lo)).y1(v=>y(v.hi))(p),colors[j],colors[j],.75);
        p.forEach(v=>{sums[v.i]=v.hi;});
      }break;
    }
    case "step":{
      const x=xs(9),y=ys(100);axes(y);xTicks(x,[0,3,6,9]);
      const p=Array.from({length:10},(_,i)=>xy(x(i),y(10+80*n(i))));
      path("step",line<[number,number]>().x(v=>v[0]).y(v=>v[1]).curve(curveStepAfter)(p),"none",colors[0]);
      p.forEach((v,i)=>dot("p"+i,v[0],v[1],3,colors[0],"Step "+i+": "+fmt(10+80*a(i))));break;
    }
    case "pie":
    case "donut":{
      const arcs=arc<PieArcDatum<number>>().innerRadius(id==="donut"?46:0).outerRadius(76);
      const slices=pie<number>().sort(null)(Array.from({length:5},(_,i)=>10+40*n(i)));
      const actual=Array.from({length:5},(_,i)=>10+40*a(i)),sum=actual.reduce((s,v)=>s+v,0);
      slices.forEach((s,i)=>{const d=arcs(s);if(d)put("path","slice"+i,{d,transform:"translate(106 94)",fill:colors[i],stroke:"var(--panel)","stroke-width":2},undefined,"Component "+(i+1)+": "+fmt(actual[i]/sum*100)+"%");rect("sw"+i,207,36+i*25,10,10,colors[i]);txt("leg"+i,223,45+i*25,"C"+(i+1)+" · "+fmt(actual[i]/sum*100)+"%","start");});
      if(id==="donut"){txt("total",106,92,fmt(sum),"middle","var(--foreground)",20);txt("caption",106,108,"TOTAL");}break;
    }
    case "scatter":
    case "bubble":{
      const x=scaleLinear().domain([0,100]).range([L+10,R-10]),y=ys(100);axes(y);xTicks(x,[0,25,50,75,100]);
      for(let i=0;i<24;i++){const xv=5+90*n(i),yv=10+55*n(i)+25*n(24+i),size=id==="bubble"?3+9*n(48+i):3.5;
        put("circle","dot"+i,{cx:x(xv),cy:y(yv),r:size,fill:colors[i%3],opacity:.78},undefined,"x "+fmt(5+90*a(i))+", y "+fmt(10+55*a(i)+25*a(24+i))+(id==="bubble"?", size "+fmt(3+9*a(48+i)):""));
      }break;
    }
    case "histogram":{
      const samples=(d:Dataset)=>Array.from({length:100},(_,i)=>50*((d[i]??.5)+(d[(i+47)%160]??.5)));
      const edges=Array.from({length:11},(_,i)=>i*10),counts=histogram(samples(values),edges),exact=histogram(samples(target),edges);
      const x=xs(100),y=ys(100);axes(y);xTicks(x,[0,20,40,60,80,100]);
      counts.forEach((v,i)=>rect("bin"+i,x(edges[i])+1,y(v),x(edges[i+1])-x(edges[i])-2,B-y(v),colors[1],edges[i]+"–"+edges[i+1]+": "+exact[i]+" samples"));break;
    }
    case "heatmap":{
      const cols=12,rows=5,cw=(R-L)/cols,ch=(B-T)/rows;
      for(let j=0;j<rows;j++){txt("row"+j,L-6,T+(j+.5)*ch+3,"D"+(j+1),"end");
        for(let i=0;i<cols;i++){const k=j*cols+i;put("rect","cell"+k,{x:L+i*cw+1,y:T+j*ch+1,width:cw-2,height:ch-2,rx:2,fill:colors[0],opacity:.1+.9*n(k)},undefined,"D"+(j+1)+", hour "+i+": "+fmt(100*a(k)));}
      }[0,3,6,9,11].forEach(i=>txt("hour"+i,L+(i+.5)*cw,B+17,String(i).padStart(2,"0")+":00"));break;
    }
    case "radar":{
      const cx=180,cy=96,r=69,N=6,labels=["Speed","Precision","Range","Stability","Response","Efficiency"];
      const p=(i:number,v:number)=>xy(cx+Math.sin(i*2*Math.PI/N)*r*v,cy-Math.cos(i*2*Math.PI/N)*r*v);
      for(const f of [.25,.5,.75,1])path("ring"+f,lp(Array.from({length:N+1},(_,i)=>p(i%N,f))),"none",grid);
      for(let i=0;i<N;i++){const e=p(i,1),label=p(i,1.22);ln("ray"+i,cx,cy,e[0],e[1]);txt("label"+i,label[0],label[1]+3,labels[i],i===0||i===3?"middle":i<3?"start":"end");}
      for(let j=0;j<2;j++){const pts=Array.from({length:N},(_,i)=>p(i,.2+.8*n(j*N+i)));path("radar"+j,lp([...pts,pts[0]]),colors[j],colors[j],.4);pts.forEach((v,i)=>dot("point"+j+"-"+i,v[0],v[1],3,colors[j],labels[i]+": "+fmt(20+80*a(j*N+i))));}break;
    }
    case "gauge":{
      const g=arc<{startAngle:number;endAngle:number}>().innerRadius(61).outerRadius(82);
      const d=(startAngle:number,endAngle:number)=>g({startAngle,endAngle})??"";
      put("path","track",{d:d(-Math.PI/2,Math.PI/2),transform:"translate(180 119)",fill:grid});
      put("path","value",{d:d(-Math.PI/2,-Math.PI/2+Math.PI*n(0)),transform:"translate(180 119)",fill:colors[0]},undefined,fmt(100*a(0))+"%");
      txt("valueText",180,111,fmt(100*a(0))+"%","middle","var(--foreground)",27);txt("g0",99,137,"0");txt("g100",261,137,"100");txt("cap",180,156,"UTILISATION");break;
    }
    case "waterfall":{
      const source=(d:Dataset)=>[45+20*d[0],12+15*d[1],-8-15*d[2],7+10*d[3],-10-10*d[4]];
      const actual=source(target),steps=waterfall(source(values)),labels=["Start","+ In","− Decay","+ In","− Out","End"];
      // Unique band keys are necessary because the label "+ In" appears twice.
      const keys=labels.map((_,i)=>String(i)),x=scaleBand<string>().domain(keys).range([L,R]).padding(.28),y=ys(120);axes(y);
      steps.forEach((s,i)=>{const xx=x(keys[i])!,w=x.bandwidth(),final=i===steps.length-1;
        rect("wf"+i,xx,y(Math.max(s.start,s.end)),w,Math.abs(y(s.start)-y(s.end)),final||i===0?colors[1]:s.end>=s.start?colors[0]:danger,labels[i]+": "+fmt(final?actual.reduce((t,v)=>t+v,0):actual[i]));
        txt("label"+i,xx+w/2,B+17,labels[i]);if(i<steps.length-2)ln("bridge"+i,xx+w,y(s.end),x(keys[i+1])!,y(s.end),muted,"3 2");
      });break;
    }
    case "box":{
      const x=scaleBand<string>().domain(["A","B","C","D"]).range([L,R]).padding(.45),y=ys(100);axes(y);
      x.domain().forEach((label,i)=>{const read=(d:Dataset)=>Array.from({length:20},(_,j)=>10+i*8+55*d[i*20+j]);
        const s=boxSummary(read(values))!,actual=boxSummary(read(target))!,xx=x(label)!,w=x.bandwidth(),cx=xx+w/2;
        ln("whisker"+i,cx,y(s.low),cx,y(s.high),colors[i]);ln("low"+i,xx,y(s.low),xx+w,y(s.low),colors[i]);ln("high"+i,xx,y(s.high),xx+w,y(s.high),colors[i]);
        rect("box"+i,xx,y(s.q3),w,y(s.q1)-y(s.q3),colors[i],label+" Q1 "+fmt(actual.q1)+", median "+fmt(actual.median)+", Q3 "+fmt(actual.q3));ln("median"+i,xx,y(s.median),xx+w,y(s.median),"var(--chart-contrast)");
        s.outliers.forEach((v,j)=>dot("outlier"+i+"-"+j,cx,y(v),2.5,colors[i]));txt("label"+i,cx,B+17,label);
      });break;
    }
    case "spectrum":{
      const x=xs(800),y=ys(180);axes(y,[0,60,120,180]);xTicks(x,[0,200,400,600,800]);
      const count=(d:Dataset,i:number)=>8+10*d[i]+125*Math.exp(-Math.pow((i-25)/4,2))+70*Math.exp(-Math.pow((i-54)/6,2));
      for(let i=0;i<80;i++){const v=count(values,i);rect("energy"+i,x(i*10),y(v),Math.max(1,x(10)-x(0)-.5),B-y(v),colors[1],i*10+" keV: "+Math.round(count(target,i))+" counts");}
      txt("unit",R,B+31,"keV","end");break;
    }
    case "control":{
      const x=xs(19),y=ys(100);axes(y);xTicks(x,[0,5,10,15,19]);
      for(const [label,v] of [["UCL",80],["CL",50],["LCL",20]] as const){ln(label,L,y(v),R,y(v),label==="CL"?muted:danger,"5 4");txt(label+"t",R-2,y(v)-4,label,"end",label==="CL"?muted:danger);}
      const p=Array.from({length:20},(_,i)=>xy(x(i),y(10+80*a(i))));path("qc",lp(p),"none",colors[0]);
      p.forEach((v,i)=>{const actual=10+80*a(i);dot("qc"+i,v[0],v[1],3,actual>80||actual<20?danger:colors[0],"Reading "+(i+1)+": "+fmt(actual));});break;
    }
  }
  return out;
}
