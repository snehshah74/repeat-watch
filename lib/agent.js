'use strict';
// The agent checks a new work order with tools. The model chooses trade, asset, priority and whether it duplicates an open order.
// The server validates every choice, never lets a model lower a priority that safety flags require, only accepts a duplicate that is
// really open at the same store, and writes the verdict, checklist, not-to-exceed and dispatch text itself.
const { makeClient } = require('./llm'); const D = require('./domain');
const TOOLS = [
  { name: 'find_open_orders', description: 'Open work orders at a store.', input_schema: { type: 'object', properties: { store: { type: 'string' } }, required: ['store'] } },
  { name: 'get_visit_history', description: 'Completed visits at a store in the last 30 days, optionally for one trade.', input_schema: { type: 'object', properties: { store: { type: 'string' }, trade: { type: 'string', enum: D.TRADES } }, required: ['store'] } },
  { name: 'get_checklist', description: 'The evidence a technician must submit to prove a visit for a trade.', input_schema: { type: 'object', properties: { trade: { type: 'string', enum: D.TRADES } }, required: ['trade'] } },
  { name: 'submit_review', description: 'Submit the review once. duplicate_of must be an id from find_open_orders. Set is_duplicate true only if the new order describes the same problem as that open order. escalate true if the same problem keeps coming back. "why" is one plain sentence. If a question was asked, put the answer in "answer".', input_schema: { type: 'object', properties: { trade: { type: 'string', enum: D.TRADES }, asset: { type: 'string' }, priority: { type: 'string', enum: D.PRIORITY }, duplicate_of: { type: 'string' }, is_duplicate: { type: 'boolean' }, escalate: { type: 'boolean' }, why: { type: 'string' }, answer: { type: 'string' } }, required: ['trade', 'priority', 'why'] } },
];
const SYSTEM = `You review new facilities work orders for a multi-site operator before they are dispatched. A rule-based first pass is already done and you check it.

Rules:
- Use the tools: look at open work orders and the visit history for the store before you decide.
- P1 means food safety, an unsafe or unsecured store, or a store that cannot operate (2 hours). P2 is urgent (24 hours). P3 is routine (5 days).
- Mark a duplicate only if an open order at the same store describes the same problem. Say so plainly if it is related but different.
- Mark escalate if earlier visits for the same problem did not hold.
- Do not invent stores, orders or visits. Plain language, no exclamation marks. Finish by calling submit_review once.`;
function runTool(name, input, ctx) {
  input = input || {}; const d = ctx.data, s = String(input.store || '').toUpperCase().replace(/^S?0*/, 'S').replace(/^S(\d+)$/, (m, n) => 'S' + n.padStart(4, '0'));
  if (name === 'find_open_orders') return { open: d.open.filter(o => o.store === s).map(o => ({ id: o.id, trade: o.trade, asset: o.asset, summary: o.summary, status: o.status, opened: o.opened })) };
  if (name === 'get_visit_history') return { visits_last_30_days: d.history.filter(h => h.store === s && (!input.trade || h.trade === input.trade) && h.daysAgo <= 30).map(h => ({ trade: h.trade, asset: h.asset, days_ago: h.daysAgo, note: h.note })) };
  if (name === 'get_checklist') return { checklist: (D.CHECK[input.trade] || []).map(c => c[0]) };
  return { error: 'Unknown tool.' };
}
const describe = (n, i, o) => n === 'find_open_orders' ? 'Looked at open orders for ' + (i.store || '?') + ': ' + (o.open || []).length : n === 'get_visit_history' ? 'Read recent visits for ' + (i.store || '?') + ': ' + (o.visits_last_30_days || []).length : n === 'get_checklist' ? 'Read the ' + (i.trade || '?') + ' checklist' : n;
function build(ctx, sub, source) {
  sub = sub || {}; const r = ctx.rules;
  const out = D.analyze(ctx.text, ctx.data, { trade: sub.trade, asset: sub.asset, priority: sub.priority, dupId: sub.duplicate_of, isDup: typeof sub.is_duplicate === 'boolean' ? sub.is_duplicate : undefined, escalate: sub.escalate === true });
  out.why = String(sub.why || '').slice(0, 220);
  return { source, review: out, answer: String(sub.answer || '').slice(0, 500) };
}
function basePlan(ctx) { return { source: 'rules', review: ctx.rules, answer: '' }; }
async function runAgent(o) {
  const ctx = o.ctx, client = o.client || makeClient(o.llm, { fetchImpl: o.fetchImpl, sleep: o.sleep }), maxTurns = o.maxTurns || 8, r = ctx.rules;
  client.start(SYSTEM, TOOLS, 'New work order text:\n"""' + ctx.text + '"""\n\nRule-based first pass: store ' + (r.store || 'not found') + ', ' + r.trade + (r.asset ? ' (' + r.asset + ')' : '') + ', ' + r.priority + (r.flags.length ? ', flags: ' + r.flags.join(', ') : '') + ', duplicate: ' + r.dupLevel + ', repeat: ' + r.repeat + '.\n\n' + (o.question ? 'Question from the dispatcher: ' + String(o.question).slice(0, 400) + '\n\n' : '') + 'Check it with the tools, then submit your review.');
  const trace = [], usage = { input: 0, output: 0 }; let sub = null;
  for (let t = 0; t < maxTurns && !sub; t++) {
    const x = await client.step(); usage.input += x.usage.input; usage.output += x.usage.output;
    if (!x.calls.length) { client.nudge('Call submit_review now.'); continue; }
    const results = [];
    for (const c of x.calls) {
      if (c.name === 'submit_review') { sub = c.input || {}; trace.push({ tool: 'submit_review', note: 'Review submitted' }); results.push({ id: c.id, content: 'Received.' }); continue; }
      const out = runTool(c.name, c.input, ctx); trace.push({ tool: c.name, input: c.input || {}, note: describe(c.name, c.input || {}, out) }); results.push({ id: c.id, content: JSON.stringify(out).slice(0, 4000) });
    }
    client.addResults(results);
  }
  if (!sub) { const b = basePlan(ctx); b.note = 'The agent did not finish, so this is the rule-based review.'; return { plan: b, trace, usage }; }
  return { plan: build(ctx, sub, 'agent'), trace, usage, model: client.label };
}
module.exports = { TOOLS, SYSTEM, runTool, basePlan, build, runAgent };
