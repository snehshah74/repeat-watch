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
  data = data || SAMPLE; opts = opts || {}; const t = clean(text), low = t.toLowerCase(), store = detectStore(t);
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
function finalize(r) {
  r.label = LABEL[r.trade]; r.response = PRIO[r.priority].response; r.prioName = PRIO[r.priority].name;
  r.nte = Math.round(PRIO[r.priority].nte * NTE_TRADE[r.trade] / 50) * 50;
  r.checklist = CHECK[r.trade].map(x => ({ item: x[0], why: x[1] }));
  if (r.repeat === 'escalate' || r.repeat === 'repeat') r.checklist.unshift({ item: 'Technician reads the notes from the last ' + r.visits.length + ' visit' + (r.visits.length > 1 ? 's' : '') + ' first', why: 'The same fix has not held. Do not start from zero.' });
  if (r.repeat === 'escalate') r.checklist.push({ item: 'Call the account manager if the cause is not found on this visit', why: 'Three visits in 30 days is a pattern, not bad luck.' });
  const where = r.store || 'store not given'; const top = r.dups[0];
  r.verdict = r.dupLevel === 'likely' ? 'Probably a duplicate of ' + top.wo.id + (top.wo.status === 'Dispatched' ? ', which is already dispatched. Add a note and ask for the technician\'s ETA' : '. Add a note to it') + ' instead of dispatching again.' + (r.priority === 'P1' ? ' If no technician has arrived within ' + r.response + ', escalate.' : '') : r.dupLevel === 'possible' ? 'May be related to ' + top.wo.id + '. Check with the store before creating a new work order.' : 'No open work order matches. Safe to create.';
  r.repeatNote = r.repeat === 'escalate' ? 'This is the ' + (r.visits.length + 1) + 'th visit for the same problem in 30 days. Send a senior technician and require a root cause.' : r.repeat === 'repeat' ? 'Another visit for the same problem within 30 days. Ask for a root cause, not a reset.' : r.repeat === 'recent' ? 'One visit for this in the last 30 days (' + r.visits[0].daysAgo + ' days ago). Check what was done.' : 'No visits for this in the last 30 days.';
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
module.exports = { TRADES, PRIORITY, LABEL, PRIO, analyze, finalize, SAMPLE, clean, CHECK,
  prepare(body) { const text = clean(body && body.text); if (!text) return { error: 'Paste the work order text first.' }; if (text.length > 3000) return { error: 'That text is longer than 3,000 characters.' }; return { ctx: { text, data: SAMPLE, rules: analyze(text, SAMPLE) } }; } };
