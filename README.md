# CAG Example: Amazon Parser CLI

Standalone CLI that fetches Amazon search/detail pages, parses high-signal fields, and enforces parser quality via Composite Agentic Gates (CAGs).

**What's a CAG?** A Composite Agentic Gate is a checkpoint where code pauses and hands off to an AI agent (or human): the gate gives context (e.g. failed checks, cached HTML), asks for a fix or decision, and prints the exact rerun command. That turns parser drift and markup changes into a repeatable fix-and-rerun loop instead of silent breakage. **Read more:** [The Compound Agentic Workflow — How AI agents can solve messy real-world problems](https://medium.com/constant-total-amazement/the-compound-agentic-workflow-how-ai-agents-can-solve-messy-real-world-problems-25561e482876).

**About this repo.** This code was extracted from a private monorepo, sanitized, and AI-ported to demonstrate a CAG example. It may be usable—you're welcome to use it under the MIT license—but it is not intended (yet) as a ready-to-use, production tool.

## What Makes This Example Different

Most CAG examples are top-level agentic flows: the agent owns the whole process from start to finish. This one demonstrates something different — **an embeddable, self-healing tool**.

The Amazon parser works as a normal CLI tool. You run it, you get structured results. But when Amazon changes their markup and parsing breaks, the tool has two modes:

- **Agent mode** (`--agent`): emits a full CAG gate payload — cached HTML, parser hash, mutation target, rerun command — so an AI agent can inspect the DOM, fix the parser, and retry automatically.
- **Human mode** (default): prints what failed and tells you to rerun with an agent to fix it.

This means the parser can live inside a larger system — another agent, a pipeline, a cron job — and self-heal when markup changes, without the outer system needing to know anything about Amazon's DOM. The gate is embedded *inside* the tool, not wrapped around it.

That's the unique twist: **a CAG gate as a library-level concern**, not a top-level workflow.

## How This Gets Used in Practice

This tool came out of working with cloud agents. I keep a knowledge graph I call my "brain graft" — I talk at it about whatever I'm working on, and it captures context, makes markdown files, sometimes builds tools and code. For a recent example: I do drama at my local high school, and I needed heavy-duty hinges for stage flats so we could assemble set pieces. I was describing the project to my agent — dimensions, constraints, what hardware I needed — and mid-conversation I said "also go search Amazon for 5-inch heavy-duty hinges that can handle the weight."

The problem is that a generic "search the web" instruction to a cloud agent doesn't give you much. The results are noisy, unstructured, and the agent gets confused trying to parse a rendered search page. What I actually wanted was structured product data — ASINs, prices, ratings, image URLs — almost like retrieval-augmented generation, but pulling from Amazon as the source. So I built this tool.

The primary use case is an agent that's already running — doing something else entirely — and it shells out to `./bin/amazon_search.js search "..." --agent` as part of a larger flow. The agent gets clean structured JSON back. If Amazon's markup has changed since the parser was last updated, the CAG gate fires, the agent reads the gate output, fixes the parser, reruns, and the outer flow continues. The agent doesn't need to know anything about Amazon's DOM structure; the gate handles it.

I rarely run `make search` directly. The typical path is either `make agent-search` to kick off a standalone agent run, or — more commonly — an already-running cloud agent calls the binary directly and handles the gates itself.

As an aside, the tool includes proxy support (`.env` config) so cloud agents can route requests through a proxy that appears to originate from your local network, which helps with Amazon's geographic and bot-detection behavior.

## Quick Start

```bash
npm install
```

Optional: copy `.env.example` to `.env` and set proxy vars (`AMAZON_SEARCH_PROXY_URL`, `AMAZON_SEARCH_PROXY_MODE`, `AMAZON_SEARCH_USER_AGENT`) if you need a proxy. Default is `direct`.

## Usage

### 1. Run with an Agent (Primary)

The primary way to use this. The `make agent-*` targets wrap the CLI inside a Codex `exec` call. Codex reads [`AGENTS.md`](AGENTS.md) for instructions, runs the command with `--agent`, and handles gate failures (fix parser, rerun) automatically.

```bash
make agent-search STR="5 inch heavy duty hinges"
make agent-detail ASIN=B0XXXXXXX
make agent-next SESSION=<session_id>
```

**Agent runner:** This is configured for **Codex**. To use another agent (Cursor, Claude, etc.), the `--agent` flag and gate output work the same — adapt the Makefile or have your agent run the CLI directly with `--agent`.

