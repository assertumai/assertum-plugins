---
name: assertum-ui-tests
version: 0.0.59
description: Create, update, and validate UI tests by driving the Assertum MCP server only. Use for Assertum project/session status, lifecycle control, UI inspection, recorded actions and assertions, ScreenObject steps, scenario editing, and saving tests.
---

# Assertum UI Tests

## Overview

Create and save UI tests with Assertum MCP tools only. Every recorded command, ScreenObject and test file comes from an Assertum tool: never write them by hand; reading generated files and correcting generated code is allowed. Every error has an `errorCode`, a `hint` and `nextTools`: follow them, never retry unchanged input.

## Workflow

1. Confirm the active project and session.
   - Shared Studio endpoint: pass the window ID from the window discovery tool (named in the endpoint instructions) as `session` on every recording call.
   - `assertum_status`: root `project` is the active project; root `state` is `STOPPED`, `STARTING`, `RUNNING`, `DISCONNECTED` (the device's recorder client lost the connection; if it stays, restart with `assertum_test_lifecycle`), `STOPPING` or `RESTARTING`.
   - Wrong project: stop the session, `assertum_available_projects`, `assertum_select_project` with the chosen `configPath`, `assertum_status` again. A resident Assertum host refuses another project: report that and ask the user.
2. Test name given: `assertum_search_tests`; to recreate or update a test read its original prompt with `assertum_get_test`. Read the layout first ([Reading the Project](#reading-the-project)).
3. Start from a clean slate unless the user explicitly wants to continue.
   - A session you started or restarted yourself, in `state` `"RUNNING"` with nothing recorded since, is already a clean slate (a restart reports `operation.state: "succeeded"` with a passed `clear_scenario` stage; a start leaves `operation.name` as `"none"`): do not restart it again.
   - `STOPPED`: `assertum_test_lifecycle` with `action: "start"`; `action: "restart"` only on a `RUNNING` session, to clear its scenario. Both are non-blocking; do **not** poll: `assertum_status` with `waitForState: "RUNNING"` (`waitTimeoutSeconds` defaults to 45, clamped to 1-45). An expired wait (`wait.timedOut = true`) is not an error: inspect `operation`, wait again. Operation failed: report `operation.error` or `operation.details` and stop.
   - A beginning several tests share (onboarding, login) is recorded by hand once. In each later test, after the restart reached `RUNNING` and before any other command, `assertum_replay_scenario` with `count` repeats the first `count` commands of the previous scenario (as of the last `assertum_save_test`, or as it was before the restart). The answer: `replayed` (recorded code), `uiTreeText` (end screen) and, when a command could not be repeated, `stopped` (`index`, `command`, `reason`): everything before it is recorded — continue from that screen yourself. Step-function calls, custom operations and absence checks stop the replay.
   - First-run screens (onboarding, promo sheets, "what's new") are part of the test: the generated test starts from the same app state the recording started from. Walk through them with recorded actions and keep those steps: no restart or deletion to get rid of them, and do not read the app's source code for a way to suppress them. Exceptions: the user asked for a test that starts past them, or the project's `AssertumTestConfig.kt` already suppresses them — then report the mismatch and delete their steps with one `assertum_edit_test_scenario` call.
4. Inspect the UI state.
   - `assertum_tree` gives targets and fresh UIDs as compact text (`uiTreeText`), one indented line per node (`uid=`, `tag=`, `id=`, `text=`, `value=`, `desc=`, flags); wrappers with only a type and uid are not printed; a value over 120 characters ends in `…`. `textSource=descendant`: text assertions on the child, clicks on the node itself. `treeFormat: "json"` only for what the text leaves out.
   - Both tree tools accept `filterText` (matching nodes with their ancestor path — for large or WebView screens), `uid` (that node's subtree) and `includeInvisible`. `cut=<n>`: children left out — absent from a filtered tree never means absent from the screen.
   - Window roots print `window=focused` or `window=unfocused`; actions reach only the focused one. `errorCode: "RECORDER_TARGET_WINDOW_NOT_FOCUSED"` carries `frontWindow` with live uids: act there or dismiss it with its own control, then retry.
   - **A window the scenario does not describe gets its own check.** When a step leaves one (`windowChange.opened` in the batch answer, or a new `window=focused` root), record `IS_DISPLAYED` on its title or message before you click anything in it. After the action that closes it (`windowChange.closed`), record that it is gone before the next check from `expected`: an absence check on a field of the closed window, or `IS_DISPLAYED` on an element of the window now on top. Describe it in its own ScreenObject (`assertum_generate_screen_object` on a frame that shows it). Never remove it with a workaround `pressBack()` or another undescribed action: its own button closes it, as a recorded step.
   - A check of a node under an open window is refused (`COMMAND_NOT_PREPARED` with `TARGET_UNDER_OVERLAY`): check the window, close it with its own button as a step, repeat the check.
   - `assertum_accessibility_tree` (device-wide, with system UI; pair with `filterText`) only when the main tree lacks the target. During a lifecycle operation a tree tool answers `errorCode: "LIFECYCLE_IN_PROGRESS"` with `... unavailable while <operation> is in progress`: wait with `assertum_status` and `waitForState`, then re-read.
   - `assertum_screenshot` is expensive: only to resolve ambiguity. `Read` the app's UI sources when the tree does not explain the screen.
5. Establish ScreenObject context.
   - `assertum_list_screen_objects`: `matchPercent` (0-100) is the match with the live tree now; `null` means no live tree, not "no match". Reuse the best match, do not create a near-duplicate (below 100 is normal for conditional content): `assertum_select_screen_object` (exactly one of `id`, `screenName`, `relativePath`) when it is not `isCurrent`. Create one only when none covers the screen.
   - `assertum_list_screen_steps`: reusable steps (`stepName`, `args`, `code`) of the current ScreenObject or of `screenName`; needs a live tree (`errorCode: "SESSION_NOT_RUNNING"` otherwise).
6. Handle strict page object mode (`strictPageObjectModeEnabled` in `assertum_status`).
   - No ScreenObject matches the current screen: `assertum_generate_screen_object` before actions or assertions; it makes the new one current. `screenName`: a Kotlin class name or a root-relative `.kt` path beneath `screensPath`. `window: "popup"` for an open unfocused Android PopupWindow. `coverage.omitted` elements need no action.
   - The first command on a screen with no ScreenObject is refused with `errorCode: "STRICT_PAGE_OBJECT_REQUIRED"`: when the post-action tree shows such a screen, generate it first; retry only the blocked item.
   - A select call is rarely needed: a target declared by exactly one ScreenObject selects it (`[screen-auto-selected]` in the item's `warning`); an absence check on the screen or overlay that just closed needs none.
   - `assertum_list_custom_operations` shows the project's own operations: invoke an `AVAILABLE` one with `assertum_invoke_custom_operation` (otherwise see `unavailableReason`). A scenario with a custom-operation step cannot be saved yet.
7. Execute actions.
   - Prefer `assertum_invoke_screen_step` (`stepName`, String-valued `args`, optional `screenName`, `insertAtIndex`) when an existing step does the intended thing; otherwise `assertum_batch_action` with UIDs from the latest tree.
   - **A recording costs agent turns, not commands.** Put every action you can already target on the current screen into one `assertum_batch_action`, the navigating action last, and all checks of one screen into one `assertum_batch_assertion`. A separate call only when the next item needs a UID you have not seen. Do not wait between calls: the response comes once the screen has settled.
   - Items run sequentially and **later items still run after an earlier item fails**: read `details.results`, retry only the failed ones — replaying the batch records duplicates.
   - The response's tree (`uiTreeDiff` or `uiTreeText`) serves the next action. **After a response with `treeInfo.settled: true`, do not call `assertum_tree`**: the response is the screen (`settled` is sent only when `false`; absent means settled). A `uiTreeDiff` is the whole screen too — a node it does not list is unchanged and keeps the UID from the last tree you received; a diff that is only the header (`added=0 removed=0 changed=0`) means nothing visible changed. For something outside the app (a system dialog) check `assertum_accessibility_tree`. Re-read only when `treeInfo.settled` is `false` (`treeInfo.loadingIndicatorVisible: true`: the loading budget ran out), the response carried no tree ([Tree After Actions](#tree-after-actions)), an item failed with `STALE_UID` / `ELEMENT_NOT_FOUND`, or you lost the previous tree (then pass `treeDelivery: "full"` on the next action).
   - Diff lines: `~` changed attributes (new UID shown), `-` gone, `+` new (`parent=<uid> at=<index>`); a window opens or closes as a `+` / `-` block with `window=…`. An unseen screen comes as the compact view (`treeInfo.view: "compact"`): read a left-out node with `assertum_tree` and `filterText` or `uid`. A large tree goes to `uiTreeFile` ([Large Trees](#large-trees)).
   - `treeOutput: "none"` when the next step needs no UID from the new screen (the last action, or only checks on fields you already hold): only `treeInfo.changes` comes back.
   - A UID from the last tree you received works while its element is unchanged: `uid <old> resolved to <new> by node identity` in the item's `warning` — use the new UID. Element gone or changed: `STALE_UID`, nothing is executed.
   - Native Android system Back is recorded with `{"action":"PRESS_BACK"}` in `items`, without a UID or text. When the scenario expects a return screen, record `IS_DISPLAYED` on one of that screen's named fields after `PRESS_BACK`. `BACK_LEFT_APP` in an item's `warning`: the Back left the app — unless the scenario promised it, delete the step with `assertum_edit_test_scenario`, do not continue with `LAUNCH_APP`, report the departure.
   - `{"action":"LAUNCH_APP"}` (no UID): only at the start of a recording or for the scenario's own relaunch step. A step led somewhere the scenario did not promise (background, a wrong screen): do not patch the route with `LAUNCH_APP`, a launcher click or any undescribed action — stop and report (`RELAUNCH_MID_RECORDING` in `warning` marks such a relaunch).
   - Off-screen items: `SCROLL_TO`, `SCROLL_TO_INDEX` or `SCROLL_TO_KEY` (`SWIPE_*` only for genuine swipes). `REPLACE_TEXT` sets a whole value, `INPUT_TEXT` types character by character (only when the test must), `CLEAR_TEXT` empties; prefer `IME_ACTION` over a keyboard submit button. `text` only for action types that require a value.
   - `SET_CHECKED` exists only for web nodes. On a native checkbox or switch assert `IS_CHECKED` / `IS_NOT_CHECKED` first, then `CLICK` only if the proved state differs from the wanted one; record the state assertion even when no click is needed.
     “If X, do Y”: record a successful assertion of the observed X first; do and record Y only when the condition is true and proved. A state condition goes on the node that carries that state (“claims a node is selected” rule, step 8: visibility of its label does not prove it). X false: record a successful opposite-state assertion (`IS_NOT_CHECKED`, `IS_NOT_SELECTED`, `IS_DISABLED`); neither perform nor record Y.
     A failed applicable assertion of the presumed state does not prove X false: you may assert the actually observed opposite state, but if that also fails or is refused, X remains unproved; neither perform nor record Y and report the refusal or failure text.
     `STATE_PROPERTY_ABSENT` (a refusal-message prefix) leaves X unproved: the opposite value of the same absent property cannot help, and `IS_DISPLAYED` on its label is not a substitute. Then search the current tree for a positive distinguishing sign and consider a known address for a negative sign. Positive: an element or content unique to the proved state and absent in the alternative — `IS_DISPLAYED` or `HAS_TEXT`. Negative: `DOES_NOT_EXIST` for an element required by the alternative state, by a known UID from an earlier tree or a ScreenObject field, after a positively checked reference element of the intended screen and completed loading. The switch label or container is not a sign; if the relationship is unknown, the state is unproved.
     Only a successfully executed and recorded sign assertion proves the part: name the sign and quote the original refusal. If no sign is found, or the assertion fails, is refused during preparation, or is not recorded, the part is unproved: quote `STATE_PROPERTY_ABSENT` and any available failure reason.
     In “if X, do Y” a successful recorded sign of the requested state proves X, a sign of the alternative proves X false; Y is performed and recorded only for proved X. Evidence of the alternative does not satisfy a mandatory `expected` about the requested state. This proof does not create branching in the saved test.
     Failed attempts stay recorded: delete or correct each before saving, even after a successful opposite-state assertion.
     Visibility is `IS_DISPLAYED`, but failure of `IS_DISPLAYED` does not prove absence or X false; absence needs the negative-check rules (positive reference element, loading finished); `NEGATIVE_ASSERTION_TARGET_APPEARED_AFTER_LOADING` does not prove X false — unproved, no Y.
     “Enable the switch” with unknown state: no blind click; report the state part as unproved.
   - Do not put `Thread.sleep` in the test body; wait for a UI state with an assertion's `timeoutMs`.
   - Choose the target by its most stable identity: `testTag` / resource id (`tag=` / `id=`), then content description, and display text last (it changes with the locale, data and the build). Act on non-clickable text through its nearest clickable ancestor when that carries `id=` or `tag=`; text checks stay on the text node. Climb only to an identifier unique on the screen: when list rows share one container id keep the text locator (see "Missing or Ambiguous Locators"). A node with `id=` recorded by text: report it, do not fix the generated test by hand.
   - **"The first / any item of the list"** (the scenario names no row data): `row: "first"` on the list's `uid` or on a node in its first visible row, before scrolling the list; it is recorded by position (`firstItem()`); only `first` exists.
   - Do not tell rows apart by a duration, a counter, a date or a number (`06:30`) when the row has a node with `id=`: use that node or `row: "first"`. `[volatile-row-locator]` in an item's `warning`: the row is still addressed by such a text — name it in your report.
8. Add assertions.
   - `assertum_batch_assertion` (items as in actions): all checks of one screen in one call; targets by the rule in step 7. `expectedValue` only for types that compare a value; a positive `timeoutMs` on an item whose content may arrive late.
   - A node with `id=` is recorded as the bare id: check its value with `HAS_TEXT` (or `TEXT_CONTAINS`) and `expectedValue`, not through a text in its locator. `TEXT_STARTS_WITH`: a stable beginning on a View or UiAutomator text node (unavailable to Compose and Web); `TEXT_CONTAINS` / `CONTENT_DESCRIPTION_CONTAINS`: a stable middle part; `HAS_TEXT` / `HAS_CONTENT_DESCRIPTION`: only a fully deterministic string. An empty field is `expectedValue: ""`: `VALUE_EQUALS` on a Compose field, `HAS_TEXT` on a View or UiAutomator element.
   - When the recorded locator itself is the exact text being verified (a title printed as `byText(expectedTitle)`), `IS_DISPLAYED` is enough: one check, not `HAS_TEXT` plus `IS_DISPLAYED` (such a `HAS_TEXT` is recorded as `IS_DISPLAYED`, `warning` `[locator-proves-value]`). Judge by the recorded line, not by how you found the node.
   - **A part of `expected` that names an element** (an article, an item) is proved only by a recorded check that contains that name: `HAS_TEXT` / `TEXT_CONTAINS` with the name as `expectedValue` on the element's field, the exact text locator above, or a list row chosen by the text of its descendant; otherwise it is not asserted. A row picked as the first one (row first: `row: "first"`, `firstItem()`), `IS_DISPLAYED` or `LIST_SIZE_AT_LEAST` on the list do not prove such a part: the visibility of a list does not say which item is in it. "The first result is shown" / "a result is shown" is `IS_DISPLAYED` with `row: "first"` on the list or a node of its first row — only when `expected` names no item.
   - **A check repeats the steps of `expected`.** An action it puts before the observation ("on scroll", "at the bottom", "after expanding") is recorded first: `SCROLL_TO` to the element, a click to expand — even when the element is already visible on the test device (the test must pass on a smaller screen). "Visible" / "shown" is `IS_DISPLAYED`, "present" (in the tree) is `EXISTS`; a failed `IS_DISPLAYED` is not replaced by `EXISTS`: scroll to the element and repeat it.
   - "the list is not empty", "at least one result/row/card": `LIST_SIZE_AT_LEAST` with value `1` on the list node itself (`RecyclerView`, `LazyColumn`, `LazyRow`); `IS_DISPLAYED` on the list does not prove it — an empty list is displayed too. Open the list the `expected` is about (the screen, tab or section it names) first. A missing empty-state placeholder does not prove non-emptiness and is never recorded in its place: a negative check refused with `NEGATIVE_ASSERTION_TARGET_APPEARED_AFTER_LOADING` is this substitution — drop it, record the positive one.
   - "X is no longer shown" / "disappears": `DOES_NOT_EXIST` or `IS_NOT_DISPLAYED` with the `uid` X had in an earlier tree (recent frames are remembered) or `field: "<Screen>.<field>"` of a declared ScreenObject field. Never add the check by hand.
     - Do not skip the positive check "X is shown" before the action that removes X: it is a scenario step, and the absence check is printed through its field.
     - Put it after the positive check, on the same screen, of a loaded reference element of the screen the `expected` names (its title, its list, a ScreenObject field): earlier it passes on an unloaded screen, on another screen it passes vacuously, and the part is not asserted.
     - A whole screen gone (another Activity, a dialog): use a field of that screen declared before the transition — the `uid` from its last tree, or its `field`.
     - Refused: report the refusal (error code and first line); the check is not done. On `TEXT_CHANGED`, record `HAS_TEXT` for the exact scenario-expected new value on the same field; when it succeeds, report the part as `asserted` with the field and the recorded `HAS_TEXT` as evidence; do not repeat `DOES_NOT_EXIST` or `IS_NOT_DISPLAYED`. Other refusals remain `refused` with their refusal text.
   - **A part of `expected` that claims a node is selected, chosen, enabled, switched on, checked, or marked** is proved only by a recorded state assertion on the node that carries that state: `IS_SELECTED` / `IS_NOT_SELECTED`, `IS_CHECKED` / `IS_NOT_CHECKED`, `IS_ENABLED` / `IS_DISABLED`. `IS_DISPLAYED` or text on a label is not a substitute: visibility of its label does not prove the state. Refused or failed (also when the node has no state semantics): the part is not asserted; report the refusal or failure text. When the refusal is `STATE_PROPERTY_ABSENT`, a successful recorded assertion of a distinguishing sign (see the rule in the act step) proves the part instead; name the sign and quote the refusal. A proved opposite state does not satisfy a mandatory `expected`.
   - On save a text-addressed field in a list row uses a declared descendant-id row function (the first eligible declaration) when the recorded frame proves its id or testTag occurs in that row only; else the text fallback stays; the preview keeps the text locator.
9. Create reusable screen steps.
   - `assertum_create_screen_step` for one coherent domain-level intent (`login(username, password)`), named for the behavior, not the example data.
   - Select a **contiguous** range of `assertum_test_scenario` with `startScenarioIndex` and `scenarioStepCount` (the item's `scenarioIndex` / `scenarioStepCount`; never `aggregateIndex`). Turn recorded literals into `argNames` and map them with `valueTemplates`, matched by position: `["{{username}}", "{{password}}"]`, `null` for a command without a value.
   - For iOS, use `parameters` declarations (`name`, `type`, `uses`) with each use's absolute `scenarioIndex` and `slot`: `VALUE`, `DIRECT`, `LIST`, `ITEM` or `CHILD`. Supported native types are `STRING`, `BOOLEAN`, `INT`, `FLOAT`, `DOUBLE` and `XCUI_LOCATOR`; target slots require `XCUI_LOCATOR`. Legacy text templates remain available for text-only steps.
   - Read the returned typed signature before invocation. Argument values are strings, including numeric/Boolean text and complete selector JSON for `XCUI_LOCATOR`; empty text is valid. Preserve app/window scope. Never substitute a live UID for a persisted selector.
   - Pass `screenName` when the target ScreenObject matters and check `screenName` in the reply. Keep assertions separate unless intrinsic to the intent.
10. Review and edit the scenario.
   - Delete every unwanted item in **one** call: `assertum_edit_test_scenario` with `operation: "delete"` and `indexes: [<aggregateIndex>, …]`, as shown, unshifted. The response carries `currentTestScenario`: do not call `assertum_test_scenario` again to check. `operation: "reorder"` takes `index` and `toIndex`.
   - If the flow is fundamentally wrong, restart and record it again.
11. Save the test.
   - First compare the recording with every numbered scenario step and `expected`. `assertum_save_test` with the agreed name (`testName`: a class name or a root-relative `.kt` path beneath `testsPath`) and the user's request as the prompt. Backend (API) tests are generated from the traffic recorded with the test only when the user asked for them: pass `backendTests` with the languages (`python`, `kotlin`, `go`, `typescript`; an empty array is the project's configured ones, Python by default). Without it none are written; if they could not be generated the test is saved anyway and `notices` says why.
   - Stopped early, an `expected` unproved, or a departure from the requested route (added action, other route, a check in another UI location): add a Kotlin comment to the saved file (`relativePath` beneath `testsPath`) naming the last completed step, the first omitted step, the reason, the unproved expectation, or requested versus recorded behavior, and put the same gap on a separate final-report line. A green run never proves an unrecorded step or expectation. Saving regenerates the file: add the comments again after the final save.
   - Read the response: `inlineLocatorFallbacks` (non-zero: commands bypass the page object — report it), `droppedEntries` (failed actions and inapplicable checks left out), `backLeftAppSteps` (delete those steps, save again), `savedFailedAssertions` (device-rejected assertions saved as expectations: delete a mere probe with `assertum_edit_test_scenario`, save again). Report the saved `relativePath`.
12. Verify the saved test.
   - Stop the session first (`assertum_test_lifecycle` `action: "stop"`, `assertum_status` `waitForState: "STOPPED"`): the test run reinstalls the APK the session uses. Then run the `runCommand` from the save response in the Gradle project root; do not pick a task or flavor yourself. `null`: no runner for the platform yet (Web). `runCommandAsBefore` (a later save, only the class differs): the named earlier test's `runCommand` with the given class. Several devices: set `ANDROID_SERIAL`.
   - A red run: fix through Assertum (re-record the step or correct the generated code), save again; the test is not done until the run is green.

## Status Contract

`assertum_status` returns root `project`, `state`, `strictPageObjectModeEnabled` (only when `true`) and `operation`. `operation.name` (`start_test`, `stop_test`, `restart_test` or `none`) outlives the operation: read `operation.state` (`idle`, `in_progress`, `succeeded`, `failed`); `operation.error` and `operation.details` are diagnostics. `operation.stalledForMs`: declared `failed` because progress stopped (the silence limit is 300000 ms) — `assertum_test_lifecycle action=start` abandons it and starts fresh. `wait.endedBy`: `state_reached`, `operation_failed` or `timeout` (call again; do not ask for a longer wait).

## Batch Result Contract

`assertum_batch_action` and `assertum_batch_assertion` return `success` (every item succeeded), `partialSuccess`, `details.total/succeeded/failed` and `details.results[]` — only failed items (with `errorCode`, `hint`, `nextTools`) and succeeded ones with a `warning` (a non-blocking notice). `assertum_batch_action` adds the tree (`uiTreeDiff` or `uiTreeText`), `treeInfo`, `recordedItems`, and `windowChange` when overlay windows changed: `closed` / `opened`, with a `hint` naming the check to record.

An absent field has its usual value (no failed item, the screen changed and settled): `partialSuccess`, `details.failed` and `treeInfo.settled` are sent only when they say otherwise, `treeInfo.changedSinceAction` in an answer without a tree only when `false`; a fixed `hint` is sent once per session.

## Tree After Actions

`treeAfterAction` in `assertum.json` decides whether an action answer (`assertum_batch_action`, `assertum_invoke_screen_step`) carries the tree; when it is not `full`, these tools' descriptions start with the mode.

- `full` (default): the tree after every action.
- `none`: `treeInfo` has `screen` (`new` or `same`), `nodes`, `firstText` and `hint`.
- `screen`: the tree only when no ScreenObject covers the screen after the action; otherwise `treeInfo.screenObject` names the ScreenObject, `previousScreenObject` the one the action left (only when it changed), and `screen` is `new` or `same` by ScreenObject.
- `search`: never a tree — not in action answers (whatever `treeOutput` / `treeDelivery` say) and not from `assertum_tree`; `assertum_accessibility_tree` is not offered. `treeInfo` names the screen as with `none` (plus `screenObject` when one covers it).

**Act and check by words** (the way with `search`): `find: "<words>"` instead of `uid` in a batch item — the words of `query` below. Plan the route from the scenario and send several steps as `items` of one call (each `find` waits for the screen the previous item leaves; after a failed item a `find` item is not run). The item's `message` names what was found. The answer to an action that changed the screen lists labels of that screen (`labels: … | …`, the first line of `treeInfo.hint`, sent every time): when the label you need is in the line, take the words for the next `find` from it, with no search of its own. The line is a selection: a tail `+N more` means the screen has other labels too — then `find` the text directly or look it up with `assertum_tree` `query`; only a line without that tail is the whole list. `FIND_AMBIGUOUS` / `FIND_NO_MATCH`: nothing was sent, `message` lists the candidates — take a uid from it. Call `assertum_tree` with `query` only when that did not help or to look around.

**Name the screen on the step**: `screen: "<Name>"` in a batch item — the ScreenObject the element is on. It is selected, or created from the current screen when the project has none of that name, before the item runs: no separate `assertum_generate_screen_object` / `assertum_select_screen_object` call; the item's `message` says `[screen] created <Name>` or `[screen] selected <Name>`. On a new screen name it on the first item there: it is created without your reading the screen, and one call can go through several screens.

**Searching by words**: `assertum_tree` with `query: "<words>"` — words of the element's text, content description, test tag or resource id, plus its kind (`button`, `field`, `tab`, `switch`, `checkbox`, `icon`, `list`): `"search button"`, `"email field"`, `"Got it"`. The answer (`searchResult`) is the best candidates: `<uid> <kind> "<label>" id=… tag=… flags [→ click <uid>]`. `(content)` after the label: the control has no label of its own, the words are its content's. `→ click <uid>`: the matched node takes no click — tap that uid (`find` does); assert text on the matched node. With `search`, `uid: "<uid>"` alone lists that node and its direct children (a list's rows, a sheet's items). On no match, try other words of the label or id, or scroll the list the answer names and search again.

No tree in the answer: `assertum_tree` with `filterText` (the scenario's text, tag or id) searches the tree taken after the action; or invoke a ScreenObject step. The whole screen (no `filterText`) only when it is unfamiliar and you must choose a target or create a ScreenObject. `windowChange` still comes. With `none`, `treeDelivery: "full"` brings the tree. With `screen`, do not pass `treeDelivery`: an unfamiliar screen gets the tree anyway, a covered one never.

## Large Trees

A tree above roughly 20k characters goes to `uiTreeFile` (a path to `Read`) with a `uiTreeSummary`; prefer `filterText` over reading the file. `treeOutput`: `auto` (the diff or compact view), `inline` (every node, any size), `file` (a narrow search only) and — `assertum_batch_action` only — `none`. Do not pass `none` and then call `assertum_tree` for the same screen.

## Reading the Project

The project's `AgentConfig` JSON (`configPath` in `assertum_status`) defines the layout: `workDirPath` (project root), `testsPath` (generated tests and `AssertumTestConfig.kt`), `screensPath` (ScreenObjects). Follow the package/subdirectory convention in use; ScreenObject class names are unique beneath `screensPath`. `assertum_list_screen_objects` gives each ScreenObject's `path` (to `Read`) and `identityPercent` (stable anchors only: tells two close screens apart). App sources are planning input (screens, navigation, stable identifiers), not an authoring channel.

## Test Setup and `AssertumTestConfig`

Saving writes `AssertumTestConfig.kt` into `testsPath` (`fun UltronComposeConfig.configureAssertum()`, called by every generated test from its `@JvmStatic @BeforeClass fun setUpAssertum()`): the supported hand-edit point for Ultron `params` (`operationTimeoutMs`, `useUnmergedTree`) and app-level setup; later saves keep the edits. Suppressing onboarding there is the user's choice: never add it yourself to shorten a recording. `AssertumTestConfig` is a reserved test name.

## iOS session and artifacts

Read the selected project's platform before applying platform-specific setup. iOS uses a native
XCTest runner, Xcode destinations and Swift artifacts; it never needs APK installation, ADB reverse
or Maven publication. For local iOS setup, use
the repository skill `.agents/skills/verify-assertum-ios-locally`. Configuration and device
selection are Desktop/host operations, not additional MCP tools.

Require `runtime.connectionReady`, the expected `runtime.selectedDeviceId`, root `RUNNING`, a
completed successful lifecycle operation and a usable XCUI frame before acting. A successful
Xcode build alone is insufficient. Use negotiated capabilities; unsupported Android operations
have explicit reasons. XCUI accessibility roots cover the configured AUT and supported SpringBoard
alerts/keyboard, not arbitrary device-wide apps. UIDs expire with their session/frame.

Native save/generation names can be bare Swift class names or nested paths such as
`feature/LoginTest.swift` and `feature/LoginScreen.swift`, relative to configured tests/screens
roots. Do not prefix those roots or use absolute/traversal paths. Saved tests include sibling
`.assertum` editing metadata. Generated Swift regions are validated against their metadata;
resolve stale-source diagnostics in the generator/service rather than editing generated output to
make a failed acceptance run pass. Native creation does not execute extracted commands.

## Tooling Rules

- `assertum_guide` returns this guide (with `section`, one section). Call it at the start of a session unless this guide is already in your context; do not fetch the same text twice.
- Drive the app only through Assertum MCP tools; no other browser or UI automation.

## Recovering From Common Failures

| `errorCode` | What to do |
|---|---|
| `INVALID_ARGUMENT`, `UNKNOWN_COMMAND_TYPE`, `VALUE_REQUIRED`, `INVALID_ARTIFACT_NAME`, `COMMAND_NOT_ALLOWED_FOR_TOOL`, `PROJECT_NOT_SELECTED`, `SCENARIO_INDEX_OUT_OF_BOUNDS`, `SESSION_NOT_RUNNING`, `STRICT_PAGE_OBJECT_REQUIRED` | Do what `hint` / `nextTools` name; retry only the blocked item. |
| `ELEMENT_NOT_FOUND`, `STALE_UID` | Nothing ran. Re-read `assertum_tree` (with `filterText`); do not guess a UID. |
| `LIFECYCLE_IN_PROGRESS` | Wait with `waitForState: "RUNNING"`; if stalled, `assertum_test_lifecycle action=start`. |
| `CUSTOM_OPERATION_UNAVAILABLE`, `SAVE_BLOCKED_BY_CUSTOM_OPERATION` | Read `unavailableReason`; replace the step with built-in commands before saving. |
| `ENTITLEMENT_REQUIRED` | Report it; the user runs `assertum auth login`. |
| `COMMAND_FAILED` | Failed on the device: look at the screen before retrying. |
| `COMMAND_NOT_PREPARED` | Nothing was sent; the first line names the cause (`STATE_PROPERTY_ABSENT`, `TEXT_CHANGED`, `TARGET_UNDER_OVERLAY`, an ambiguous locator). |
| `STATUS_UNAVAILABLE`, `OPERATION_FAILED`, `INTERNAL_ERROR` | Report the cause in `details`; do not retry in a loop. |

## Missing or Ambiguous Locators

An element of an app that is in the workspace has no stable identity (`COMMAND_NOT_PREPARED`, only text/bounds, look-alike siblings, saved commands falling back to text, bounds or parent/descendant context): add a test tag to the app's source instead of recording a fragile locator — read [references/adding-test-tags.md](references/adding-test-tags.md), rebuild, restart the session, re-read the tree.
