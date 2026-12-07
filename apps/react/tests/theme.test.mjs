import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { defaultTheme, themeModes, palettes, paletteLabels } from "../src/theme/settings.ts";

const src = fileURLToPath(new URL("../src/", import.meta.url));
const tokens = readFileSync(join(src,"theme/tokens.css"),"utf8");
const definitions = new Set([...tokens.matchAll(/(--[\w-]+)\s*:/g)].map(m=>m[1]));
function sourceFiles(dir) {
  return readdirSync(dir,{withFileTypes:true}).flatMap(entry=>{
    const path=join(dir,entry.name);
    return entry.isDirectory()?sourceFiles(path):/\.(tsx?|css)$/.test(path)?[path]:[];
  });
}

test("all exposed theme choices have labels and CSS selectors or defaults",()=>{
  assert.equal(defaultTheme.mode,"system");
  assert.equal(defaultTheme.palette,"ocean");
  for(const mode of themeModes)assert.ok(tokens.includes('data-theme="'+mode+'"'));
  for(const palette of palettes){
    assert.ok(paletteLabels[palette]);
    if(palette!=="ocean")assert.ok(tokens.includes('data-palette="'+palette+'"'));
  }
  assert.ok(tokens.includes("prefers-color-scheme: light"));
});

test("all referenced custom properties are defined by the theme contract",()=>{
  for(const file of sourceFiles(src)){
    const content=readFileSync(file,"utf8");
    for(const [,name] of content.matchAll(/var\(\s*(--[\w-]+)/g)){
      assert.ok(definitions.has(name),file+" references undefined "+name);
    }
  }
});

test("chart geometry and series metadata use tokens rather than literal hex colours",()=>{
  for(const file of ["data/model.ts","gallery/geometry.ts"]){
    const content=readFileSync(join(src,file),"utf8");
    assert.doesNotMatch(content, /#[0-9a-f]{3,8}\b/i);
    assert.match(content,/var\(--chart-1\)/);
  }
  for(const color of ["--danger","--grid","--muted","--foreground","--panel","--chart-contrast"])assert.ok(definitions.has(color));
});

test("categorical palette overrides cannot redefine semantic alarm colours",()=>{
  for(const match of tokens.matchAll(/\[data-palette="[^"]+"\]\s*\{([^}]+)\}/g)){
    const keys=[...match[1].matchAll(/(--[\w-]+)\s*:/g)].map(m=>m[1]);
    assert.deepEqual(keys,["--chart-1","--chart-2","--chart-3","--chart-4","--chart-5"]);
  }
});
