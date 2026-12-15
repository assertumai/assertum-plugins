#!/usr/bin/env bash
set -euo pipefail

REPO_URL="${REPO_URL:-https://github.com/assertumai/assertum-plugins}"
REPO_SLUG="${REPO_SLUG:-assertumai/assertum-plugins}"
CLONE_DIR="/tmp/assertum-plugins"

section() {
  echo ""
  echo "============================================================"
  echo "  $1"
  echo "============================================================"
}

section "1. Clone live repository & run built-in validation/tests"
rm -rf "$CLONE_DIR"
git clone --depth 1 "$REPO_URL" "$CLONE_DIR"
npm --prefix "$CLONE_DIR" run validate
npm --prefix "$CLONE_DIR" test

section "2. Claude Code plugin validation & installation"
claude --version
claude plugin validate "$CLONE_DIR"
claude plugin marketplace add "$REPO_SLUG"
claude plugin install "assertum@assertum-plugins"
claude plugin list
echo "[OK] Claude Code plugin installed"

section "3. OpenAI Codex plugin marketplace & installation"
codex --version
codex plugin marketplace add "$REPO_URL"
codex plugin marketplace list
codex plugin list
codex plugin add "assertum@assertum-plugins"
echo "[OK] Codex plugin installed"

section "4. Pi (pi-coding-agent) package installation"
pi --version
pi install "git:github.com/${REPO_SLUG}"
pi list
echo "[OK] Pi package installed"

section "5. OpenCode, Antigravity, and shared .agents/skills installation"
node "$CLONE_DIR/scripts/install.mjs" --target opencode --scope user
test -f "$HOME/.config/opencode/skills/assertum-cli/SKILL.md"
test -f "$HOME/.config/opencode/skills/assertum-ui-tests/SKILL.md"
test -f "$HOME/.config/opencode/commands/assertum-record.md"
echo "[OK] OpenCode user install verified"

node "$CLONE_DIR/scripts/install.mjs" --target antigravity --scope user
test -f "$HOME/.gemini/config/plugins/assertum/plugin.json"
test -f "$HOME/.gemini/config/plugins/assertum/mcp_config.json"
test -f "$HOME/.gemini/config/plugins/assertum/rules/AGENTS.md"
test -f "$HOME/.gemini/config/plugins/assertum/assets/logo.svg"
test -f "$HOME/.gemini/config/plugins/assertum/skills/assertum-ui-tests/SKILL.md"
echo "[OK] Antigravity user install verified"

node "$CLONE_DIR/scripts/install.mjs" --target agents --scope user
test -f "$HOME/.agents/skills/assertum-cli/SKILL.md"
test -f "$HOME/.agents/skills/assertum-adding-test-tags/SKILL.md"
test -f "$HOME/.agents/skills/assertum-naming-backend-test-steps/SKILL.md"
echo "[OK] Shared .agents/skills user install verified"

section "ALL E2E INSTALLATION CHECKS PASSED!"
