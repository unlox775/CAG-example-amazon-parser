## Historical Intake Items (Archived)

- Build an `amazon_search` CLI with proxy-capable fetching.
- Search command returns top 10 results with dense output: title, price, unit price, Prime, rating, review count, sponsored/ad flag, link, and local image path.
- Save artifacts locally (HTML, parsed JSON, images) for each run.
- Persist searches as sessions so the agent can fetch the next page of results (next 10, next 10, ...).
- Provide a detail command to fetch and parse a specific result; include description, options/packs/variants when possible, and multiple images saved locally.
- Implement standalone parsers:
  - `src/parse_search_results.js`
  - `src/parse_detail_page.js`
- Add Composite Agentic Gate (CAG) style validators that block when parsing quality fails and instruct the agent to update the parser.
- Run example search for “five-inch heavy-duty hinges for drama to attach flats together”.

## Integration Status

- CLI + standalone fetch client: Done — `bin/amazon_search.js`, `src/page_fetch_client.js`
- Search parsing + dense output: Done — `src/parse_search_results.js`, `src/print_search_results.js`
- Session save + next page: Done — `src/sessions.js`, `src/search_command.js`
- Detail parsing + images/options: Done — `src/parse_detail_page.js`, `src/detail_command.js`, `src/print_detail.js`
- CAG validators + documentation: Done — `src/validate_search_parse.js`, `src/validate_detail_parse.js`, README CAG section
- Example run + saved artifacts: Done — generated under `tmp/runs/` (gitignored)
- Standalone split-out prep: Done — README rewrite, gate docs, LICENSE, `.env.example`, TODO updates

## Restructure Recommendations

- None yet.
