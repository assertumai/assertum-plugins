---
name: assertum-adding-test-tags
description: Use when preparing an app's screens for Assertum UI automation, when recorded or generated tests fall back to text, content-description, bounds, or parent/descendant-context locators, when a locator matches more than one node, or when asked to "add test tags", "add testTag", "add resource ids", "add accessibilityIdentifier", "add data-testid", or "make elements addressable/unique" in Jetpack Compose, Compose Multiplatform, Android Views, iOS (SwiftUI/UIKit), or web screens.
---

# Adding test tags for unique Assertum locators

## Overview

Assertum (recorder, `assertum-cli`, ultron) picks the **most stable identity** a node exposes.
A stable, unique, code-owned tag beats everything else. Without one, the recorder falls back to
text, content description, role, bounds, or combined parent/descendant context locators, which
break on copy changes, localization, layout shifts, and list reordering.

**Core principle:** every element a test will *act on* or *assert on* gets one explicit tag that
is unique on its screen, independent of displayed text, and stable across builds and locales.

## Which attribute Assertum reads

| Platform | Put the tag in | Assertum locator it yields |
|---|---|---|
| Jetpack Compose / Compose Multiplatform | `Modifier.testTag("…")` | `ComposeLocator.TestTagLocator` → ultron `hasTestTag(…)` |
| Compose seen through UiAutomator (black-box Android) | `testTag` **plus** `Modifier.semantics { testTagsAsResourceId = true }` on a root | `UiAutomatorLocator.ResId` |
| Android Views (XML) | `android:id="@+id/…"` | `ViewLocator.ResourceIdLocator` / `UiAutomatorLocator.ResId` |
| React Native (Android) | `testID="…"`; `accessibilityRole="button"` on pressables | `ViewLocator.TestIdLocator` → `withTagKey(com.facebook.react.R.id.react_test_id, equalTo(…))` — only with `androidConfig.uiFramework: "reactNative"` |
| iOS SwiftUI / UIKit | `.accessibilityIdentifier("…")` / `view.accessibilityIdentifier = "…"` | XCUITest identifier |
| Web (React, Vue, plain HTML) | `data-testid="…"` | web node identity |

In React Native, `testID` alone names a *kind* of row in a `FlatList` (`list_row`); give each row a
domain-id suffix (`contacts_item_${item.id}`) so a row is addressed by its own tag rather than by
the text inside it. `accessibilityRole` is what tells the agent a `Pressable` is a button — its View
class is `ReactViewGroup` either way.

Do **not** use `contentDescription` / `accessibilityLabel` / `aria-label` as a test id: those are
read aloud to users and get localized. Keep them for accessibility, add the tag separately.

## Workflow

1. **Inventory the screen.** List every element a test would touch: inputs, buttons, toggles,
   tabs, menu items, dialogs and their actions, list containers, list rows, and any text a test
   asserts (titles, errors, status, counters, empty states). Also tag the screen root.
2. **Name each tag** with the scheme below.
3. **Centralize names** in one constants object per screen (Kotlin `object`, Swift `enum`, TS
   `const`) and reference it from UI code *and* tests. Never duplicate string literals.
4. **Apply the tag to the node the test acts on** (see placement rules).
5. **Handle repeated items** with a stable per-item suffix.
6. **Verify uniqueness** (see Verification) before calling the work done.

## Naming scheme

`<screen>_<element>_<kind>` in `lowerCamel` or `snake_case` — pick whichever the codebase already
uses and stay consistent. Examples: `login_email_input`, `login_submit_button`,
`login_error_text`, `contacts_list`, `contacts_item_<id>`, `settings_darkMode_switch`.

- Prefix with the screen so tags stay unique when screens are composed or shown together.
- Suffix with the kind (`_button`, `_input`, `_text`, `_list`, `_item`, `_switch`, `_tab`,
  `_dialog`, `_root`) so the test reads clearly.
- ASCII letters, digits, `_` only; no spaces, no displayed text, no translated strings.
- Per-item suffix = a **domain id** (`contact.id`), never the list index or the item's label.

