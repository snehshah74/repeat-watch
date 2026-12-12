'use strict';
// Builds samples/sample-work-orders.csv: a made-up export of facility work orders for three invented multi-store brands.
// Everything is synthetic. Planted stories, so you can check the tool finds them:
//   1. Pinewood Pizza Co., HVAC, Northfield Mechanical: first-visit fix rate collapses from Dec 1 (equipment history not checked)
//   2. Harvest Grocers, refrigeration, Coldline Services: drops from Nov 29 (wrong part ordered)
//   3. Daybreak Cafes, plumbing, Anchor Plumbing: improves from Dec 2 (duplicate requests caught before dispatch)
//   Decoy: Daybreak Cafes lighting, Brightway Facilities has too few work orders to trust.
//   Extra: Harvest Grocers store S0417 has had repeat refrigeration visits in the last two weeks.
const CFG = {
  file: 'sample-work-orders.csv', seed: 20261211, idStart: 9100300, weekend: 0.3, handShare: 0.2, pend: [0.34, 0.14, 0.04],
  cols: ['work_order_id', 'created_date', 'client', 'trade', 'provider', 'store', 'outcome', 'reason', 'invoice_amount'],
  segs: [
    ['Pinewood Pizza Co.', 'HVAC', 24, { 'Northfield Mechanical': 5, 'Brightway Facilities': 3 }, 0.86, [180, 1400]],
    ['Pinewood Pizza Co.', 'Refrigeration', 14, { 'Coldline Services': 4, 'Brightway Facilities': 2 }, 0.82, [220, 1800]],
    ['Pinewood Pizza Co.', 'Plumbing', 12, { 'Anchor Plumbing': 3, 'Brightway Facilities': 2 }, 0.85, [110, 700]],
    ['Harvest Grocers', 'Refrigeration', 26, { 'Coldline Services': 5, 'Northfield Mechanical': 3 }, 0.84, [220, 1800]],
    ['Harvest Grocers', 'HVAC', 18, { 'Northfield Mechanical': 4, 'Brightway Facilities': 3 }, 0.82, [180, 1400]],
    ['Harvest Grocers', 'Door and lock', 10, { 'Brightway Facilities': 4 }, 0.88, [60, 380]],
    ['Daybreak Cafes', 'Plumbing', 20, { 'Anchor Plumbing': 5, 'Brightway Facilities': 3 }, 0.8, [110, 700]],
    ['Daybreak Cafes', 'Lighting', 12, { 'Brightway Facilities': 1, 'Marlow Electric': 4 }, 0.86, [70, 420]],
    ['Daybreak Cafes', 'HVAC', 12, { 'Northfield Mechanical': 4, 'Brightway Facilities': 3 }, 0.83, [180, 1400]],
  ],
  rules: [
    { c: 'Pinewood Pizza Co.', w: 'HVAC', s: 'Northfield Mechanical', from: '2026-12-01', p: 0.5, bias: ['failed', 'Equipment history not checked', 0.7] },
    { c: 'Harvest Grocers', w: 'Refrigeration', s: 'Coldline Services', from: '2026-11-29', p: 0.5, bias: ['failed', 'Wrong part ordered', 0.66] },
    { c: 'Daybreak Cafes', w: 'Plumbing', s: 'Anchor Plumbing', to: '2026-12-01', p: 0.64, bias: ['handoff', 'Duplicate of an open work order', 0.6] },
    { c: 'Daybreak Cafes', w: 'Plumbing', s: 'Anchor Plumbing', from: '2026-12-02', p: 0.93 },
  ],
  reasons: ['Wrong part ordered', 'Root cause not found', 'Equipment history not checked', 'Technician not certified for the unit', 'No access to the store', 'Duplicate of an open work order'],
  out: { completed: ['Fixed on first visit', 'Fixed on first visit', 'Completed'], handoff: ['Duplicate request', 'Cancelled as duplicate'], failed: ['Repeat visit needed', 'Repeat visit needed', 'Reopened'], noanswer: ['Open', 'Scheduled', 'Awaiting parts'] },
  row: (o, c) => ['WO' + c.next(), o.dstr, o.client, o.wf, o.sub, 'S0' + (100 + Math.floor(c.rnd() * 300)), o.outWord, o.reason, (Math.round((o.extra[0] + c.rnd() * (o.extra[1] - o.extra[0])) * 100) / 100).toFixed(2)],
  tail: (rows, c) => {
    for (let i = 0; i < 9; i++) rows.push(['WO' + c.next(), new Date(c.END - i * c.DAY).toISOString().slice(0, 10), 'Daybreak Cafes', 'Lighting', 'Brightway Facilities', 'S0' + (200 + i), i < 7 ? 'Repeat visit needed' : 'Fixed on first visit', 'Wrong part ordered', '140.00']);
    // One store with repeated refrigeration visits in the last two weeks.
    [1, 3, 5, 8, 10].forEach(k => rows.push(['WO' + c.next(), new Date(c.END - k * c.DAY).toISOString().slice(0, 10), 'Harvest Grocers', 'Refrigeration', 'Coldline Services', 'S0417', 'Repeat visit needed', 'Root cause not found', '640.00']));
    rows.push(['WO' + c.next(), '', 'Harvest Grocers', 'HVAC', 'Northfield Mechanical', 'S0150', 'Fixed on first visit', '', '150.00']);
    rows.push(['WO' + c.next(), 'not a date', 'Harvest Grocers', 'HVAC', 'Northfield Mechanical', 'S0151', 'Repeat visit needed', 'Wrong part ordered', '$1,200.00']);
  },
};
const fs = require('fs'), path = require('path');
let seed = CFG.seed; const rnd = () => { seed |= 0; seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const pick = a => a[Math.floor(rnd() * a.length)]; const wpick = o => { let r = rnd() * Object.values(o).reduce((a, b) => a + b, 0); for (const k in o) { if ((r -= o[k]) < 0) return k; } return Object.keys(o)[0]; };
const END = Date.UTC(2026, 11, 8), DAY = 864e5;
const rows = [CFG.cols]; let n = CFG.idStart;
const ctx = { rnd, pick, wpick, END, DAY, next: () => n++ };
for (let d = 27; d >= 0; d--) {
  const day = END - d * DAY, dstr = new Date(day).toISOString().slice(0, 10), dow = new Date(day).getUTCDay();
  for (const seg of CFG.segs) {
    const [client, wf, perDay, sw, baseRate, extra] = seg;
    if (CFG.skipDay && CFG.skipDay(dow, client, dstr)) continue;
    const count = Math.round(perDay * (0.92 + rnd() * 0.16) * ([0, 6].includes(dow) ? CFG.weekend : 1));
    for (let i = 0; i < count; i++) {
      const sub = wpick(sw);
      if ((CFG.stop || []).some(s => s.c === client && s.s === sub && dstr > s.after)) continue;
      let p = baseRate + (rnd() - 0.5) * 0.03, bias = null;
      for (const r of CFG.rules) if (r.c === client && r.w === wf && (!r.s || r.s === sub) && (!r.from || dstr >= r.from) && (!r.to || dstr <= r.to)) { p = r.p; if (r.bias) bias = r.bias; }
      let pending = d <= 2 ? CFG.pend[0] : d <= 6 ? CFG.pend[1] : CFG.pend[2];
      for (const r of CFG.pendRules || []) if (r.c === client && r.w === wf && (!r.s || r.s === sub) && d >= r.minD) pending = r.p;
      let outcome, reason = '';
      if (rnd() < pending) outcome = 'noanswer';
      else if (rnd() < p) outcome = 'completed';
      else { outcome = rnd() < CFG.handShare ? 'handoff' : 'failed'; if (bias && rnd() < bias[2]) { outcome = bias[0]; reason = bias[1]; } else reason = pick(CFG.reasons); }
      if (outcome === 'completed' || outcome === 'noanswer') reason = '';
      rows.push(CFG.row({ dstr, client, wf, sub, outcome, outWord: pick(CFG.out[outcome]), reason, extra }, ctx));
    }
  }
}
(CFG.tail || (() => {}))(rows, ctx);
const esc = v => (/[",\n]/.test(String(v)) ? '"' + String(v).replace(/"/g, '""') + '"' : String(v));
fs.writeFileSync(path.join(__dirname, CFG.file), rows.map(r => r.map(esc).join(',')).join('\n') + '\n');
console.log('wrote ' + CFG.file + ' with ' + (rows.length - 1) + ' rows');
