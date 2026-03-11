# Agent Instructions: Amazon Parser with CAG

This file describes how an agent should operate this repository.

## Core Goal

Run Amazon search and detail parsing commands. When a parse-quality gate fails (Amazon changed their markup), fix the parser and rerun until the gate passes.

## Composite Agentic Gates

This project enforces two hard-stop gates:

### CAG #1: Search Parse Quality Gate

- Gate file: `src/validate_search_parse.js`
- Trigger: after `src/parse_search_results.js` runs
- Condition: at least 5 results, 60%+ with asin/title/url, 30%+ with price
- On failure: process exits non-zero with failed checks, cached HTML path, sample result, parser hash
- Fix: open the cached HTML, find the new result-card DOM structure, update `src/parse_search_results.js`
- Rerun: `./bin/amazon_search.js search "<query>" --agent`

### CAG #2: Detail Parse Quality Gate

- Gate file: `src/validate_detail_parse.js`
- Trigger: after `src/parse_detail_page.js` runs
- Condition: non-trivial title, at least 1 image URL, price or price-missing reason
- On failure: process exits non-zero with failed checks, cached HTML path, parsed field summary
- Fix: open the cached HTML, find title/price/image structures, update `src/parse_detail_page.js`
- Rerun: `./bin/amazon_search.js detail --asin <asin> --agent`

## Gate Handling Procedure (Mandatory)

When you see output containing `❌ VALIDATION ERROR: CAG`, do the following:

1. Read the failing criteria from the gate output.
2. Open the cached HTML file (path is in the gate output).
3. Locate the relevant DOM structures in the HTML.
4. Edit the mutation target file indicated in the gate output (`src/parse_search_results.js` or `src/parse_detail_page.js`).
5. Rerun the exact command shown in the gate output.
6. Repeat until the gate passes.

## Commands

```bash
./bin/amazon_search.js search "<query>" --agent
./bin/amazon_search.js next --session <session_id> --agent
./bin/amazon_search.js detail --asin <asin> --agent
./bin/amazon_search.js detail --session <session_id> --i <n> --agent
```

The `--agent` flag ensures full CAG gate payloads are emitted on failure (cached HTML path, parser hash, mutation instructions, rerun command).

## Expected Success Signals

- Command exits 0.
- Parsed results printed to stdout (or JSON with `--json`).
- No `❌ VALIDATION ERROR` in stderr.
