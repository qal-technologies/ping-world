import test from "node:test";
import assert from "node:assert/strict";
import {
  colorRoles,createPwColorStore,extractColorPaletteFromRgba,getAccessibleForeground,getContrastRatio,
  getPwColorPalette,normalizeColor,parseColor,pwColorPalettes
} from "../dist/index.js";

function mixColor(color, other, weight) {
  const a = parseColor(color);
  const b = parseColor(other);
  return `rgb(${Math.round(a.r * weight + b.r * (1 - weight))}, ${Math.round(a.g * weight + b.g * (1 - weight))}, ${Math.round(a.b * weight + b.b * (1 - weight))})`;
}

test("parses and normalizes supported hex, RGB and HSL colors",()=>{
  assert.deepEqual(parseColor("#abc"),{r:170,g:187,b:204,a:1});
  assert.deepEqual(parseColor("rgba(255, 0, 128, 50%)"),{r:255,g:0,b:128,a:0.5});
  assert.deepEqual(parseColor("hsl(120, 100%, 50%)"),{r:0,g:255,b:0,a:1});
  assert.equal(normalizeColor("#abc"),"#AABBCC");
  assert.equal(normalizeColor("rgba(10, 20, 30, 0.25)"),"rgba(10, 20, 30, 0.25)");
  assert.throws(()=>parseColor("url(javascript:alert(1))"),/unsupported/i);
  assert.throws(()=>parseColor("#12"),/unsupported/i);
});

test("calculates WCAG contrast and chooses the strongest foreground",()=>{
  assert.equal(getContrastRatio("#FFFFFF","#000000"),21);
  assert.equal(getContrastRatio("#000000","#FFFFFF"),21);
  const foreground=getAccessibleForeground("#985CFF");
  assert.ok(foreground.contrastRatio>=4.5);
  assert.equal(foreground.meetsMinimum,true);
  assert.throws(()=>getAccessibleForeground("#000",[],4.5),/candidate/i);
});

test("exposes distinct semantic palettes with valid colors and gradients",()=>{
  assert.deepEqual(pwColorPalettes.map(palette=>palette.id),["classic","pink","green","red","blue","orange","white","black"]);
  for(const palette of pwColorPalettes){
    assert.equal(Object.keys(palette.colors).length,colorRoles.length);
    for(const value of Object.values(palette.colors)) assert.doesNotThrow(()=>parseColor(value));
    assert.equal(getAccessibleForeground(palette.colors.primary).meetsMinimum,true,palette.id);
    assert.ok(palette.gradient.stops.length>=2);
    assert.equal(palette.gradient.stops[0],palette.colors.primary,palette.id+" gradient primary");
    assert.equal(palette.gradient.stops[1],palette.colors.secondary,palette.id+" gradient secondary");
    const variables=createPwColorStore(palette.id).getCssVariables();
    for(const role of ["primary","secondary","accent","success","warning","danger","cyan"]){
      const foreground=variables["--pw-"+role+"-foreground"];
      assert.ok(foreground,palette.id+" missing "+role+" foreground");
      assert.ok(getContrastRatio(foreground,palette.colors[role])>=4.5,palette.id+" "+role+" foreground contrast");
    }
  }
  assert.equal(getPwColorPalette("black").name,"Paper");
  assert.equal(getPwColorPalette("missing"),null);
});

test("built-in CTA gradients keep WCAG AA foreground contrast",()=>{
  for(const palette of pwColorPalettes){
    const paper=palette.id==="black";
    const weight=paper?0.82:0.85;
    const mixTarget=paper?"#000000":"#FFFFFF";
    const foreground=paper?"#FFFFFF":"#080B12";
    for(const color of [palette.colors.primary,palette.colors.secondary]){
      const stop=mixColor(color,mixTarget,weight);
      assert.ok(getContrastRatio(foreground,stop)>=4.5,palette.id+" CTA foreground contrast");
    }
  }
});

