// Gathering Winds: in-browser checks for every map (run before every release, against `vite preview`).
//
//   npx vite build && npx vite preview --port 4317 --strictPort &
//   NODE_PATH=<global node_modules with playwright> node tools/audit/run_browser.cjs [map ...]
//
// Per map: load errors and warnings, GPU memory and draw counts after load, a 30 s flight
// (anchor or any bird inside a building, climb rate, flap share, speed), a screenshot to
// tools/audit/out/<map>.png, and for streamed cities a there-and-back run along the route that
// must give back what it loaded (no leak). Prints a summary and writes tools/audit/out/report.json.
// Runs in software WebGL (swiftshader): frame rates here are not your machine's; counts are.
const { chromium } = require('playwright');
const fs = require('fs'); const path = require('path');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const URL0 = process.env.GW_URL || 'http://localhost:4317/';
const MAPS = process.argv.slice(2).length ? process.argv.slice(2) : ['kander', 'crater', 'normandy', 'wonders'];

async function one(b, map) {
  const p = await b.newPage({ viewport: { width: 960, height: 600 } });
  const errs = [], warns = [];
  p.on('pageerror', (e) => errs.push('page: ' + e.message.slice(0, 200)));
  p.on('console', (m) => {
    const t = m.text().slice(0, 200);
    if (/GL Driver|GPU stall|swiftshader|vibrate|Automatic fallback/i.test(t)) return;
    if (m.type() === 'error') errs.push(t); else if (m.type() === 'warning') warns.push(t);
  });
  await p.addInitScript(() => { localStorage.setItem('gw-gfx', 'fast'); localStorage.setItem('gw-season', 'summer'); });
  await p.goto(`${URL0}?chapter=${map}&time=13&scale=0.5`);
  await p.waitForTimeout(14000);
  const load = await p.evaluate(() => {
    const g = window.__game; if (!g) return null;
    const i = g.renderer.info;
    return { geometries: i.memory.geometries, textures: i.memory.textures, programs: (i.programs || []).length, calls: i.render.calls, tris: i.render.triangles };
  });
  if (!load) { await p.close(); return { map, errs: ['game did not start'], warns }; }
  await p.evaluate(() => { document.documentElement.classList.remove('gw-loading'); window.__game.startFlight(); });
  // flight: 30 s, sampled 4x a second
  const fl = await p.evaluate(async () => {
    const g = window.__game, A = g.flock.anchor;
    let n = 0, aIn = 0, bIn = 0, flap = 0, birds = 0, vyMax = 0, sp = 0, minClr = 1e9;
    const p0 = g.progress ? g.progress(A.pos.x, A.pos.z) : 0;
    for (let k = 0; k < 120; k++) {
      await new Promise((r) => setTimeout(r, 250));
      n++;
      const s = g.solidAt ? g.solidAt(A.pos.x, A.pos.z) : g.groundAt(A.pos.x, A.pos.z);
      minClr = Math.min(minClr, A.pos.y - s); if (A.pos.y < s) aIn++;
      for (const bd of g.flock.birds) {
        if (bd.kind !== 'flock') continue; birds++;
        const sb = g.solidAt ? g.solidAt(bd.pos.x, bd.pos.z) : g.groundAt(bd.pos.x, bd.pos.z);
        if (bd.pos.y < sb - 1) bIn++;
        if (bd.amp > 0.15) flap++;
      }
      vyMax = Math.max(vyMax, A.vel.y); sp += A.speed;
    }
    const i = g.renderer.info;
    return { samples: n, anchorInside: aIn, birdInsideShare: +(bIn / Math.max(1, birds)).toFixed(3), flapShare: +(flap / Math.max(1, birds)).toFixed(2),
      climbMax: +vyMax.toFixed(1), speedAvg: +(sp / n).toFixed(1), minClearance: +minClr.toFixed(1),
      progressGain: g.progress ? +((g.progress(A.pos.x, A.pos.z) - p0) * 100).toFixed(1) : null,
      calls: i.render.calls, tris: i.render.triangles, geometries: i.memory.geometries, textures: i.memory.textures };
  });
  await p.screenshot({ path: path.join(OUT, map + '.png') });
  // streamed city: there and back along the route; what was loaded must be let go again
  let stream = null;
  stream = await p.evaluate(async () => {
    const g = window.__game, B = g.buildings;
    if (!B || !B.meshes || !g.AT) return null;
    g.game.paused = true;
    const at = (s) => { const q = g.AT(s); g.camera.position.set(q.x, g.groundAt(q.x, q.z) + 150, q.z); B.update(g.camera.position); };
    const snap = () => ({ meshes: B.meshes.size, packs: B.packs.size, heapMB: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1e6) : null });
    at(0); for (let k = 0; k < 60; k++) { await new Promise((r) => setTimeout(r, 120)); at(0); }
    const a = snap();
    const L = g.ROUTE_LENGTH || 8000;
    for (let s = 0; s < L; s += 60) { at(s); await new Promise((r) => setTimeout(r, 120)); }
    const far = snap();
    for (let s = L; s > 0; s -= 60) { at(s); await new Promise((r) => setTimeout(r, 120)); }
    for (let k = 0; k < 60; k++) { await new Promise((r) => setTimeout(r, 120)); at(0); }
    return { start: a, atGoal: far, backAtStart: snap() };
  });
  await p.close();
  return { map, load, flight: fl, stream, errs: [...new Set(errs)], warns: [...new Set(warns)].slice(0, 12) };
}

(async () => {
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-precise-memory-info'] });
  const all = [];
  for (const m of MAPS) {
    const r = await one(b, m); all.push(r);
    const f = r.flight || {};
    console.log(`\n== ${m}`);
    console.log(`  load: ${JSON.stringify(r.load)}`);
    console.log(`  flight: ${JSON.stringify(f)}`);
    if (r.stream) console.log(`  stream: ${JSON.stringify(r.stream)}`);
    console.log(`  errors (${r.errs.length}): ${r.errs.slice(0, 6).join(' | ')}`);
    console.log(`  warnings (${r.warns.length}): ${r.warns.slice(0, 6).join(' | ')}`);
    const bad = [];
    if (r.errs.length) bad.push('console errors');
    if (f.anchorInside) bad.push('flock inside a building');
    if (f.birdInsideShare > 0.02) bad.push('birds inside buildings');
    if (r.stream && r.stream.backAtStart.meshes > r.stream.start.meshes * 1.5 + 40) bad.push('streamed city not released');
    console.log(`  verdict: ${bad.length ? 'FAIL: ' + bad.join(', ') : 'OK'}`);
  }
  fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(all, null, 1));
  await b.close();
})();
