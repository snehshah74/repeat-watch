'use strict';
// Rules for checking a new facilities work order. Runs in the browser and on the server. Sample data is invented.
const TRADES = ['refrigeration', 'hvac', 'plumbing', 'electrical', 'lighting', 'doors', 'roofing', 'kitchen', 'pest', 'cleaning', 'fire', 'general'];
const PRIORITY = ['P1', 'P2', 'P3'];
const LABEL = { refrigeration: 'Refrigeration', hvac: 'HVAC', plumbing: 'Plumbing', electrical: 'Electrical', lighting: 'Lighting', doors: 'Doors and entrances', roofing: 'Roofing', kitchen: 'Kitchen equipment', pest: 'Pest control', cleaning: 'Cleaning', fire: 'Fire and life safety', general: 'General repair' };
const PRIO = { P1: { name: 'Emergency', response: '2 hours', nte: 1500 }, P2: { name: 'Urgent', response: '24 hours', nte: 800 }, P3: { name: 'Routine', response: '5 days', nte: 400 } };
const NTE_TRADE = { refrigeration: 1.6, hvac: 1.4, roofing: 1.5, kitchen: 1.2, fire: 1.3, plumbing: 1.1, electrical: 1.1, doors: 1, lighting: 0.8, pest: 0.6, cleaning: 0.5, general: 0.7 };
const KW = {
  refrigeration: 'cooler "walk-in" freezer fridge refrigerator refrigeration compressor condenser evaporator "box temp" "case" merchandiser',
  hvac: 'hvac "a/c" ac rtu rooftop furnace heat heater thermostat "air conditioning" cooling vent',
  plumbing: 'toilet sink drain clog leak pipe plumbing "water heater" faucet restroom sewage',
  electrical: 'outlet breaker power electrical panel wiring sparks',
  lighting: 'light lights bulb lamp "parking lot light" lighting fixture sign signage',
  doors: 'door doors entrance "automatic door" "sliding door" lock gate dock',
  roofing: 'roof roofing skylight gutter "roof leak" "leak over"',
  kitchen: 'fryer oven grill "ice machine" dishwasher range hood griddle mixer slicer',
  pest: 'roaches roach mice mouse rodent pests flies ants',
  cleaning: 'floor spill janitorial dirty trash dumpster',
  fire: 'sprinkler "fire alarm" "exit sign" extinguisher "emergency light" "fire panel"',
  general: 'paint wall drywall shelf shelving cabinet ceiling tile',
};
const W = {}; Object.keys(KW).forEach(t => { W[t] = (KW[t].match(/"[^"]+"|\S+/g) || []).map(s => s.replace(/"/g, '')); });
const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const has = (t, w) => new RegExp('(^|[^a-z])' + esc(w) + '([^a-z]|$)', 'i').test(t);
const ASSETS = ['walk-in cooler', 'walk-in freezer', 'ice machine', 'rooftop unit', 'rtu', 'automatic door', 'sliding door', 'front entrance', 'parking lot light', 'water heater', 'fryer', 'dishwasher', 'exit sign', 'sprinkler', 'compressor', 'display case', 'freezer', 'cooler', 'restroom', 'roof', 'thermostat', 'hood', 'door'];
const clean = s => String(s || '').replace(/\s+/g, ' ').trim();
const norm = s => s.toLowerCase().replace(/[^a-z0-9 ]/g, ' ');
const STOP = new Set('the a an is was are in on at to of and for it its my our this that with not now still again has have had store need needs please fix repair issue broken'.split(' '));
const toks = s => new Set(norm(s).split(/\s+/).filter(w => w.length > 2 && !STOP.has(w)));

