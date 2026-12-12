'use strict';
// Everything specific to this tool lives here: the words, the outcome rules, the playbook and the extra checks.
const { make } = require('./engine'); const { make: makeAgent } = require('./agentkit');
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
const cfg = {
  id: 'repeat-watch', product: 'Repeat-visit watch',
  unit: ['work order', 'work orders'], cap,
  dim: { customer: ['client', 'clients'], workflow: ['trade', 'trades'], sub: ['provider', 'providers'] },
  all: { customer: 'All clients', workflow: 'All trades' },
  syn: {
    call_id: 'workorderid workorder wonumber ticketid ticket requestid orderid',
    ts: 'createddate date created requestdate opened reported datetime timestamp',
    customer: 'client brand customer account company chain',
    workflow: 'trade category type worktype servicetype problemtype',
    payer: 'provider serviceprovider vendor contractor technician',
    unit: 'store storenumber site sitenumber location locationid',
    outcome: 'outcome status result disposition resolution',
    reason: 'reason cause note failurereason repeatreason',
    amount: 'invoiceamount amount cost invoice total price',
  },
  need: { ts: 'a date column (the date the work order was created)', outcome: 'an outcome column (fixed, repeat visit needed, duplicate, open)' },
  outcomes: [
    ['failed', /repeat|reopen|revisit|return visit|not fixed|failed/],
    ['handoff', /duplicate|cancel/],
    ['noanswer', /open|scheduled|pending|awaiting|in progress|waiting/],
    ['completed', /fixed|completed|resolved|closed|done/],
  ],
  labels: { completed: 'Fixed first visit', handoff: 'Duplicate', failed: 'Repeat visit', noanswer: 'Open', other: 'Other' },
  rate: { name: 'first-visit fix rate', verb: 'fixed on the first visit', badVerb: 'needed a repeat visit or were duplicates' },
  minReached: 25,
  playbook: [
    [/wrong part|part|material|supply|ordered/, 'Check how the part is chosen. Ask the provider to confirm the model and part number from the unit\'s history before ordering, and have the dispatcher check it.'],
    [/history|prior visit|previous|asset record|equipment record/, 'Make the equipment history part of the work order the technician sees, and ask the provider to review the last three visits for the unit before going on site.'],
    [/root cause|not found|diagnos|intermittent|recurr/, 'Ask the provider for a root-cause note on each repeat. If the same unit keeps coming back, price a replacement against more repairs.'],
    [/certif|licen|qualif|not trained|skill/, 'Check that the technician sent holds the certification the unit needs, and add that check to dispatch for this trade.'],
    [/access|locked|closed|manager not|no one on site/, 'Add a store contact and an access window to the work order, and confirm both before the technician leaves.'],
    [/duplicate|already open|same issue|open work order/, 'Look at how requests are matched to open work orders. Catching duplicates before dispatch saves the visit.'],
  ],
  playbookDefault: 'Pull the repeat visits, group them by what the technician reported, and write down the pattern before changing how work is dispatched.',
  owner: r => { const s = String(r || '').toLowerCase(); if (/part|certif|licen|history|root cause|diagnos|skill/.test(s)) return 'Service provider manager'; if (/access|locked|store|manager not/.test(s)) return 'Store operations'; return 'Facilities dispatch'; },
  noteTitle: 'work order summary', noteSubject: c => 'Weekly work order summary for ' + c,
  system: `You help a facilities operations team at a company that runs maintenance for multi-store brands. A product manager has loaded an export of work orders and how each one ended (fixed on the first visit, repeat visit needed, duplicate, open). Work out which trade with which provider for which client got worse this week, why, and what to do first.

Rules:
- Use the tools to check facts before you state them. Never invent clients, trades, providers, stores, work order ids, rates, dollar amounts or counts.
- Say what changed (before and after first-visit fix rates, work orders affected) and the most likely cause from the reasons. If the data does not show a cause, say so. Do not guess at causes the reasons do not support.
- Rank actions by value affected, biggest first. Name an owner: the service provider manager, store operations or facilities dispatch.
- Tickets and client notes are generated from the data, so do not write them.
- Plain language, no exclamation marks.
- Finish by calling submit_plan once. If the user asked a question, put the direct answer in "answer".`,
  // Stores with 4 or more repeat visits for one trade in the last 14 days of the export.
  extras: (R, h) => {
    const cut = R.asOfMs - 14 * h.DAY, m = new Map();
    R.calls.forEach(c => { if (c.day <= cut || !c.unit || c.outcome !== 'failed') return; const k = c.customer + '\u0001' + c.unit + '\u0001' + c.workflow; const o = m.get(k) || { customer: c.customer, store: c.unit, trade: c.workflow, n: 0, amt: 0, first: c.day, reasons: {} }; o.n++; o.amt += c.amt; if (c.day < o.first) o.first = c.day; const r = c.reason || 'no reason given'; o.reasons[r] = (o.reasons[r] || 0) + 1; m.set(k, o); });
    return [...m.values()].filter(o => o.n >= 4).sort((a, b) => b.n - a.n || b.amt - a.amt).slice(0, 5).map(o => { const top = Object.entries(o.reasons).sort((a, b) => b[1] - a[1])[0]; return { customer: o.customer, workflow: o.trade, big: o.n + ' visits', head: o.store + ': ' + o.n + ' repeat visits for ' + (/^[A-Z]{2,}/.test(o.trade) ? o.trade : o.trade.toLowerCase()) + ' in 14 days', where: o.customer, sub: 'The first of these was on ' + h.dayStr(o.first) + (R.hasAmount && o.amt ? ', and about ' + h.money(o.amt) + ' has been invoiced for them' : '') + '. The most common note is "' + top[0] + '" (' + top[1] + ').', next: 'Review the equipment history for this store and compare the cost of another repair with a replacement.' }; });
  },
  ui: {
    tag: 'A weekly view of facility work orders and repeat visits',
    h1: 'Which providers are sending a second visit, and why',
    lede: 'Upload an export of your facility work orders. You get the trades and providers where the first-visit fix rate fell, the reason that grew, the invoice value affected, a ticket for the provider manager and a note for each client, plus stores that keep needing the same repair.',
    sampleBtn: 'Try the sample: 3,000 work orders, 3 brands',
    demoCap: 'Every square is one work order. This is invented data for one provider\'s HVAC jobs over 28 days. When technicians stopped checking equipment history, the red squares appeared.',
    needs: [['date', 'Required. The date the work order was created: 2026-12-08 or 12/08/2026.'], ['outcome', 'Required. Fixed on first visit, repeat visit needed, duplicate, open and similar words are understood.'], ['client', 'The brand the work was done for.'], ['trade', 'HVAC, refrigeration, plumbing and so on.'], ['provider', 'Needed to find a problem tied to one provider.'], ['store, reason and invoice amount', 'The store lets the tool spot a store with repeat visits. The reason and amount say why and how much.']],
    demoFlag: 'Technicians skip equipment history',
    tapeTitle: 'The work order tape', tapeSub: 'Each square is one work order. Pick a finding or any client and trade to see what happened day by day. The shaded days are this week.',
    gridTitle: 'Every client and trade', qExample: 'Optional question, for example: is Coldline Services sending repeat visits for every client?',
    c_paper: '#F7F7F5', c_ink: '#16202A', c_done: '#1E6B63', c_hand: '#B88A2E', c_fail: '#B5412F', c_failbg: '#F9ECE8', c_goodbg: '#E4F0EE',
    colors: { completed: '#1E6B63', handoff: '#B88A2E', failed: '#B5412F', noanswer: '#D4D9DC', other: '#B8BFC4' }, band: '#E4F0EE',
    legend: { completed: 'Fixed first visit', handoff: 'Duplicate', failed: 'Repeat visit', noanswer: 'Open' },
    verb: 'fixed on the first visit', verbcap: 'Fixed on the first visit', bad: 'repeat visits or duplicates', u1: 'work order', u2: 'work orders', u2cap: 'Work orders',
    t1: 'Work orders this week', t2: 'Fixed first visit', t3: 'Duplicates', custCap: 'Client', wfCap: 'Trade', subCap: 'Provider',
    whyHead: 'Why work orders needed another visit',
    method: 'The first-visit fix rate is work orders fixed on the first visit divided by work orders with a result. Open work orders are left out. A segment is flagged only when both periods have at least 25 work orders with a result, the drop is 10 points or more, and it is statistically clear. Dollar figures use the average invoice of the repeat visits.',
    extrasTitle: 'Stores that keep needing the same repair', extrasSub: 'Stores with 4 or more repeat visits for one trade in the last 14 days of the export.',
    file: 'repeat-watch', sample: 'sample-work-orders.csv',
  },
};
const E = make(cfg); const A = makeAgent(cfg, E);
module.exports = { cfg, E, A };
