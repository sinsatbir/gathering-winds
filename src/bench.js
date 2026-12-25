// In-game benchmark: how long the graphics chip takes to draw each part of the scene.
// The flight is frozen on one view; the frame is drawn many times with everything on, then with
// one layer hidden at a time. The difference is what that layer costs. Each draw is waited for
// (a one-pixel read-back), so the times are the chip's real drawing time, not just the CPU's.
export async function runBench(renderer, scene, camera, layerOf, show, present) {
  const gl = renderer.getContext(), px = new Uint8Array(4);
  const draw = () => { present(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); };
  const nextFrame = () => new Promise((r) => requestAnimationFrame(r));
  const time = async (n) => {
    for (let i = 0; i < 4; i++) draw();                     // warm up (shaders, uploads)
    const t = [];
    for (let i = 0; i < n; i++) { const a = performance.now(); draw(); t.push(performance.now() - a); if (i % 5 === 4) await nextFrame(); }
    t.sort((a, b) => a - b);
    return t[Math.floor(t.length / 2)];
  };
  const kids = scene.children.slice(), vis = kids.map((o) => o.visible);
  const layer = (o) => layerOf.get(o) || 'added later (' + (o.name || o.type) + ')';
  const names = [...new Set(kids.filter((o) => o.visible).map(layer))];
  const res = [];
  show('Measuring: everything');
  const all = await time(30);
  for (const name of names) {
    show(`Measuring: ${name}`);
    kids.forEach((o, i) => { o.visible = vis[i] && layer(o) !== name; });
    const without = await time(16);
    kids.forEach((o, i) => { o.visible = vis[i] && layer(o) === name; });
    const alone = await time(16);
    res.push([name, Math.max(0, all - without), alone]);
    kids.forEach((o, i) => { o.visible = vis[i]; });
  }
  show('Measuring: empty frame');
  kids.forEach((o) => { o.visible = false; });
  const empty = await time(20);
  kids.forEach((o, i) => { o.visible = vis[i]; });
  res.sort((a, b) => b[2] - a[2]);
  const c = renderer.domElement;
  return { all, empty, res, size: `${c.width}×${c.height}` };
}