const sameAsset = (a, b) => { const A = String(a).split(/\s+/), B = String(b).split(/\s+/); return a === b || (A.length > 1 && B.length > 1 && A[A.length - 1] === B[B.length - 1] && A.slice(0, -1).some(w => B.includes(w))); };
function detectStore(t) { const m = t.match(/\b(?:store|site|location|#)\s*#?\s*0*(\d{2,4})\b/i) || t.match(/\bS0*(\d{2,4})\b/); return m ? 'S' + String(m[1]).padStart(4, '0') : ''; }
function analyze(text, data, opts) {
  data = data || SAMPLE; opts = opts || {}; const t = clean(text), low = t.toLowerCase(), store = detectStore(t) || knownStore(t, data);
  const scores = {}; TRADES.forEach(k => { scores[k] = 0; W[k].forEach(w => { if (has(low, w)) scores[k] += w.includes(' ') ? 2 : 1; }); });
  const rank = TRADES.filter(k => scores[k] > 0).sort((a, b) => scores[b] - scores[a]); let trade = rank[0] || 'general';
  if (/ice machine/.test(low)) trade = 'kitchen'; if (/(parking lot|exit|emergency) light/.test(low)) trade = /exit|emergency/.test(low) ? 'fire' : 'lighting'; if (/roof/.test(low) && /leak/.test(low)) trade = 'roofing';
  if (opts.trade && TRADES.includes(opts.trade)) trade = opts.trade;
  const asset = (opts.asset && low.includes(String(opts.asset).toLowerCase()) ? String(opts.asset).toLowerCase() : '') || ASSETS.find(a => low.includes(a)) || '';
  const flags = []; let priority = 'P3';
  const food = /(product|food|inventory)[^.]*(warm|spoil|thaw|melt)|(\b4[1-9]|\b[5-9]\d)\s*(degrees|°|f\b)[^.]*(cooler|freezer|box)|(cooler|freezer|box|walk-in)[^.]*(\b4[1-9]|\b[5-9]\d)\s*(degrees|°)/i.test(t);
  const closed = /(closed|cannot (open|operate)|can'?t (open|operate)|shut down|evacuat|no power (to|in) (the )?store|store (is )?(dark|without power))/i.test(t);
  const hazard = /(sparks|smoke|gas smell|flood|sewage|exposed wire|fell|ceiling (collaps|sagging)|slip|water on the floor|buckets)/i.test(t) || (trade === 'fire' && /(not working|out|failed|alarm)/i.test(t));
  const secure = /(stuck open|won'?t (lock|close)|cannot (lock|secure))/i.test(t) && trade === 'doors';
  if (food) { priority = 'P1'; flags.push('Food safety risk'); }
  if (closed) { priority = 'P1'; flags.push('Store cannot operate'); }
  if (hazard && priority !== 'P1') { priority = trade === 'roofing' || trade === 'plumbing' ? 'P2' : 'P1'; flags.push('Safety hazard'); }
  if (secure && priority === 'P3') { priority = 'P2'; flags.push('Store cannot be secured'); }
  if (priority === 'P3' && /(not working|isn'?t working|stopped|broken|out)\b/i.test(t) && ['refrigeration', 'hvac', 'kitchen'].includes(trade)) priority = 'P2';
  if (priority === 'P3' && /light/.test(low) && /(parking|lot|entrance|dark|night)/.test(low)) { priority = 'P2'; flags.push('Customer safety after dark'); }
  if (opts.priority && PRIORITY.includes(opts.priority)) { if (PRIORITY.indexOf(opts.priority) < PRIORITY.indexOf(priority) || (!flags.length && priority !== 'P1')) priority = opts.priority; }
  const mentionsRepeat = /(again|still|came back|last (week|tuesday|monday|wednesday|thursday|friday)|was here|said it was fixed|already (came|fixed))/i.test(t);
  // duplicates among open work orders at this store
  const ti = toks(t), dups = [];
  (data.open || []).filter(o => store && o.store === store).forEach(o => {
    let s = 0; if (o.trade === trade) s += 30; if (asset && o.asset && sameAsset(o.asset, asset)) s += 40;
    const oi = toks(o.summary + ' ' + (o.asset || '')); let inter = 0; ti.forEach(w => { if (oi.has(w)) inter++; }); const uni = new Set([...ti, ...oi]).size || 1; s += Math.round(30 * inter / uni * 2.2 > 30 ? 30 : 30 * inter / uni * 2.2);
    if (s >= 40) dups.push({ wo: o, score: Math.min(s, 99) });
  });
  dups.sort((a, b) => b.score - a.score);
  if (opts.dupId) { const i = dups.findIndex(d => d.wo.id === opts.dupId); const o = (data.open || []).find(x => x.id === opts.dupId && x.store === store); if (i > 0) dups.unshift(dups.splice(i, 1)[0]); else if (i < 0 && o && o.trade === trade) dups.unshift({ wo: o, score: 60 }); }
  let dupLevel = dups.length ? (dups[0].score >= 70 ? 'likely' : 'possible') : 'none';
  if (opts.isDup === true && dups.length) dupLevel = 'likely'; else if (opts.isDup === false && dupLevel === 'likely') dupLevel = 'possible';
  // repeat visits
  const since = days => data.history.filter(h => store && h.store === store && h.trade === trade && h.daysAgo <= days);
  const rep30 = since(30), repAsset = rep30.filter(h => asset && h.asset && sameAsset(h.asset, asset));
  const visits = (repAsset.length ? repAsset : rep30).sort((a, b) => a.daysAgo - b.daysAgo);
  let repeat = 'none'; if (opts.escalate && visits.length >= 1) repeat = 'escalate'; else if (visits.length >= 3 || (visits.length >= 2 && mentionsRepeat)) repeat = 'escalate'; else if (visits.length >= 1 && (mentionsRepeat || visits.length >= 2)) repeat = 'repeat'; else if (visits.length === 1) repeat = 'recent';
  const r = { text: t, store, trade, asset, priority, flags: Array.from(new Set(flags)), mentionsRepeat, dups: dups.slice(0, 3), dupLevel, visits, repeat, why: '' };
  return finalize(r);
}
const CHECK = {
  refrigeration: [['Check-in at the store inside the response window', 'Proves the visit happened when it was dispatched.'], ['Photo of the unit data plate or asset tag', 'Confirms the right unit was worked on.'], ['Box temperature before and after', 'Shows whether the fix held, in numbers.'], ['Root cause in one sentence, not "checked unit"', 'A vague note is how the same visit gets bought twice.'], ['Part numbers and a photo of each replaced part', 'Shows what was actually changed.'], ['Manager sign-off on site', 'Closes the loop with the store.']],
  hvac: [['Check-in at the store inside the response window', 'Proves the visit happened when it was dispatched.'], ['Photo of the unit data plate', 'Confirms the right unit.'], ['Supply and return air temperatures before and after', 'Shows cooling or heating actually recovered.'], ['Filter and coil condition noted', 'Common cause of repeat calls.'], ['Root cause in one sentence', 'Avoids "reset and left".'], ['Manager sign-off on site', 'Closes the loop with the store.']],
  plumbing: [['Check-in at the store inside the response window', 'Proves the visit happened when it was dispatched.'], ['Before and after photos of the fixture', 'Shows the fix.'], ['Water shut-off or leak source identified', 'Prevents a second call.'], ['Parts used with numbers', 'Shows what changed.'], ['Manager sign-off on site', 'Closes the loop with the store.']],
  electrical: [['Check-in at the store inside the response window', 'Proves the visit happened when it was dispatched.'], ['Photo of the panel or fixture before and after', 'Shows the work.'], ['Circuit or breaker identified', 'Prevents a repeat trip.'], ['Parts used with numbers', 'Shows what changed.'], ['Manager sign-off on site', 'Closes the loop with the store.']],
  lighting: [['Check-in at the store', 'Proves the visit happened.'], ['Photo of the fixture before and after, at night if outdoors', 'Shows it works when it matters.'], ['Lamp or driver replaced, with part number', 'Shows what changed.'], ['Manager sign-off or a time-stamped photo', 'Closes the loop.']],
  doors: [['Check-in at the store inside the response window', 'Proves the visit happened when it was dispatched.'], ['Photo of the door and sensor or operator', 'Shows what was worked on.'], ['Door tested open, closed and locked, with a short video', 'A door that cannot lock is a security problem.'], ['Parts used with numbers', 'Shows what changed.'], ['Manager sign-off on site', 'Closes the loop with the store.']],
  roofing: [['Check-in at the store inside the response window', 'Proves the visit happened when it was dispatched.'], ['Photos of the leak source on the roof and the interior damage', 'Ties the repair to the leak.'], ['Temporary or permanent repair stated', 'Sets expectations for a second visit.'], ['Moisture check around the area', 'Hidden water causes the repeat call.'], ['Manager sign-off on site', 'Closes the loop with the store.']],
  kitchen: [['Check-in at the store inside the response window', 'Proves the visit happened when it was dispatched.'], ['Photo of the equipment data plate', 'Confirms the right machine.'], ['Test run photo or video after the fix', 'Shows it works.'], ['Parts used with numbers', 'Shows what changed.'], ['Manager sign-off on site', 'Closes the loop with the store.']],
  pest: [['Check-in at the store', 'Proves the visit happened.'], ['Areas treated and product used', 'Required for the service record.'], ['Photos of activity found', 'Shows the problem was real.'], ['Follow-up date', 'Prevents a repeat call.'], ['Manager sign-off on site', 'Closes the loop with the store.']],
  cleaning: [['Check-in at the store', 'Proves the visit happened.'], ['Before and after photos', 'Shows the result.'], ['Manager sign-off on site', 'Closes the loop with the store.']],
  fire: [['Check-in at the store inside the response window', 'Proves the visit happened when it was dispatched.'], ['Photo of the device and its tag', 'Confirms the right device.'], ['Test result recorded', 'Required for the inspection record.'], ['Impairment notice left if the system is down', 'Life safety rule.'], ['Manager sign-off on site', 'Closes the loop with the store.']],
  general: [['Check-in at the store', 'Proves the visit happened.'], ['Before and after photos', 'Shows the work.'], ['Manager sign-off on site', 'Closes the loop with the store.']],
};
const ordinal = n => n + (n % 100 >= 11 && n % 100 <= 13 ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] || 'th'));
function finalize(r) {
  r.label = LABEL[r.trade]; r.response = PRIO[r.priority].response; r.prioName = PRIO[r.priority].name;
  r.nte = Math.round(PRIO[r.priority].nte * NTE_TRADE[r.trade] / 50) * 50;
  r.checklist = CHECK[r.trade].map(x => ({ item: x[0], why: x[1] }));
  if (r.repeat === 'escalate' || r.repeat === 'repeat') r.checklist.unshift({ item: 'Technician reads the notes from the last ' + r.visits.length + ' visit' + (r.visits.length > 1 ? 's' : '') + ' first', why: 'The same fix has not held. Do not start from zero.' });
  if (r.repeat === 'escalate') r.checklist.push({ item: 'Call the account manager if the cause is not found on this visit', why: 'Three visits in 30 days is a pattern, not bad luck.' });
  const where = r.store || 'store not given'; const top = r.dups[0];
  r.verdict = r.dupLevel === 'likely' ? 'Probably a duplicate of ' + top.wo.id + (top.wo.status === 'Dispatched' ? ', which is already dispatched. Add a note and ask for the technician\'s ETA' : '. Add a note to it') + ' instead of dispatching again.' + (r.priority === 'P1' ? ' If no technician has arrived within ' + r.response + ', escalate.' : '') : r.dupLevel === 'possible' ? 'May be related to ' + top.wo.id + '. Check with the store before creating a new work order.' : 'No open work order matches. Safe to create.';
  r.repeatNote = r.repeat === 'escalate' ? 'This is the ' + ordinal(r.visits.length + 1) + ' visit for the same problem in 30 days. Send a senior technician and require a root cause.' : r.repeat === 'repeat' ? 'Another visit for the same problem within 30 days. Ask for a root cause, not a reset.' : r.repeat === 'recent' ? 'One visit for this in the last 30 days (' + r.visits[0].daysAgo + ' days ago). Check what was done.' : 'No visits for this in the last 30 days.';
  const action = r.dupLevel === 'likely' ? 'hold' : 'dispatch'; r.action = action;
  r.dispatchText = action === 'hold' ? '' : (r.priority + ' ' + r.label.toLowerCase() + ', ' + where + (r.asset ? ', ' + r.asset : '') + '.\nProblem: ' + r.text.slice(0, 220) + '\nRespond within ' + r.response + '. Not to exceed $' + r.nte + ' without approval.\n' + (r.repeat === 'escalate' || r.repeat === 'repeat' ? 'Repeat problem: ' + r.visits.map(v => v.daysAgo + ' days ago: ' + v.note).join('; ') + '. Find the cause.\n' : '') + 'To close the visit, submit:\n' + r.checklist.map((c, i) => (i + 1) + '. ' + c.item).join('\n'));
  return r;
}
const SAMPLE = {
  open: [
    { id: 'WO-5530', store: 'S0417', trade: 'refrigeration', asset: 'walk-in cooler', summary: 'Walk-in cooler temperature high', status: 'Dispatched', opened: '2026-12-10' },
    { id: 'WO-5512', store: 'S0417', trade: 'lighting', asset: 'sign', summary: 'Pylon sign half dark', status: 'Scheduled', opened: '2026-12-06' },
    { id: 'WO-5541', store: 'S0233', trade: 'hvac', asset: 'rooftop unit', summary: 'Rooftop unit short cycling', status: 'New', opened: '2026-12-11' },
    { id: 'WO-5498', store: 'S0102', trade: 'kitchen', asset: 'fryer', summary: 'Fryer will not hold temperature', status: 'Dispatched', opened: '2026-12-08' },
  ],
  history: [
    { store: 'S0417', trade: 'refrigeration', asset: 'walk-in cooler', daysAgo: 3, note: 'reset controller, temperature normal' },
    { store: 'S0417', trade: 'refrigeration', asset: 'walk-in cooler', daysAgo: 11, note: 'cleaned condenser coil' },
    { store: 'S0417', trade: 'refrigeration', asset: 'walk-in cooler', daysAgo: 24, note: 'checked unit' },
    { store: 'S0233', trade: 'doors', asset: 'automatic door', daysAgo: 9, note: 'adjusted sensor' },
    { store: 'S0233', trade: 'roofing', asset: 'roof', daysAgo: 40, note: 'patched membrane over aisle 4' },
    { store: 'S0102', trade: 'kitchen', asset: 'ice machine', daysAgo: 18, note: 'descaled' },
  ],
  examples: [
    { id: 'E1', label: 'Cooler warming, tech was just here', text: 'Store 0417: the walk-in cooler is at 46 degrees and product is starting to warm. A tech was here Tuesday and said it was fixed.' },
    { id: 'E2', label: 'Front door stuck open', text: 'Store 0233 front entrance automatic door is stuck open and cold air is pouring in. We cannot close it.' },
    { id: 'E3', label: 'Ice machine down', text: 'Store 0102 the ice machine is not making ice. Not urgent, fryer line is fine.' },
    { id: 'E4', label: 'Parking lot light', text: 'Store 0417 parking lot light near the east entrance is out and it is dark by 5.' },
    { id: 'E5', label: 'Roof leak over aisle', text: 'Store 0233 roof leak over aisle 6, we have buckets out and water on the floor.' },
  ],
};
// ---- Real exports: column matching, repeat-visit report, history for the checker ----
const normStore = s => { s = String(s == null ? '' : s).trim().toUpperCase().replace(/\s+/g, ' '); const m = s.match(/^(?:STORE|SITE|LOC(?:ATION)?|#)?\s*S?#?\s*0*(\d{1,6})$/); return m ? 'S' + m[1].padStart(4, '0') : s.slice(0, 40); };
function knownStore(t, data) {
  const low = ' ' + norm(t) + ' ', seen = new Set(); let hit = '';
  ((data && data.open) || []).concat((data && data.history) || []).forEach(o => { if (o.store) seen.add(o.store); });
  seen.forEach(st => { if (hit || /^S\d{4}$/.test(st)) return; const k = norm(st).trim(); if (k.length >= 3 && low.includes(' ' + k + ' ')) hit = st; });
  return hit;
}
function splitCSV(text) {
  text = String(text || '').replace(/^﻿/, ''); const first = text.split(/\r?\n/)[0] || '';
  const cnt = c => (first.match(new RegExp(c === '\t' ? '\t' : '\\' + c, 'g')) || []).length; const d = [',', '\t', ';'].sort((a, b) => cnt(b) - cnt(a))[0];
  const rows = []; let row = [], cur = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
    else if (c === '"') q = true; else if (c === d) { row.push(cur); cur = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cur); cur = ''; if (row.some(x => x.trim() !== '')) rows.push(row); row = []; if (rows.length > 60001) break; }
    else cur += c;
  }
  row.push(cur); if (row.some(x => x.trim() !== '')) rows.push(row); return rows;
}
const SYN = {
  id: ['id', 'wo', 'woid', 'wonumber', 'workorder', 'workorderid', 'workordernumber', 'wo#', 'ticket', 'ticketnumber', 'ticketid', 'number', 'reference', 'ref', 'order', 'ordernumber', 'case', 'caseid'],
  store: ['store', 'storenumber', 'storeid', 'storeno', 'site', 'siteid', 'sitenumber', 'sitename', 'location', 'locationid', 'locationname', 'locationnumber', 'facility', 'property', 'branch', 'restaurant', 'unitnumber'],
  trade: ['trade', 'category', 'problemtype', 'type', 'service', 'servicetype', 'discipline', 'workcategory', 'issuetype', 'problemcode', 'scope', 'workcode', 'subcategory', 'tradetype'],
  asset: ['asset', 'assetname', 'equipment', 'equipmentname', 'assettype', 'equipmenttype', 'assetid', 'equip'],
  summary: ['summary', 'description', 'problem', 'problemdescription', 'details', 'issue', 'notes', 'shortdescription', 'workdescription', 'title', 'comments', 'workrequested', 'requestdescription'],
  status: ['status', 'state', 'workorderstatus', 'wostatus', 'orderstatus', 'ticketstatus'],
  opened: ['opened', 'opendate', 'openeddate', 'created', 'createddate', 'createdon', 'datecreated', 'dateopened', 'requested', 'requestdate', 'requesteddate', 'reported', 'reporteddate', 'calldate', 'date', 'createdat', 'creationdate', 'submitted', 'submitteddate'],
  done: ['completed', 'completeddate', 'completedon', 'completiondate', 'datecompleted', 'closed', 'closeddate', 'closedon', 'dateclosed', 'resolved', 'resolveddate', 'checkout', 'checkoutdate', 'finished', 'finisheddate', 'servicedate', 'visitdate', 'completedat', 'closedat'],
  vendor: ['vendor', 'vendorname', 'provider', 'providername', 'serviceprovider', 'contractor', 'contractorname', 'supplier', 'assignedto', 'company', 'servicecompany'],
  cost: ['cost', 'amount', 'total', 'totalcost', 'invoice', 'invoiceamount', 'invoicetotal', 'invoicedamount', 'spend', 'price', 'charge', 'billed', 'billedamount', 'actualcost', 'approvedamount'],
};
const hkey = h => String(h || '').toLowerCase().replace(/[^a-z0-9#]/g, '');
function mapColumns(header) {
  const keys = header.map(hkey), used = new Set(), map = {};
  const order = ['store', 'id', 'opened', 'done', 'status', 'trade', 'asset', 'vendor', 'cost', 'summary'];
  order.forEach(f => { const i = keys.findIndex((k, j) => !used.has(j) && SYN[f].includes(k)); if (i >= 0) { map[f] = i; used.add(i); } });
  const loose = { store: ['store', 'site', 'location'], opened: ['created', 'opened', 'requested', 'reported'], done: ['complet', 'closed', 'resolved'], vendor: ['vendor', 'provider', 'contractor'], cost: ['cost', 'amount', 'invoice'], trade: ['trade', 'categor'], asset: ['asset', 'equipment'], summary: ['descr', 'problem', 'summary'], status: ['status'], id: ['workorder', 'ticket'] };
  order.forEach(f => { if (map[f] != null) return; const i = keys.findIndex((k, j) => !used.has(j) && loose[f].some(w => k.includes(w))); if (i >= 0) { map[f] = i; used.add(i); } });
  return map;
}
function parseDate(v) {
  v = String(v == null ? '' : v).trim(); if (!v) return '';
  let y, m, d, a;
  if ((a = v.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/))) { y = +a[1]; m = +a[2]; d = +a[3]; }
  else if ((a = v.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4}|\d{2})/))) { m = +a[1]; d = +a[2]; y = +a[3]; if (y < 100) y += 2000; }
  else return '';
  const t = Date.UTC(y, m - 1, d); const x = new Date(t); if (x.getUTCFullYear() !== y || x.getUTCMonth() !== m - 1 || x.getUTCDate() !== d) return '';
  return x.toISOString().slice(0, 10);
}
const dnum = s => { const m = String(s || '').match(/^(\d{4})-(\d{2})-(\d{2})$/); return m ? Math.floor(Date.UTC(+m[1], +m[2] - 1, +m[3]) / 864e5) : null; };
const money = v => { const n = parseFloat(String(v == null ? '' : v).replace(/[^0-9.\-]/g, '')); return isFinite(n) && n >= 0 ? n : 0; };
function tradeOf(cat, summary) {
  const c = norm(cat).trim(); const direct = TRADES.find(k => c === k || c === (LABEL[k] || '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').trim());
  if (direct) return direct; const low = clean(cat + ' ' + summary).toLowerCase(); let best = 'general', bs = 0;
  TRADES.forEach(k => { let sc = 0; W[k].forEach(w => { if (has(low, w)) sc += w.includes(' ') ? 2 : 1; }); if (sc > bs) { bs = sc; best = k; } });
  if (/ice machine/.test(low)) best = 'kitchen'; return best;
}
function parseOrders(text) {
  const rows = splitCSV(text); if (rows.length < 2) return { error: 'The file needs a header row and at least one work order.' };
  const header = rows[0].map(h => h.trim()), map = mapColumns(header), missing = [];
  if (map.store == null) missing.push('a store or site column');
  if (map.opened == null && map.done == null) missing.push('a date column (created or completed)');
  if (map.trade == null && map.summary == null && map.asset == null) missing.push('a category, description or equipment column');
  if (missing.length) return { error: 'I could not find ' + missing.join(', ') + '. Columns in your file: ' + header.filter(Boolean).slice(0, 14).join(', ') + '.' };
  const orders = []; let skipped = 0;
  rows.slice(1, 60001).forEach((r, i) => {
    const g = f => map[f] == null ? '' : String(r[map[f]] == null ? '' : r[map[f]]).trim();
    const store = normStore(g('store')); const opened = parseDate(g('opened')), done = parseDate(g('done'));
    if (!store || (!opened && !done)) { skipped++; return; }
    const st = g('status').toLowerCase(); let status;
    if (/cancel|void|reject|declin|duplicate/.test(st)) status = 'cancelled';
    else if (map.status != null && st) status = /complete|closed|done|resolved|invoiced|paid|finish|verified|checked out/.test(st) ? 'done' : 'open';
    else status = 'done';
    if (status === 'done' && map.status != null && !st && !done) status = 'open';
    const summary = clean(g('summary')).slice(0, 200), cat = g('trade'), low = (summary + ' ' + g('asset')).toLowerCase();
    const asset = (clean(g('asset')).toLowerCase().slice(0, 60)) || ASSETS.find(a => low.includes(a)) || '';
    orders.push({ id: g('id') || ('row' + (i + 2)), store, trade: tradeOf(cat, summary + ' ' + g('asset')), asset, summary, status, opened: opened || done, done: done || (status === 'done' ? opened : ''), vendor: clean(g('vendor')).slice(0, 60), cost: money(g('cost')) });
  });
  if (!orders.length) return { error: 'No work orders could be read. Check that the date columns hold dates like 2026-12-01 or 12/1/2026.' };
  const mapping = {}; Object.keys(map).forEach(f => { mapping[f] = header[map[f]]; });
  return { orders, mapping, skipped, total: rows.length - 1 };
}
function repeatReport(orders, today, opts) {
  opts = opts || {}; const win = opts.window || 30, T = dnum(today);
  const visits = orders.filter(o => o.status === 'done' && dnum(o.done || o.opened) != null && (T == null || dnum(o.done || o.opened) <= T));
  const buckets = {};
  visits.forEach(o => { const k = o.store + '|' + o.trade; (buckets[k] = buckets[k] || []).push(o); });
  const clusters = [], callbacks = {}, vcount = {};
  visits.forEach(o => { if (o.vendor) vcount[o.vendor] = (vcount[o.vendor] || 0) + 1; });
  Object.keys(buckets).forEach(k => {
    const subs = [];
    buckets[k].forEach(o => { let s = o.asset ? subs.find(x => x.asset && sameAsset(x.asset, o.asset)) : subs.find(x => !x.asset); if (!s) { s = { asset: o.asset, list: [] }; subs.push(s); } s.list.push(o); });
    subs.forEach(sub => {
      const list = sub.list.slice().sort((a, b) => dnum(a.done || a.opened) - dnum(b.done || b.opened)); let chain = [list[0]];
      const flush = () => { if (chain.length >= 2) {
        const first = chain[0], vs = chain.map(v => ({ id: v.id, date: v.done || v.opened, vendor: v.vendor, cost: v.cost, summary: v.summary }));
        const repeatCost = chain.slice(1).reduce((t, v) => t + v.cost, 0), totalCost = chain.reduce((t, v) => t + v.cost, 0), vendors = Array.from(new Set(chain.map(v => v.vendor).filter(Boolean)));
        const span = dnum(vs[vs.length - 1].date) - dnum(vs[0].date);
        clusters.push({ store: first.store, trade: first.trade, label: LABEL[first.trade], asset: sub.asset || '', visits: vs, count: chain.length, repeatCount: chain.length - 1, span, repeatCost, totalCost, vendors, sameVendor: vendors.length === 1, last: vs[vs.length - 1].date });
        for (let i = 0; i < chain.length - 1; i++) if (chain[i].vendor) callbacks[chain[i].vendor] = (callbacks[chain[i].vendor] || 0) + 1;
      } };
      for (let i = 1; i < list.length; i++) { if (dnum(list[i].done || list[i].opened) - dnum(list[i - 1].done || list[i - 1].opened) <= win) chain.push(list[i]); else { flush(); chain = [list[i]]; } }
      flush();
    });
  });
  clusters.sort((a, b) => b.repeatCost - a.repeatCost || b.repeatCount - a.repeatCount || (dnum(b.last) - dnum(a.last)));
  const repeatVisits = clusters.reduce((t, c) => t + c.repeatCount, 0), repeatCost = clusters.reduce((t, c) => t + c.repeatCost, 0);
  const vendors = Object.keys(vcount).filter(v => vcount[v] >= 5).map(v => ({ vendor: v, visits: vcount[v], callbacks: callbacks[v] || 0, rate: (callbacks[v] || 0) / vcount[v] })).sort((a, b) => b.rate - a.rate || b.visits - a.visits);
  const st = {}; clusters.forEach(c => { st[c.store] = (st[c.store] || 0) + c.repeatCount; });
  const stores = Object.keys(st).map(k => ({ store: k, repeats: st[k] })).sort((a, b) => b.repeats - a.repeats).slice(0, 5);
  const dates = visits.map(o => o.done || o.opened).sort();
  return { window: win, visits: visits.length, repeatVisits, repeatCost, share: visits.length ? repeatVisits / visits.length : 0, clusters, vendors, stores, hasCost: visits.some(o => o.cost > 0), from: dates[0] || '', to: dates[dates.length - 1] || '' };
}
function clusterNote(c) {
  const fmtd = d => { const x = new Date(dnum(d) * 864e5); return x.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }); };
  const money0 = n => '$' + Math.round(n).toLocaleString('en-US');
  return c.store + ' ' + (c.asset || c.label.toLowerCase()) + ': ' + c.count + ' visits in ' + c.span + ' days (' + c.visits.map(v => fmtd(v.date)).join(', ') + ')' + (c.vendors.length ? ' by ' + c.vendors.join(' and ') : '') + (c.repeatCost ? '. The repeat visits cost ' + money0(c.repeatCost) + '.' : '.') + ' Ask for a root cause report before sending anyone else' + (c.sameVendor && c.vendors.length ? ', and ask ' + c.vendors[0] + ' why the first fix did not hold.' : '.');
}
function toData(orders, today, store, cap) {
  cap = cap || 300;
  const T = dnum(today); const keep = o => !store || o.store === store;
  const open = orders.filter(o => o.status === 'open' && keep(o)).slice(0, cap).map(o => ({ id: String(o.id).slice(0, 30), store: o.store, trade: o.trade, asset: o.asset, summary: o.summary, status: 'Open', opened: o.opened }));
  const history = orders.filter(o => o.status === 'done' && keep(o) && T != null && dnum(o.done || o.opened) != null && T - dnum(o.done || o.opened) >= 0 && T - dnum(o.done || o.opened) <= 90).slice(0, cap).map(o => ({ store: o.store, trade: o.trade, asset: o.asset, daysAgo: T - dnum(o.done || o.opened), note: clean((o.vendor ? o.vendor + ': ' : '') + o.summary).slice(0, 120) }));
  return { open, history };
}
function cleanData(d) {
  if (!d || !Array.isArray(d.open) || !Array.isArray(d.history)) return null;
  const S = (v, n) => String(v == null ? '' : v).slice(0, n);
  const open = d.open.slice(0, 300).map(o => ({ id: S(o.id, 30), store: S(o.store, 40), trade: TRADES.includes(o.trade) ? o.trade : 'general', asset: S(o.asset, 60), summary: S(o.summary, 200), status: S(o.status, 20) || 'Open', opened: S(o.opened, 10) }));
  const history = d.history.slice(0, 400).filter(h => isFinite(+h.daysAgo)).map(h => ({ store: S(h.store, 40), trade: TRADES.includes(h.trade) ? h.trade : 'general', asset: S(h.asset, 60), daysAgo: Math.max(0, Math.round(+h.daysAgo)), note: S(h.note, 120) }));
  return { open, history };
}
function sampleCSV(today) {
  const T = dnum(today) != null ? dnum(today) : dnum('2026-12-11'), day = n => new Date((T - n) * 864e5).toISOString().slice(0, 10);
  const rows = [['Work Order #', 'Site', 'Category', 'Equipment', 'Description', 'Status', 'Created', 'Completed', 'Vendor', 'Invoice Total']];
  let n = 4100; const add = (site, cat, eq, desc, ago, vendor, cost, open) => { n++; rows.push(['WO-' + n, site, cat, eq, desc, open ? 'Dispatched' : 'Completed', day(ago + 1), open ? '' : day(ago), open ? '' : vendor, open ? '' : cost]); };
  add('Store 417', 'Refrigeration', 'Walk-in cooler', 'Cooler temperature high', 3, 'Polar Refrigeration', 285); add('Store 417', 'Refrigeration', 'Walk-in cooler', 'Cooler warm, product at risk', 11, 'Polar Refrigeration', 420); add('Store 417', 'Refrigeration', 'Walk-in cooler', 'Cooler not holding temperature', 24, 'Polar Refrigeration', 310);
  add('Store 233', 'HVAC', 'Rooftop unit', 'RTU short cycling', 6, 'Summit Mechanical', 390); add('Store 233', 'HVAC', 'Rooftop unit', 'RTU not cooling', 19, 'Summit Mechanical', 515);
  add('Store 102', 'Kitchen', 'Fryer', 'Fryer will not hold temperature', 8, 'KitchenPro', 260); add('Store 102', 'Kitchen', 'Fryer', 'Fryer pilot keeps going out', 20, 'Metro Service', 330); add('Store 102', 'Kitchen', 'Fryer', 'Fryer gas valve', 31, 'KitchenPro', 480);
  add('Store 88', 'Plumbing', 'Restroom sink', 'Sink leaking under cabinet', 14, 'AquaFix', 210); add('Store 88', 'Plumbing', 'Restroom sink', 'Sink leaking again', 22, 'AquaFix', 240);
  add('Store 301', 'Doors', 'Automatic door', 'Door sensor not detecting', 5, 'EntryWorks', 180); add('Store 301', 'Doors', 'Automatic door', 'Door stuck open', 90, 'EntryWorks', 350);
  const vend = ['Polar Refrigeration', 'Summit Mechanical', 'KitchenPro', 'Metro Service', 'AquaFix', 'EntryWorks', 'BrightLite']; const cats = [['Lighting', 'Parking lot light', 'Light out'], ['Cleaning', 'Floor', 'Spill cleanup'], ['Electrical', 'Outlet', 'Outlet dead'], ['Pest', 'Dining room', 'Roaches seen'], ['General', 'Wall', 'Drywall repair'], ['Plumbing', 'Floor drain', 'Drain slow'], ['HVAC', 'Thermostat', 'Thermostat blank']];
  let seed = 7; const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
  for (let i = 0; i < 46; i++) { const c = cats[Math.floor(rnd() * cats.length)], st = 'Store ' + (100 + Math.floor(rnd() * 400)); add(st, c[0], c[1], c[2], 2 + Math.floor(rnd() * 110), vend[Math.floor(rnd() * vend.length)], 90 + Math.floor(rnd() * 400)); }
  add('Store 417', 'Lighting', 'Pylon sign', 'Pylon sign half dark', 4, '', 0, true); add('Store 233', 'HVAC', 'Rooftop unit', 'RTU leaking water', 1, '', 0, true);
  return rows.map(r => r.map(c => /[",\n]/.test(String(c)) ? '"' + String(c).replace(/"/g, '""') + '"' : c).join(',')).join('\n') + '\n';
}
module.exports = { TRADES, PRIORITY, LABEL, PRIO, analyze, finalize, SAMPLE, clean, CHECK, normStore, parseOrders, repeatReport, clusterNote, toData, cleanData, sampleCSV, splitCSV, parseDate,
  prepare(body) { const text = clean(body && body.text); if (!text) return { error: 'Paste the work order text first.' }; if (text.length > 3000) return { error: 'That text is longer than 3,000 characters.' }; const data = cleanData(body && body.data) || SAMPLE; return { ctx: { text, data, rules: analyze(text, data) } }; } };