**Already inside an agent session?** Skip Make and call the binary directly — this is the most common path when the Amazon parser is a tool inside a larger agent flow:

```bash
./bin/amazon_search.js search "5 inch heavy duty hinges" --agent
./bin/amazon_search.js detail --asin B0XXXXXXX --agent
```

### 2. Run Manually (No Agent)

Same commands, no Codex wrapper. Useful for quick lookups when parsing is working fine.

```bash
make search STR="5 inch heavy duty hinges"
make detail ASIN=B0XXXXXXX
make next SESSION=<session_id>
```

Or call the CLI directly:

```bash
./bin/amazon_search.js search "5 inch heavy duty hinges"
./bin/amazon_search.js next --session <session_id>
./bin/amazon_search.js detail --asin B0XXXXXXX
./bin/amazon_search.js detail --session <session_id> --i 3
```

If a parse-quality gate fails in this mode, the output tells you what broke and suggests rerunning with an agent:

```
❌ VALIDATION ERROR: CAG #1 - Amazon Search Parsing Quality Gate

Failing Criteria:
- Too few results with price: 2/15 (13%; expected >= 30%).

Parser output did not meet quality thresholds. Amazon may have changed their markup.

To auto-fix, rerun with --agent (or via `make agent-search`) so an AI agent
can inspect the cached HTML, update the parser, and retry:

  make agent-search STR="<query>"
```

## Gate Contracts

### CAG #1: Search Parse Quality Gate

- Gate file: `src/validate_search_parse.js`
- Trigger: `runSearch()` after `src/parse_search_results.js`
- Condition:
  1. At least 5 parsed results
  2. At least 60% with `asin + title + url`
  3. At least 30% with `price`
  4. Ratings/review-count extraction not obviously broken
- Gate output (agent mode):
  1. Failed checks with counts
  2. Sample parsed result
  3. Parser hash
  4. Cached HTML path
  5. Mutation target + rerun command
- Mutation: edit `src/parse_search_results.js`
- Re-entry: `./bin/amazon_search.js search "<query>" --agent`

### CAG #2: Detail Parse Quality Gate

- Gate file: `src/validate_detail_parse.js`
- Trigger: `runDetail()` after `src/parse_detail_page.js`
- Condition:
  1. Non-trivial title
  2. At least one image URL extracted
  3. `price` present OR `price_missing_reason` present
- Gate output (agent mode):
  1. Failed checks
  2. Parsed title/price summary
  3. Parser hash
  4. Cached HTML path
  5. Mutation target + rerun command
- Mutation: edit `src/parse_detail_page.js`
- Re-entry: `./bin/amazon_search.js detail --asin <asin> --agent`

## Artifacts

- Sessions: `tmp/sessions/<session_id>.json`
- Per-run outputs: `tmp/runs/<run_id>/...`
  - fetched HTML
  - parse JSON
  - fetched images
  - fetch metadata (`*.page_fetch.json`)

`tmp/` is intentionally gitignored.

## Project Layout

- `bin/amazon_search.js` — CLI entrypoint and argument handling
- `src/search_command.js` — deterministic search flow + CAG gate call
- `src/detail_command.js` — deterministic detail flow + CAG gate call
- `src/parse_search_results.js` — mutation target for search parser gate
- `src/parse_detail_page.js` — mutation target for detail parser gate
- `src/validate_search_parse.js` — CAG #1 condition + gate output
- `src/validate_detail_parse.js` — CAG #2 condition + gate output
- `src/page_fetch_client.js` — standalone fetch/proxy client (curl-backed)
- `AGENTS.md` — agent instructions for Codex
- `Makefile` — agent and manual Make targets
- `codex/rules/amazon-parser-cag.rules` — Codex execpolicy rules

## Optional Fetch Flags

- `--direct`
- `--proxy-fallback`
- `--use-proxy`
- `--browser-fallback`

## Extending This Example

- Swap `src/amazon_urls.js` for another site.
- Keep the same gate contract style (condition, context payload, mutation target, rerun command).
- Reuse `src/fetch_with_fallback.js` + validators for other parser-first CAG pipelines.
- Wrap your own tool's CLI with `--agent` for the same dual-mode pattern.

Detailed walkthrough: [`docs/AGENTIC-FLOW.md`](docs/AGENTIC-FLOW.md)
