---
description: Give meaningful human-readable names to generated backend API test steps via proximo-names.json.
argument-hint: "[suite path or language]"
---

Name the generated backend test steps for:

$ARGUMENTS

## Instructions

1. Load and follow the `assertum-naming-backend-test-steps` skill.
2. Locate the target suite's `proximo-names.json` (next to `proximo-suite.json` under `<backendTests.outputPath>/<language>/api_suite`).
3. Never hand-edit generated backend test files directly; map derived step titles, identifiers, and parameter names in `proximo-names.json`.
4. Regenerate the backend tests (`assertum test backend ...`) and verify the regenerated suite builds/passes.
