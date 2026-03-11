# Agentic Flow: Amazon Parser CAG

This document explains exactly where the deterministic flow stops, what the gate emits, what mutation is required, and how to re-enter.

## Dual-Mode Design

The CLI operates in two modes:

- **Human mode** (default): on gate failure, prints what broke and suggests rerunning with `--agent` or `make agent-*`.
- **Agent mode** (`--agent` flag): on gate failure, emits a full CAG gate payload (cached HTML path, parser hash, mutation target, rerun command) for an AI agent to act on.

This lets the tool work as a standalone CLI *and* as an embeddable, self-healing component inside larger agentic systems.

## Flow Overview

1. CLI receives a command (`search`, `next`, or `detail`).
2. Deterministic runner fetches HTML into `tmp/runs/<run_id>/...`.
3. Deterministic parser converts HTML to structured JSON.
4. CAG validator checks parser quality.
5. If validator fails, process exits non-zero.
   - **Human mode**: prints a summary and suggests rerunning with an agent.
   - **Agent mode**: emits a full actionable gate payload.
6. Agent mutates parser code (or human reruns with `--agent` to delegate).
7. Same command is rerun.
8. Gate passes and flow continues.

## Deterministic Components

- Fetch orchestration: `src/fetch_with_fallback.js`
- Fetch client: `src/page_fetch_client.js`
- Search command flow: `src/search_command.js`
- Detail command flow: `src/detail_command.js`
- Session management: `src/sessions.js`

These modules always execute the same way given the same inputs.

## Agentic Gates

### Gate A: Search Parser Quality

- Implemented in: `src/validate_search_parse.js`
- Called from: `runSearch()` in `src/search_command.js`
- Validates:
1. Enough results were parsed
2. Core fields are populated at acceptable percentages
3. Price extraction did not collapse
4. Rating/review extraction is coherent

When it fails in agent mode (`--agent`), the gate prints:

1. Gate purpose and failed criteria
2. Failed checks with percentages/counts
3. Sample parsed result
4. Parser hash
5. Cached HTML path
6. Mutation instruction:
   - Edit `src/parse_search_results.js`
7. Re-entry command:
   - `./bin/amazon_search.js search "<query>" --agent`

In human mode (no `--agent`), it prints the failing criteria and suggests rerunning with `make agent-search` or `--agent`.

### Gate B: Detail Parser Quality

- Implemented in: `src/validate_detail_parse.js`
- Called from: `runDetail()` in `src/detail_command.js`
- Validates:
1. Title quality
2. Image extraction
3. Price extraction or explicit missing-price classification

When it fails in agent mode (`--agent`), the gate prints:

1. Gate purpose and failed criteria
2. Parsed field summary (title/price context)
3. Parser hash
4. Cached HTML path
5. Mutation instruction:
   - Edit `src/parse_detail_page.js`
6. Re-entry command:
   - `./bin/amazon_search.js detail --asin <asin> --agent`

In human mode (no `--agent`), it prints the failing criteria and suggests rerunning with `make agent-detail` or `--agent`.

## Why This Pattern Matters

Amazon DOM shape changes frequently. A conventional scraper either:

- silently returns bad data, or
- hard-fails without enough context to fix quickly.

This CAG loop fixes that by making parser breakage a first-class, recoverable checkpoint with:

1. a concrete stop condition,
2. mutation target,
3. local evidence (cached HTML + parsed sample),
4. exact re-entry command.

That is the core composite agentic gate behavior.
