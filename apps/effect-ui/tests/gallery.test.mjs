import test from "node:test";
import assert from "node:assert/strict";
import { charts,dataset,interpolateDataset,scene,histogram,boxSummary,waterfall } from "../src/gallery/geometry.ts";
test("sixteen unique types and deterministic data",()=>{
  assert.equal(new Set(charts.map(c=>c[0])).size,16);
  assert.deepEqual(dataset(2),dataset(2));assert.notDeepEqual(dataset(2),dataset(3));
  assert.ok(dataset(2).every(v=>v>=0&&v<1));
});
test("interpolation reaches endpoints",()=>{
  const a=dataset(1),b=dataset(2);assert.deepEqual(interpolateDataset(a,b,0),a);assert.deepEqual(interpolateDataset(a,b,1),b);
  assert.ok(interpolateDataset(a,b,.5).every((v,i)=>Math.abs(v-(a[i]+b[i])/2)<1e-12));
});
test("histogram includes final edge",()=>assert.deepEqual(histogram([0,5,10,15,20],[0,10,20]),[2,3]));
test("box plot uses Tukey whiskers",()=>{
  assert.deepEqual(boxSummary([1,2,3,4,5,6,7,100]),{q1:2.75,median:4.5,q3:6.25,low:1,high:7,outliers:[100]});
  assert.equal(boxSummary([]),undefined);
});
test("waterfall reconciles signed contributions",()=>assert.deepEqual(waterfall([10,-3,2]),[{start:0,end:10},{start:10,end:7},{start:7,end:9},{start:0,end:9}]));
for(const [id] of charts)test(id+" emits finite unique SVG marks",()=>{
  const a=dataset(1),b=dataset(2);
  for(const t of [0,.5,1]){
    const marks=scene(id,interpolateDataset(a,b,t),b);
    assert.ok(marks.length>0);assert.equal(new Set(marks.map(m=>m.key)).size,marks.length);
    for(const m of marks)for(const v of Object.values(m.attrs)){
      if(typeof v==="number")assert.ok(Number.isFinite(v));else assert.ok(!/NaN|Infinity/.test(v));
    }
  }
});
