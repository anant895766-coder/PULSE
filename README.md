# Pulse • event explorer

## Mac quick start

Run `npm start` from the extracted Pulse directory. With older Node versions, npx fetches Node 24 on first run. If npx is unavailable, use `nvm install 24 && nvm use 24` or install Node 24 directly. No npm install required.

## GitHub and Vercel

After local testing stop with Ctrl+C and run `bash publish.sh` in a fresh extracted copy. The script installs gh via Homebrew if missing, checks the signed-in identity, creates a private anant895766-coder/pulse-event-explorer repository if absent, pushes main without force and opens Vercel import. Authorize access to that repository and click Deploy. Use Other framework, Node 24 and the included vercel.json. Leave LLM_KEY unset for a public demo. The API creates an in-memory database once per warm function instance. Cold starts include seeding and there is no durable write storage. The local snapshot is excluded from Git. Run npm test for adapter checks.

Use Node.js 24. No package installs. Run `npm start` from this folder, then open http://127.0.0.1:8787. Run `npm test` for isolated tests and performance measurements. The ZIP contains events.sqlite. A missing snapshot is rebuilt on first query. To generate it explicitly in an empty checkout run `node test.mjs --snapshot`.

## Data and retrieval

MIT-licensed synthetic fixture, 13,941 rows and 3,200 checkout sessions in November 2026. No personal data. See worker/index.js for the deterministic SQL generator and drizzle/0000_events.sql for the schema. ID = session × 10 + step. EV-00011 is session 1, step 1. Day, device and region describe the session. Status, detail and ms describe a single step. A payment attempt can fail. Earlier exits are abandonment. There are no retry events or measured production trends.

The web client initializes a stateless JSON-RPC MCP connection over HTTP POST /api/events-rpc (also /mcp locally) and calls ask_events. Connect an HTTP MCP client to http://127.0.0.1:8787/api/events-rpc locally. The hosted site is private and external clients may be blocked by sign-in.

```sh
curl http://127.0.0.1:8787/api/events-rpc -H 'Content-Type: application/json' -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"ask_events","arguments":{"question":"Find gateway timeouts in India"}}}'
```

- Exact event keys, numeric IDs and session traces use B-tree indexes. Select an event key in the UI to inspect its session.
- Text search uses a domain vocabulary, aliases, Porter stemming and SQLite FTS5 BM25 ordered by ascending score with ID tie-break. All recognized text terms must match. Up to eight rows are returned. This is lexical retrieval. Unseen synonyms may be missed.
- Counts, means and rates use parameterized SQL on the full filtered population. No model-generated SQL. One grouping dimension per question. Payment failure rate uses all matching payment attempts as denominator. Flow counts work because each stage occurs once per session.
- Try “Payment failure rate by device”, “Average payment latency by region”, “Count failed payments by reason”, “Daily count of events in Canada”, “Show checkout funnel in India”, “Session 42”, “Find expired card” or “Count events from 2026-11-02 to 2026-11-08”.
- Rule-based question parsing supports this vocabulary, four countries, three devices and ISO dates. Questions are independent. Unrecognized constraints may be ignored. Inspect returned filters and rows before interpreting results. No freeform SQL, vector model or arbitrary statistical analysis.
- Default generation uses deterministic summaries with evidence. To activate model-based RAG set LLM_KEY in the local process environment, optionally LLM_MODEL and LLM_URL (OpenAI-compatible chat completions endpoint), restart and check AI explanation or send explain=true. The question and result rows go to that provider, which may charge. Never put keys in source. Provider failure falls back to SQL. Add authentication and quotas before exposing paid inference publicly.

## Performance

benchmark.txt measures 100 warm, serial, in-process tool calls per query on Node 24, including JSON parsing and serialization. Excludes startup, seeding, network, rendering and optional inference. Rerun locally because timings vary. The UI measures actual tool round trips. Inspect plans with EXPLAIN QUERY PLAN in SQLite. The stage_latency covering index targets average latency by device. Exact counts still scan matching index entries. For larger workloads benchmark representative concurrency and preaggregate frequent historical groupings.

## Hosting

The Worker entry is worker/index.js. Bind a Cloudflare D1 database as DB and apply drizzle/0000_events.sql once before serving. The first tool call seeds an empty instance transactionally. For a separate Cloudflare account install Wrangler, authenticate, run `npx wrangler d1 create pulse`, insert the returned database ID in wrangler.jsonc, then run `npx wrangler d1 execute pulse --remote --file drizzle/0000_events.sql` and `npx wrangler deploy`. Review account limits and access controls first. Local SQLite is independent of hosted storage.
