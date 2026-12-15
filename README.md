# Assertum Plugins (`assertumai/assertum-plugins`)

Official Assertum plugin bundle for AI coding agents — **Claude Code**, **OpenAI Codex**, **Pi (`pi-coding-agent`)**, **Cursor**, **OpenCode**, and **Antigravity**.

One repository ships a single canonical set of skills, slash commands, rules, and Assertum Studio MCP configuration with native plugin manifests for each harness.

## What's Included

### Skills (`skills/`)
- **`assertum-cli`** — Create, record, update, run, and debug Assertum UI and backend tests via the `assertum` CLI and resident `assertumd` host.
- **`assertum-ui-tests`** — Create, update, and validate UI tests by driving the Assertum Studio MCP server.
- **`assertum-adding-test-tags`** — Add stable, unique test tags (`Modifier.testTag`, `android:id`, `testID`, `accessibilityIdentifier`, `data-testid`) to app screens.
- **`assertum-naming-backend-test-steps`** — Give meaningful human-readable names to generated backend API test steps via `proximo-names.json`.

### Slash Commands / Prompts (`commands/`)
- `/assertum-record` — Record a new UI test (and optional backend tests) with Assertum.
- `/assertum-run` — Run and verify saved Assertum UI tests (including traffic cassette replay).
- `/assertum-add-test-tags` — Add stable test tags to screens for Assertum UI automation.
- `/assertum-name-backend-steps` — Name generated backend API test steps in `proximo-names.json`.
- `/assertum-status` — Inspect active project, connected devices, host, and recording session status.

### MCP Server Configuration
- `.mcp.json` (Claude Code, Codex, Cursor), `mcp_config.json` (Antigravity), and `opencode/opencode.json` (OpenCode) connect to Assertum Studio's shared HTTP MCP endpoint at `http://127.0.0.1:7171/mcp`.

### Rules (`rules/AGENTS.md`)
- Always-on guardrails (never hand-write recorded tests/ScreenObjects, never edit generated backend test files directly, no `Thread.sleep`).

---

## Installation by Harness

### Claude Code
```bash
/plugin marketplace add assertumai/assertum-plugins
/plugin install assertum@assertum-plugins
```

### OpenAI Codex
```bash
codex plugin marketplace add https://github.com/assertumai/assertum-plugins
codex plugin add assertum@assertum-plugins
```
*(Or point to a local checkout: `codex plugin marketplace add ./assertum-plugins`.)*

### Pi (`pi-coding-agent`)
Install directly from Git or npm:
```bash
pi install git:github.com/assertumai/assertum-plugins
# or, once published to npm:
pi install npm:@assertum/plugins
```
Try without installing permanently:
```bash
pi -e git:github.com/assertumai/assertum-plugins
```

### Cursor
Add the marketplace or install the plugin from `.cursor-plugin/marketplace.json` / `.cursor-plugin/plugin.json` in Cursor's Plugin settings.

### OpenCode
Install skills and commands with the bundled helper and register the MCP endpoint:
```bash
node scripts/install.mjs --target opencode --scope user
opencode mcp add assertum --url http://127.0.0.1:7171/mcp
```
*(Or merge `opencode/opencode.json` into `~/.config/opencode/opencode.json` or your project's `opencode.json`.)*

### Antigravity
Install the plugin bundle into `~/.gemini/config/plugins/assertum` (user scope) or `.agents/plugins/assertum` (project scope):
```bash
node scripts/install.mjs --target antigravity --scope user
```

---

## Keeping Skills in Sync with Assertum

Skills in `skills/` are synced from their canonical sources declared in `sync-manifest.json`:

| Bundled skill | Canonical source in Assertum workspace |
|---|---|
| `assertum-cli` | `genatest-studio/assertum-cli/src/main/resources/skills/assertum` |
| `assertum-ui-tests` | `genatest-studio/skills/assertum` |
| `assertum-adding-test-tags` | `.agents/skills/adding-test-tags` |
| `assertum-naming-backend-test-steps` | `.agents/skills/naming-backend-test-steps` |

To refresh bundled skills from a sibling Assertum workspace checkout:
```bash
npm run sync
# or specify an explicit workspace path:
node scripts/sync-skills.mjs --workspace /path/to/workspace
```

To verify there is no drift (for CI):
```bash
npm run sync:check
```

## Validation & Tests

```bash
npm run validate
npm test
```

### Docker E2E Installation Test

Verify live installation from GitHub across Claude Code, Codex, Pi, OpenCode, Antigravity, and `.agents/skills` in a clean container:

```bash
docker build -t assertum-plugins-e2e tests/e2e-docker
docker run --rm assertum-plugins-e2e
```
