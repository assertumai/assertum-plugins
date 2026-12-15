---
description: Record a new UI test (and optional backend tests) with Assertum using CLI or Studio MCP.
argument-hint: "<test name and scenario description>"
---

Record a UI test with Assertum for the following request:

$ARGUMENTS

## Instructions

1. Pick the active Assertum transport:
   - If Assertum MCP tools (`assertum_status`, `assertum_batch_action`, etc.) are connected, load and follow the `assertum-ui-tests` skill.
   - Otherwise, use the `assertum` CLI and load and follow the `assertum-cli` skill.
2. Never hand-write the recorded test or ScreenObjects from scratch: record every action, assertion, and ScreenObject through Assertum.
3. Confirm the active project, device, and clean recording session before starting.
4. Record the scenario steps and every `expected` assertion, extract reusable screen steps where appropriate, review/clean the scenario, and save the test.
5. Verify the saved test runs green (stopping the recording session first when required by the platform) and report the saved file path and verification result.
