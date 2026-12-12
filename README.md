# Work order desk

Paste a new facilities work order and see, before anyone is dispatched: the trade, asset and priority; whether it duplicates an open work order at the same store; whether the same problem has already had visits in the last 30 days; the evidence a technician must submit to close the visit; a not-to-exceed limit; and the dispatch text.

An AI agent (optional) checks the order with tools: open orders, 30-day visit history and the checklist for the trade. The server validates everything it says: a priority can be raised but never lowered below what a safety flag requires, a duplicate must be open at the same store and trade, and the verdict, checklist, limit and dispatch text are written from the fields, not by the model.

Sample stores, open orders and visit history are invented. The checklists and not-to-exceed amounts are plain starting points, not any company's policy.

## Run and deploy
```
npm test       # 14 rule tests, 15 agent/server tests
npm start      # http://localhost:3000
```
Page: GitHub Pages (`main`, `/docs`). Backend: Cloudflare (`npx wrangler deploy`, then `wrangler secret put GROQ_API_KEY` and `ACCESS_CODE`) or Render (`render.yaml`). Open the page once with `?api=https://your-backend`. Keys live only in the host's secret settings.

## What is not proven
Priority and trade come from keyword rules, so unusual wording can be missed. It has not been run on real work orders or with a real model.
