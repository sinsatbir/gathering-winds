// Gathering Winds: writes what players send (Settings > Feedback) and nameless play statistics into this Google Sheet.
// It belongs to the sheet (Extensions > Apps Script). Run setUp once, then deploy as a web app: Execute as "Me", Who has access "Anyone".
/** @OnlyCurrentDoc */

var ZONE = 'Asia/Kolkata', FEED_CAP = 400, VISIT_CAP = 6000;      // no more messages and visit notes than this in a day, should someone flood it
var FEED = ['Time', 'Stars', 'About', 'Message', 'Name', 'Email', 'Map', 'Device', 'Screen', 'Quality', 'Version'];
var MAPS = [['school', 'First Flight'], ['kander', 'Lake Thun'], ['crater', 'Crater Lake'], ['normandy', 'Normandy'], ['wonders', 'Canyon of Wonders'], ['lapland', 'Lapland']];
var VISIT = ['Day', 'Time', 'First visit that day', 'First visit ever', 'Played', 'Minutes'].concat(MAPS.map(function (m) { return m[1]; }), ['Birds', 'Landmarks reached', 'Country', 'Time zone', 'Device', 'System', 'Browser', 'Came from', 'Language', 'Quality', 'Version', 'Visit']);

function doGet() { return say({ ok: true, what: 'Gathering Winds' }); }

function doPost(e) {
  try {
    if (!e || !e.postData || e.postData.contents.length > 8000) return say({ ok: false, why: 'size' });
    var d = JSON.parse(e.postData.contents); if (d.website) return say({ ok: true });      // a machine filled in the hidden field: keep nothing
    var lock = LockService.getScriptLock(); if (!lock.tryLock(15000)) return say({ ok: false, why: 'busy' });
    try { return say(d.t === 'visit' ? visit(d) : feedback(d)); } finally { lock.releaseLock(); }
  } catch (err) { return say({ ok: false, why: 'error' }); }
}

function feedback(d) {
  var stars = num(d.rating, 5), words = text(d.message, 1500), cache = CacheService.getScriptCache(), id = 'id-' + plain(d.id);
  if (!stars && !words) return { ok: false, why: 'empty' };
  if (id.length > 3 && cache.get(id)) return { ok: true };      // sent twice because the first answer got lost
  if (!room('feed', FEED_CAP)) return { ok: false, why: 'busy' };
  tab('Feedback').appendRow([new Date(), stars || '', text(d.kind, 20), words, text(d.name, 60), text(d.email, 120), text(d.map, 40), text(d.device, 40), text(d.screen, 20), text(d.quality, 20), text(d.version, 40)]);
  if (id.length > 3) cache.put(id, '1', 21600);
  return { ok: true };
}

// One line for each visit; later notes of the same visit bring its minutes up to date.
function visit(d) {
  var id = plain(d.id), s = tab('Visits'), cache = CacheService.getScriptCache(), last = VISIT.length, row = 0, now = new Date();
  if (id.length < 8) return { ok: false, why: 'id' }; if (!room('visit', VISIT_CAP)) return { ok: false, why: 'busy' };
  var at = Number(cache.get('v-' + id)) || 0; if (at && at <= s.getLastRow() && s.getRange(at, last).getValue() === id) row = at;
  if (!row && s.getLastRow() > 1) { var f = s.getRange(2, last, s.getLastRow() - 1, 1).createTextFinder(id).matchEntireCell(true).findNext(); if (f) row = f.getRow(); }
  var maps = MAPS.map(function (m) { return Math.round(num((d.maps || {})[m[0]], 86400) / 6) / 10; }), all = Math.round(maps.reduce(function (a, b) { return a + b; }, 0) * 10) / 10;
  var play = [d.played ? 1 : 0, all].concat(maps, [num(d.birds, 500), num(d.reached, 50)]);
  if (row) { var was = s.getRange(row, 5, 1, play.length).getValues()[0]; s.getRange(row, 5, 1, play.length).setValues([play.map(function (v, i) { return Math.max(v, Number(was[i]) || 0); })]); }      // (notes may arrive out of order)
  else { s.appendRow([Utilities.formatDate(now, ZONE, 'yyyy-MM-dd'), Utilities.formatDate(now, ZONE, 'HH:mm'), d.first ? 1 : 0, d.fresh ? 1 : 0].concat(play, [text(d.country, 60) || 'Unknown', text(d.zone, 60), text(d.device, 20), text(d.system, 20), text(d.browser, 20), text(d.from, 60), text(d.lang, 20), text(d.quality, 20), text(d.version, 40), id])); row = s.getLastRow(); }
  cache.put('v-' + id, String(row), 21600); return { ok: true };
}

