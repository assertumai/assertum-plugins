---
description: Add stable, unique test tags (testTag, android:id, accessibilityIdentifier, data-testid) for Assertum UI automation.
argument-hint: "<screen, component, or file path>"
---

Add stable, unique Assertum test tags for:

$ARGUMENTS

## Instructions

1. Load and follow the `assertum-adding-test-tags` skill.
2. Inspect the target UI sources (Jetpack Compose / Compose Multiplatform, Android Views, React Native, SwiftUI/UIKit, or Web) and identify every interactive or assertable element that lacks a unique, locale-independent tag.
3. Add the platform-appropriate tag (`Modifier.testTag`, `android:id`, `testID`, `.accessibilityIdentifier`, or `data-testid`) with unique per-row suffixes for list items.
4. Verify the code compiles/lints cleanly and summarize the tags added.
