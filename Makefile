# Amazon Parser with CAG — Make targets

PWD := $(shell pwd)
RULES := $(PWD)/codex/rules/amazon-parser-cag.rules
OUTPUT := codex-final.txt
OUTPATH := $(PWD)/$(OUTPUT)

$(if $(wildcard $(RULES)),,$(error Run make from project root. Rules file not found: $(RULES)))
$(if $(wildcard $(PWD)/bin/amazon_search.js),,$(error Run make from project root. bin/amazon_search.js not found.))

# --- Agent targets (primary) — run inside Codex with --agent flag ---
# Prompts use single quotes to avoid shell splitting on spaces in STR.

agent-search: check-rules
ifndef STR
	$(error Usage: make agent-search STR="<query>")
endif
	npm install --silent
	rm -f "$(OUTPATH)"
	EDITOR=true codex exec \
	  -C $(PWD) \
	  -s workspace-write \
	  -c approval_policy=never \
	  -c 'sandbox_workspace_write.network_access=true' \
	  -o "$(OUTPATH)" \
	  'Run an Amazon search for "$(STR)" using the AGENTS.md instructions and the composite agentic flow. Use --agent flag.'
	@echo "--- final output written to $(OUTPUT) ---"
	@cat "$(OUTPATH)"

agent-detail: check-rules
ifndef ASIN
	$(error Usage: make agent-detail ASIN=<asin>)
endif
	npm install --silent
	rm -f "$(OUTPATH)"
	EDITOR=true codex exec \
	  -C $(PWD) \
	  -s workspace-write \
	  -c approval_policy=never \
	  -c 'sandbox_workspace_write.network_access=true' \
	  -o "$(OUTPATH)" \
	  'Run an Amazon detail page parse for ASIN $(ASIN) using the AGENTS.md instructions and the composite agentic flow. Use --agent flag.'
	@echo "--- final output written to $(OUTPUT) ---"
	@cat "$(OUTPATH)"

agent-next: check-rules
ifndef SESSION
	$(error Usage: make agent-next SESSION=<session_id>)
endif
	npm install --silent
	rm -f "$(OUTPATH)"
	EDITOR=true codex exec \
	  -C $(PWD) \
	  -s workspace-write \
	  -c approval_policy=never \
	  -c 'sandbox_workspace_write.network_access=true' \
	  -o "$(OUTPATH)" \
	  'Paginate to the next page of session $(SESSION) using the AGENTS.md instructions and the composite agentic flow. Use --agent flag.'
	@echo "--- final output written to $(OUTPUT) ---"
	@cat "$(OUTPATH)"

# --- Manual targets — same commands without the Codex wrapper ---

search:
ifndef STR
	$(error Usage: make search STR="<query>")
endif
	./bin/amazon_search.js search "$(STR)"

detail:
ifndef ASIN
	$(error Usage: make detail ASIN=<asin>)
endif
	./bin/amazon_search.js detail --asin "$(ASIN)"

next:
ifndef SESSION
	$(error Usage: make next SESSION=<session_id>)
endif
	./bin/amazon_search.js next --session "$(SESSION)"

# --- Utility ---

check-rules:
	@G=$$(printf '\033[32m'); N=$$(printf '\033[0m'); \
	echo "Simulating: ./bin/amazon_search.js --help"; \
	out=$$(codex execpolicy check -r "$(RULES)" -- ./bin/amazon_search.js --help 2>&1); \
	(echo "$$out" | grep -qE '"decision"[[:space:]]*:[[:space:]]*"allow"') && echo "  → Allowed $$G[OK]$$N" || { echo "  → FAIL: not allowed"; echo "$$out"; exit 1; }
	@G=$$(printf '\033[32m'); N=$$(printf '\033[0m'); \
	echo "Simulating: rm -rf /tmp/nonexistent-amazon-parser-cag (must be forbidden)"; \
	out=$$(codex execpolicy check -r "$(RULES)" -- rm -rf /tmp/nonexistent-amazon-parser-cag 2>&1); \
	(echo "$$out" | grep -qE '"decision"[[:space:]]*:[[:space:]]*"forbidden"') && echo "  → Forbidden $$G[OK]$$N" || { echo "  → FAIL: not forbidden"; echo "$$out"; exit 1; }

update-codex:
	brew update && brew upgrade codex
	@echo "---"
	codex --version

install:
	npm install

.PHONY: agent-search agent-detail agent-next search detail next check-rules update-codex install
