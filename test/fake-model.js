'use strict';
// Scripted stand-in for an OpenAI-compatible model API. For browser tests only. Not a real model.
const http = require('http');
const call = (id, name, args) => ({ id, type: 'function', function: { name, arguments: JSON.stringify(args) } });
http.createServer((req, res) => { let body = ''; req.on('data', c => body += c); req.on('end', () => {
  const m = JSON.parse(body), q = /Question from/.test(m.messages[1].content);
  const steps = [[call('t1', 'find_open_orders', { store: 'S0417' }), call('t1b', 'get_visit_history', { store: 'S0417', trade: 'refrigeration' })], [call('t2', 'get_checklist', { trade: 'refrigeration' })],
    [call('t3', 'submit_review', { trade: 'refrigeration', asset: 'walk-in cooler', priority: 'P1', duplicate_of: 'WO-5530', is_duplicate: false, escalate: true, why: 'Related to WO-5530 but the store reports a new temperature.', answer: q ? 'It looks related to WO-5530, but check with the store.' : '' })]];
  const step = steps[Math.min(m.messages.filter(x => x.role === 'tool').length, 2)];
  res.setHeader('content-type', 'application/json'); res.end(JSON.stringify({ choices: [{ message: { role: 'assistant', content: null, tool_calls: step } }], usage: { prompt_tokens: 10, completion_tokens: 5 } }));
}); }).listen(+process.env.FAKE_PORT || 5702);