test("light and dark profiles receive appropriate CTA foregrounds",()=>{
  const dark= createPwColorStore("classic").getCssVariables();
  const paper= createPwColorStore("black").getCssVariables();
  assert.equal(dark["--pw-gradient-foreground"],"#080B12");
  assert.equal(paper["--pw-gradient-foreground"],"#FFFFFF");
  assert.match(dark["--pw-gradient-cta"],/white/);
  assert.match(paper["--pw-gradient-cta"],/black/);
});

test("mutable theme store publishes immutable snapshots and CSS variables",()=>{
  const store=createPwColorStore("classic");
  const first=store.getSnapshot();
  assert.equal(first.paletteId,"classic");
  assert.ok(Object.isFrozen(first));
  assert.ok(Object.isFrozen(first.colors));
  let notifications=0;
  const unsubscribe=store.subscribe(snapshot=>{notifications++;assert.ok(Object.isFrozen(snapshot));});
  store.setPalette("pink");
  assert.equal(store.getSnapshot().paletteId,"pink");
  store.setColor("primary","#FF00AA");
  assert.equal(store.getSnapshot().colors.primary,"#FF00AA");
  store.setGradient({angle:45,stops:["#000000","#FFFFFF"]});
  const vars=store.getCssVariables();
  assert.equal(vars["--pw-primary"],"#FF00AA");
  assert.equal(vars["--pw-primary-rgb"],"255, 0, 170");
  assert.equal(vars["--pw-gradient-brand"],"linear-gradient(45deg, #000000, #FFFFFF)");
  assert.ok(vars["--pw-primary-foreground"]);
  assert.ok(vars["--pw-gradient-cta"]);
  assert.ok(vars["--pw-gradient-foreground"]);
  assert.equal(notifications,3);
  unsubscribe();unsubscribe();
  store.reset();
  assert.equal(store.getSnapshot().paletteId,"classic");
  assert.equal(notifications,3);
});

test("invalid mutations are atomic and subscriber failures are isolated",()=>{
  const store=createPwColorStore();
  const before=store.getSnapshot();
  let calls=0;
  store.subscribe(()=>{throw new Error("consumer failure");});
  store.subscribe(()=>{calls++;});
  assert.throws(()=>store.setColor("primary","not-a-color"),/unsupported/i);
  assert.equal(store.getSnapshot(),before);
  assert.throws(()=>store.setPalette("unknown"),/unknown/i);
  assert.equal(store.getSnapshot(),before);
  store.setColor("primary","#123456");
  assert.equal(calls,1);
  assert.equal(store.getSnapshot().colors.primary,"#123456");
  assert.throws(()=>store.setGradient({angle:999,stops:["#000","#fff"]}),/gradient/i);
  assert.equal(store.getSnapshot().colors.primary,"#123456");
});

test("extracts dominant, visually distinct colours from RGBA pixels", () => {
  const pixels = new Uint8ClampedArray([
    255, 0, 0, 255, 250, 4, 4, 255, 240, 8, 8, 255,
    0, 0, 255, 255, 0, 0, 250, 255,
    255, 220, 0, 255,
    0, 255, 0, 0,
  ]);
  const palette = extractColorPaletteFromRgba(pixels, 4);
  assert.equal(palette.length, 3);
  assert.equal(palette[0], "#F80404");
  assert.ok(palette.includes("#0000FC"));
  assert.ok(palette.includes("#FFDC00"));
  assert.ok(palette.every((color) => /^#[0-9A-F]{6}$/.test(color)));
});

test("palette extraction ignores fully transparent pixels and validates bounds", () => {
  assert.deepEqual(extractColorPaletteFromRgba(new Uint8ClampedArray([255, 0, 0, 0])), []);
  assert.deepEqual(extractColorPaletteFromRgba(new Uint8ClampedArray([12, 34, 56, 255]), 5), ["#0C2238"]);
  assert.throws(() => extractColorPaletteFromRgba([1, 2, 3]), /complete four-channel/i);
  assert.throws(() => extractColorPaletteFromRgba([], 0), /between 1 and 12/i);
});
