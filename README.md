# CAG Example: Amazon Parser CLI

Standalone CLI that fetches Amazon search/detail pages, parses high-signal fields, and enforces parser quality via Composite Agentic Gates (CAGs).

**What’s a CAG?** A Composite Agentic Gate is a checkpoint where code pauses and hands off to an AI agent (or human): the gate gives context (e.g. failed checks, cached HTML), asks for a fix or decision, and prints the exact rerun command. That turns parser drift and markup changes into a repeatable fix-and-rerun loop instead of silent breakage. **Read more:** [The Compound Agentic Workflow — How AI agents can solve messy real-world problems](https://medium.com/constant-total-amazement/the-compound-agentic-workflow-how-ai-agents-can-solve-messy-real-world-problems-25561e482876).

**About this repo.** This code was extracted from a private monorepo, sanitized, and AI-ported to demonstrate a CAG example. It may be usable—you’re welcome to use it under the MIT license—but it is not intended (yet) as a ready-to-use, production tool.

## Why This Is A CAG Example

This repo shows a deterministic pipeline with hard stop gates:

1. Deterministic code fetches HTML and runs parsers.
2. Gate validates parser output.
3. If validation fails, flow stops with actionable mutation instructions.
4. You edit parser code and rerun the exact same command.
5. Flow resumes only when the gate passes.

Without this gate loop, the parser silently rots whenever Amazon markup changes.

Detailed walkthrough: [`docs/AGENTIC-FLOW.md`](docs/AGENTIC-FLOW.md)

## Run with an AI Agent (Primary)

The point of this repo is to run the parser flow with an AI agent. You do one-time setup, then the agent runs search/detail and handles gate output (fix parser code, rerun) when markup changes break parsing.

**Agent runner:** This is configured for **Codex**. Have Codex installed and logged in so it can run in this repo. To use another agent (Cursor, Claude, etc.), the gate output and flow are the same—port the runner; it should work with minimal changes.

**Codex setup (brief):** Install the Codex CLI, log in, and ensure it can execute in this directory. Once that’s done, you’re ready to run the flow with an agent.

**One-time setup (you):**

```bash
npm install
```

Optional: copy `.env.example` to `.env` and set proxy vars (`AMAZON_SEARCH_PROXY_URL`, `AMAZON_SEARCH_PROXY_MODE`, `AMAZON_SEARCH_USER_AGENT`) if you need a proxy. Default is `direct`.

**Run the flow with your agent:** Point your agent at this repo and tell it to run Amazon search/detail parsing. The agent should:

1. Run: `./bin/amazon_search.js search "<query>"` (and/or `detail` as needed).
2. If a parse-quality gate triggers, read the gate output (failed checks, cached HTML path, parser hash, rerun command), edit `src/parse_search_results.js` or `src/parse_detail_page.js` as indicated, then rerun the same command.
3. Repeat until the gate passes.

That’s it. The agent keeps the parser working as Amazon’s markup changes.

## Commands (Reference)

```bash
./bin/amazon_search.js search "5 inch heavy duty hinges"
./bin/amazon_search.js next --session <session_id>
./bin/amazon_search.js detail --session <session_id> --i 3
./bin/amazon_search.js detail --asin B0XXXXXXX
```

Optional fetch flags:

- `--direct`
- `--proxy-fallback`
- `--use-proxy`
- `--browser-fallback`

## Gate Contracts

### CAG #1: Search Parse Quality Gate

- Gate file: `src/validate_search_parse.js`
- Trigger: `runSearch()` after `src/parse_search_results.js`
- Condition:
1. At least 5 parsed results
2. At least 60% with `asin + title + url`
3. At least 30% with `price`
4. Ratings/review-count extraction not obviously broken
- Gate output:
1. Failed checks with counts
2. Sample parsed result
3. Parser hash
4. Cached HTML path
5. Exact rerun command
- Mutation: edit `src/parse_search_results.js`
- Re-entry:

```bash
./bin/amazon_search.js search "<query>"
```

### CAG #2: Detail Parse Quality Gate

- Gate file: `src/validate_detail_parse.js`
- Trigger: `runDetail()` after `src/parse_detail_page.js`
- Condition:
1. Non-trivial title
2. At least one image URL extracted
3. `price` present OR `price_missing_reason` present
- Gate output:
1. Failed checks
2. Parsed title/price summary
3. Parser hash
4. Cached HTML path
5. Exact rerun command
- Mutation: edit `src/parse_detail_page.js`
- Re-entry:

```bash
./bin/amazon_search.js detail --asin <asin>
```

## Artifacts

- Sessions: `tmp/sessions/<session_id>.json`
- Per-run outputs: `tmp/runs/<run_id>/...`
  - fetched HTML
  - parse JSON
  - fetched images
  - fetch metadata (`*.page_fetch.json`)

`tmp/` is intentionally gitignored.

## Project Layout

- `bin/amazon_search.js` CLI entrypoint and argument handling
- `src/search_command.js` deterministic search flow + CAG gate call
- `src/detail_command.js` deterministic detail flow + CAG gate call
- `src/parse_search_results.js` mutation target for search parser gate
- `src/parse_detail_page.js` mutation target for detail parser gate
- `src/validate_search_parse.js` CAG #1 condition + stop output
- `src/validate_detail_parse.js` CAG #2 condition + stop output
- `src/page_fetch_client.js` standalone fetch/proxy client (curl-backed)

## Extending This Example

- Swap `src/amazon_urls.js` for another site.
- Keep the same gate contract style (condition, context payload, mutation target, rerun command).
- Reuse `src/fetch_with_fallback.js` + validators for other parser-first CAG pipelines.
