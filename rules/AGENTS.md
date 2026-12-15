# Assertum Plugin Rules

- Never hand-write Assertum UI tests or ScreenObjects from scratch: record them through the `assertum` CLI (`assertum-cli` skill) or Assertum Studio MCP tools (`assertum-ui-tests` skill). Reading generated files and fixing generated code is allowed.
- When preparing app screens for UI automation or fixing unstable/ambiguous locators, use the `assertum-adding-test-tags` skill to add code-owned tags (`Modifier.testTag`, `android:id`, `accessibilityIdentifier`, `data-testid`).
- Never hand-edit generated backend API test files: rename steps and parameters through the suite's `proximo-names.json` using the `assertum-naming-backend-test-steps` skill and regenerate.
- Never insert `Thread.sleep` in generated tests; use assertion timeouts (`timeoutMs` / `--timeout-ms`) for late-arriving UI state.
