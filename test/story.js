'use strict';
module.exports = {
  sample: 'sample-work-orders.csv', rows: 3336, skipped: 2, asOf: '2026-12-08', idRe: /^WO\d+$/,
  issues: [
    { customer: 'Pinewood Pizza Co.', workflow: 'HVAC', payer: 'Northfield Mechanical', reason: /Equipment history not checked/, suggestion: /history/i },
    { customer: 'Harvest Grocers', workflow: 'Refrigeration', payer: 'Coldline Services', reason: /Wrong part ordered/, suggestion: /part/i },
  ],
  win: { customer: 'Daybreak Cafes', payer: 'Anchor Plumbing' },
  decoy: { customer: 'Daybreak Cafes', workflow: 'Lighting', payer: 'Brightway Facilities' },
  extras: [/S0417: \d+ repeat visits for refrigeration in 14 days/],
  words: { 'Fixed on first visit': 'completed', 'Duplicate request': 'handoff', 'Cancelled as duplicate': 'handoff', 'Repeat visit needed': 'failed', Reopened: 'failed', Open: 'noanswer', 'Awaiting parts': 'noanswer', Banana: 'other' },
  mini: { head: 'work_order_id,created_date,client,trade,provider,store,outcome,reason,invoice_amount', row: (d, c, w, p, word, reason) => ['WO1', d, c, w, p, 'S0100', word, reason, '100.00'].join(','), ok: 'Fixed on first visit', bad: 'Repeat visit needed', wait: 'Open' },
  note: { customer: 'Harvest Grocers', has: [/Refrigeration/, /Wrong part ordered/, /first-visit fix rate dropped/], hasNot: [/Pinewood|Daybreak/] },
  headline: /first-visit fix rate fell/, fakeHeadline: 'Two providers are sending repeat visits. Start with Northfield Mechanical for Pinewood.', fakeAnswer: 'No. Only Pinewood Pizza Co. is affected by the equipment history problem.',
};
