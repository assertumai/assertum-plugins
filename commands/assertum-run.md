---
description: Run and verify saved Assertum UI tests (including recorded traffic cassette replay).
argument-hint: "[TestName]"
---

Run and verify the Assertum test(s):

$ARGUMENTS

## Instructions

1. Load and follow the `assertum-cli` skill (or `assertum-ui-tests` if working through an active Studio MCP session).
2. If a recording session is currently running on the target device, stop it first so test execution does not conflict with the recorder APK.
3. If no test name was provided, list available tests (`assertum test list` or `assertum_search_tests`) and confirm which test(s) to run.
4. For tests with recorded traffic cassettes (`@AssertumTrafficCassette`), run through `assertum --timeout 900s test run <TestName>` so traffic replays from the cassette rather than hitting the live network.
5. Report the exact command run, pass/fail status, and any failure diagnostics.