function room(what, cap) { var p = PropertiesService.getScriptProperties(), day = Utilities.formatDate(new Date(), ZONE, 'yyyy-MM-dd'), was = (p.getProperty(what) || '').split('|'), n = was[0] === day ? Number(was[1]) || 0 : 0; if (n >= cap) return false; p.setProperty(what, day + '|' + (n + 1)); return true; }
function num(v, most) { return Math.max(0, Math.min(most, Math.round(Number(v) || 0))); }
function plain(v) { return String(v || '').replace(/[^\w-]/g, '').slice(0, 60); }
// Words only: nothing that a stranger types may run as a formula in the sheet.
function text(v, most) { var s = String(v == null ? '' : v).replace(/[\u0000-\u0008\u000b-\u001f]/g, ' ').trim().slice(0, most); return /^[=+\-@']/.test(s) ? "'" + s : s; }
function say(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

function tab(name) {
  var book = SpreadsheetApp.getActiveSpreadsheet(), s = book.getSheetByName(name); if (s) return s;
  var head = name === 'Feedback' ? FEED : VISIT; s = book.insertSheet(name, book.getSheets().length); s.appendRow(head); s.setFrozenRows(1); band(s.getRange(1, 1, 1, head.length)).setWrap(true);
  if (name === 'Feedback') { s.setColumnWidth(1, 140); s.setColumnWidth(4, 520); s.setColumnWidth(6, 200); s.getRange('D:D').setWrap(true); s.getRange('A:A').setNumberFormat('dd mmm yyyy, hh:mm'); }
  else { s.getRange('A:A').setNumberFormat('dd mmm yyyy'); s.getRange('B:B').setNumberFormat('hh:mm'); }
  return s;
}
function band(r) { return r.setFontWeight('bold').setBackground('#e8d9b0'); }

// Run once by hand: makes the three tabs. Daily is all formulas over Visits, so it is always up to date.
function setUp() {
  var book = SpreadsheetApp.getActiveSpreadsheet(); book.setSpreadsheetTimeZone(ZONE); tab('Feedback'); tab('Visits');
  var s = book.getSheetByName('Daily') || book.insertSheet('Daily', 0); s.clear(); s.getCharts().forEach(function (c) { s.removeChart(c); });
  var q = function (cell, ask) { s.getRange(cell).setFormula('=IFERROR(QUERY(Visits!A:X, "' + ask + '", 1), "Nothing yet")'); };
  q('A20', "select A, sum(C), sum(D), count(A), sum(E), sum(F), sum(F)/sum(E), sum(N) where A is not null group by A order by A desc label A 'Day', sum(C) 'Players', sum(D) 'New players', count(A) 'Visits', sum(E) 'Visits with a flight', sum(F) 'Minutes played', sum(F)/sum(E) 'Minutes per flight visit', sum(N) 'Landmarks reached' format sum(F) '0', sum(F)/sum(E) '0.0'");
  q('J20', "select O, sum(C), sum(F) where A is not null group by O order by sum(C) desc label O 'Country', sum(C) 'Players', sum(F) 'Minutes' format sum(F) '0'");
  q('N20', "select T, sum(C), sum(F) where A is not null group by T order by sum(C) desc label T 'Came from', sum(C) 'Players', sum(F) 'Minutes' format sum(F) '0'");
  q('R20', "select Q, sum(C), sum(F) where A is not null group by Q order by sum(C) desc label Q 'Device', sum(C) 'Players', sum(F) 'Minutes' format sum(F) '0'");
  band(s.getRange('V20:W20')).setValues([['Map', 'Minutes']]); MAPS.forEach(function (m, i) { var c = String.fromCharCode(71 + i); s.getRange(21 + i, 22).setValue(m[1]); s.getRange(21 + i, 23).setFormula('=SUM(Visits!' + c + '2:' + c + ')').setNumberFormat('0'); });
  s.getRange('A21:A').setNumberFormat('dd mmm yyyy'); ['A20:H20', 'J20:L20', 'N20:P20', 'R20:T20'].forEach(function (r) { band(s.getRange(r)); }); s.getRange('A20:W20').setWrap(true).setVerticalAlignment('top');
  s.getRange('A1').setValue('Players of Gathering Winds, day by day').setFontWeight('bold').setFontSize(14);
  s.insertChart(s.newChart().asColumnChart().addRange(s.getRange('A20:B400')).setNumHeaders(1).setPosition(2, 1, 0, 6).setOption('title', 'Players per day').setOption('legend', { position: 'none' }).setOption('colors', ['#c79a3a']).setOption('width', 760).setOption('height', 350).build());
  [120, 80, 80, 80, 90, 90, 100, 90, 30, 150, 70, 70, 30, 150, 70, 70, 30, 120, 70, 70, 30, 150, 70].forEach(function (w, i) { s.setColumnWidth(i + 1, w); });
  var old = book.getSheetByName('Sheet1'); if (old && !old.getLastRow()) book.deleteSheet(old); book.setActiveSheet(s);
}