## Compose example

```kotlin
object LoginTags {
    const val Root = "login_root"
    const val EmailInput = "login_email_input"
    const val SubmitButton = "login_submit_button"
    const val ErrorText = "login_error_text"
    fun providerButton(id: String) = "login_provider_${id}_button"
}

@Composable
fun LoginScreen(state: LoginState, onSubmit: () -> Unit) {
    Column(
        Modifier
            .testTag(LoginTags.Root)
            .semantics { testTagsAsResourceId = true } // exposes tags as resource-id to UiAutomator
    ) {
        OutlinedTextField(
            value = state.email,
            onValueChange = state::onEmail,
            modifier = Modifier.testTag(LoginTags.EmailInput), // on the field itself, not a wrapper
        )
        state.error?.let { Text(it, Modifier.testTag(LoginTags.ErrorText)) }
        state.providers.forEach { p ->
            OutlinedButton(onClick = { p.select() }, Modifier.testTag(LoginTags.providerButton(p.id))) {
                Text(p.name)
            }
        }
        Button(onClick = onSubmit, modifier = Modifier.testTag(LoginTags.SubmitButton)) {
            Text(stringResource(R.string.sign_in))
        }
    }
}
```

Test side (ultron): `hasTestTag(LoginTags.SubmitButton).click()`.

## Placement rules

- **Tag the actionable/editable node.** For a text field, tag the `TextField` (the node with
  `SetText`), not a surrounding `Box`. For a button, tag the `Button`, not its inner `Text`.
- **Reusable components accept a `modifier`** (Compose) / `testID` prop (web) / identifier
  parameter (iOS) and apply it to their root, so callers set the screen-specific tag. Do not
  hardcode one tag inside a component used in many places — it becomes non-unique.
- **Merged semantics:** a `Button`/clickable row merges its children. Tag the clickable parent;
  a tag on a child `Text` is only visible in the unmerged tree.
- **Lists:** tag the `LazyColumn`/`RecyclerView`/`<ul>` container *and* each row with a per-item
  id. Tag elements inside a row with the same id suffix when tests act on them
  (`contacts_item_42_delete_button`).
- **Dialogs, sheets, snackbars, menus:** tag the container and each action; they render in
  separate windows/popups, so a screen-level root tag does not cover them.
- **Assertion targets:** tag text nodes whose *value* tests check, so the test finds the node by
  tag and asserts on its text rather than locating by the text it is trying to verify.

## Verification

- Every tag appears **once** per rendered screen state (per-item tags once per item).
  Check the semantics tree: `assertum-cli` tree output, the `desktop-ui-iterate` snapshot
  `tree.txt`, Layout Inspector, `uiautomator dump`, or DOM search for `[data-testid="…"]`.
- `grep` the tag constants: each is referenced from exactly one UI call site (or one parametrized
  site for per-item tags).
- If a test for the screen exists, it locates these elements by tag and passes.
- Adding tags must not change visuals or behavior: `testTag`, `accessibilityIdentifier`, and
  `data-testid` are inert; do not wrap nodes in new layouts just to attach a tag.

## Common mistakes

| Mistake | Fix |
|---|---|
| Tag equals the visible text (`"Sign in"`) | Use `login_submit_button`; text changes and localizes |
| Using `contentDescription` as the id | Keep it for a11y; add a separate `testTag` |
| Index-based list tags (`item_0`) | Use a domain id; indexes shift on insert/sort |
| Same tag hardcoded inside a shared component | Take a `modifier`/id parameter from the caller |
| Tag on a wrapper `Box` around a text field | Tag the field; input needs the `SetText` node |
| Compose tags invisible to UiAutomator | Add `testTagsAsResourceId = true` on a root |
| Tagging only buttons, not asserted text/errors | Tag every node a test reads, too |
| String literals duplicated in tests | Share one constants object |
| Random/generated ids (`UUID`, hash per build) | Tags must be deterministic across runs |
