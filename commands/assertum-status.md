---
description: Check Assertum project configuration, connected devices, resident host, and recording session status.
argument-hint: "[--config <path>]"
---

Inspect the current Assertum environment and session status:

$ARGUMENTS

## Instructions

1. If Assertum MCP tools are available, call `assertum_status` and summarize the active project, session state, strict page-object mode, and any active or failed operation.
2. Otherwise, run `assertum project view`, `assertum device list`, and `assertum session status` (passing any `--config` or `--session` flags from the request).
3. Summarize the active project, platform, connected devices, session state, traffic recording status (if configured), and any next action required to start recording or running tests.
