// see score.html: node tools/audit/score_flight.cjs lapland 46 out.wav [route length, seconds, start (0 to 1)]
const { chromium } = require('playwright'); const fs = require('fs');
(async () => {
  const [map = 'lapland', speed = '46', out = 'score.wav', length = '25758', seconds = '760', from = '0'] = process.argv.slice(2);
  const b = await chromium.launch(), p = await b.newPage(); p.on('pageerror', (e) => console.log('page:', e.message)); p.on('console', (m) => m.type() === 'error' && console.log(m.text()));
  await p.goto((process.env.GW_URL || 'http://localhost:4318/') + 'tools/audit/score.html'); await p.waitForFunction(() => window.up);
  const r = await p.evaluate((o) => window.flight(o), { map, speed: +speed, length: +length, seconds: +seconds, from: +from });
  const f = fs.openSync(out, 'w'), h = Buffer.alloc(44); h.write('RIFF', 0); h.writeUInt32LE(36 + r.bytes, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(2, 22); h.writeUInt32LE(48000, 24); h.writeUInt32LE(192000, 28); h.writeUInt16LE(4, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(r.bytes, 40); fs.writeSync(f, h);
  for (let a = 0; a < r.bytes; a += 3 << 20) fs.writeSync(f, Buffer.from(await p.evaluate(([a, n]) => window.part(a, n), [a, 3 << 20]), 'base64'));
  fs.closeSync(f); fs.writeFileSync(out.replace(/\.wav$/, '.json'), JSON.stringify(r)); console.log(r.log.map((x) => x.join(' ')).join(' | ')); console.log(JSON.stringify(r.marks)); await b.close();
})().catch((e) => { console.error(e.message); process.exit(1); });
