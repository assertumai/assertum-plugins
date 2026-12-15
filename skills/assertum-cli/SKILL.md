---
name: assertum-cli
version: 0.1.25
description: Use when creating, updating, running, or debugging Assertum UI tests from a terminal or CI rather than through MCP tools — recording actions and assertions, working with ScreenObjects and steps, editing and saving a scenario, running saved tests, or diagnosing a session, device, or host that will not come up.
---

# Assertum CLI

## Overview

Drive the recorder with `assertum`: each command is one call to the project's resident host (`assertumd`). Never hand-write tests or ScreenObjects — record them; reading generated files and correcting generated code is allowed.

**Branch on exit codes, never on message text.** A failure prints `{"ok":false,"error":{"code","message","hint","nextCommands"}}` to stderr: follow `hint`, `error.details`, `nextCommands`; never retry unchanged input. Flags: `assertum <command> --help`.

Concurrent recordings in one checkout: own `--session` and device each; same `--config` and `--session` on every command, including recovery, stop and save.

## Workflow

1. **Confirm the project and host.** `assertum project view`: served project, platform, session phase. Android project without `assertum.json`: `assertum init --no-input` in the project root (exit 2 names missing flags); iOS: see [iOS projects](#ios-projects).
2. **Pick a device before starting.** `assertum device list`, `assertum device select <id>`; else with two devices: exit 6 (`device_ambiguous`).
3. **Start recording.** `assertum session start --wait --timeout 120s`, then `assertum session status`: `starting` (no frame yet) or `running`. Failed start: read `error.code`, do not retry blindly. Wait ended in `starting`: read `~/.assertum/sessions/<project>/logs/instrumentation.log`; no polling, no unbounded `assertum session watch`. `appState`: app data `cleared` or `kept`.
4. **Inspect the UI.**
   - `assertum tree get --limit 80`: bounded tree; `assertum state view`: screen and step count only.
   - `assertum tree find --text "<substring>"`: matching nodes with `uid=`; matches text, content description, editable text, `testTag`, `className` **and resource id** (`tree find --text page_theme`); `--ancestors` adds the path.
   - **No match is not "absent"**: a row below the fold is in no tree — `tree find` then prints the scroll command (`assertum action run --uid <list-uid> --type SCROLL_TO --row "text:<row text>"`). `--kind accessibility`: a dialog or sheet in another window root.
   - **Never filter tree output with `grep`**: trees print at most 80 nodes (`--limit`); the rest shows only as the last line `… N more, continue with --offset N`. Use `tree find`; cut or not: `--format json`, `meta.truncated` / `meta.nextOffset`.
   - Every printed `uid=` works as `--uid`; `--full` (all nodes, `bounds=`) is not needed. `textSource=descendant`: assert text on the child, click the node. `cut=<n>`: children left out — absent from a filtered tree never means absent from the screen; `assertum tree get --uid <uid>` expands.
   - Window roots print `window=focused` / `window=unfocused`; actions reach only the focused one. `TARGET_WINDOW_NOT_FOCUSED` lists the front window's live uids: act there or dismiss it with its own control, then retry.
   - **A window the scenario does not describe gets its own check.** When a step leaves one (`window opened: dialog "<label>" uid=<uid>`, or a new `window=focused` root), record `IS_DISPLAYED` on its title or message with `assertum assert run` before clicking in it. After the action that closes it (`window closed: …`), record that it is gone before the next check from `expected`: an absence check on a field of the closed window, or `IS_DISPLAYED` on an element of the window now on top. Describe it in its own ScreenObject. Never remove it with a workaround `pressBack()` or another undescribed action: its own button closes it, as a recorded step.
   - A check of a node under an open window is refused (`COMMAND_NOT_PREPARED`, `TARGET_UNDER_OVERLAY`): check the window, close it with its own button as a step, repeat the check.
   - `assertum screenshot save <path>` is expensive: only to resolve ambiguity.
5. **Choose targets.** `assertum element view --uid <uid>` lists the node's allowed actions and assertions; no text command there: target the field inside it.
   Prefer the most stable identity: resource id or tag (`id=` / `tag=`), then content description, text last (it moves with locale, data and build flavor). Act on a non-clickable label through its clickable ancestor's `--uid` when that has `id=`/`tag=`; text checks (`HAS_TEXT`, `TEXT_CONTAINS`, `TEXT_STARTS_WITH`) stay on the label. Climb only to an id unique on the screen: when list rows share one container id keep the text locator. A node with `id=` recorded by text: report it, do not edit the test.
   "The first / any item of the list" (the scenario names no row data): `--row first` (`row=first` in `--do`) on the list's `--uid` or a node in its first visible row, before scrolling the list; it is recorded by position (`firstItem()`); only `first` exists. Do not tell rows apart by a duration, a counter, a date or a number (`06:30`) when the row has a node with `id=`. `[volatile-row-locator]`: the row is still addressed by such a text — name it in your report.
   On save a text-addressed field in a list row uses a declared descendant-id row function (the first eligible declaration) when the recorded frame proves its id or testTag occurs in that row only; else the text fallback stays; the preview keeps the text locator.
6. **Establish ScreenObject context.** `assertum screen list` marks the current screen and scores candidates against the live tree. Reuse a fitting one (`assertum screen select <Name>`; a partial score usually means conditional content); `assertum screen create <Name>` only when none fits (`--window popup` for an open unfocused Android PopupWindow). Strict page-object mode refuses the first command on a screen without a ScreenObject (`strict_mode_error`): `screen create <Name>` first. `screen select` is rarely needed: a target declared by exactly one ScreenObject selects it (`[screen-auto-selected]`); an absence check on the screen or overlay that just closed needs none.
   Reusable steps: `assertum step list`, `assertum step run <name> --arg k=v`.
7. **Act.** `assertum action run --uid <uid> --type CLICK` prints the post-action tree unless the project leaves it out ([Tree After Actions](#tree-after-actions)): use it, do not re-read. It has the same 80-node limit and `… N more` line: on a big screen follow with `tree find --text <target>`. `--no-tree` only when the next step needs no UID from this screen (`--no-tree` followed by `tree` is two agent turns). A recent `--uid` works while its node is unchanged (`uid <old> resolved to <new> by node identity`: use the new one); otherwise nothing is sent: `tree find` a fresh uid.
   **A recording costs agent turns, not commands.** Put all you already know you will run into one shell call — several actions (`--do`), the next lookup, the following assertions:
   ```bash
   assertum action run --do 'uid=<a> type=REPLACE_TEXT value=hello world' --do 'uid=<b> type=CLICK' --no-tree; assertum tree find --text "<next target>"
   ```
   No `sleep` between them: `action run` returns once the screen has settled. New turn only when the next command needs unread output. Split batches at navigation: UIDs do not survive a re-render.
   System «Back»: `assertum action run --type PRESS_BACK`, no `--uid` (`LAUNCH_APP` likewise); `NAVIGATE` is for web only. `LAUNCH_APP` only at the start of a recording or for the scenario's own relaunch step. A step led somewhere the scenario did not promise: do not patch the route with `LAUNCH_APP`, a launcher click or any undescribed action — stop and report (`[RELAUNCH_MID_RECORDING]` marks such a relaunch).
   The saved test's automatic host anchor checks the screen after `PRESS_BACK`. When the scenario expects a return screen, also record `assertum assert run --uid <uid> --type IS_DISPLAYED` on a named field of it: the automatic foreground anchor does not replace that. `[BACK_LEFT_APP]`: the Back left the app — unless the scenario promised it, delete the step (`assertum scenario edit delete --index <i>`), do not follow with `LAUNCH_APP`, report the departure.
   For text, `REPLACE_TEXT` sets the whole value, `INPUT_TEXT` types character by character (only when the test must), `CLEAR_TEXT` empties. Off-screen items: `SCROLL_TO`; `SWIPE_*` only for genuine swipes.
   For a native checkbox or switch, always record `IS_CHECKED` or `IS_NOT_CHECKED` before deciding whether to `CLICK`; record the state assertion even when no click is needed. Click only if the proved state differs from the wanted one.
   “If X, do Y”: record a successful assertion of the observed X first; do and record Y only when the condition is true and proved. A state condition goes on the node that carries that state (“claims a node is selected” rule, step 8: visibility of its label does not prove it). X false: record a successful opposite-state assertion (`IS_NOT_CHECKED`, `IS_NOT_SELECTED`, `IS_DISABLED`); neither perform nor record Y.
   A failed applicable assertion of the presumed state does not prove X false: you may assert the actually observed opposite state, but if that also fails or is refused, X remains unproved; neither perform nor record Y and report the refusal or failure text.
   `STATE_PROPERTY_ABSENT` (a refusal-message prefix) leaves X unproved: the opposite value of the same absent property cannot help, and `IS_DISPLAYED` on its label is not a substitute. Then search the current tree for a positive distinguishing sign and consider a known address for a negative sign. Positive: an element or content unique to the proved state and absent in the alternative — `IS_DISPLAYED` or `HAS_TEXT`. Negative: `DOES_NOT_EXIST` for an element required by the alternative state, by a known UID from an earlier tree or a ScreenObject field, after a positively checked reference element of the intended screen and completed loading. The switch label or container is not a sign; if the relationship is unknown, the state is unproved.
   Only a successfully executed and recorded sign assertion proves the part: name the sign and quote the original refusal. If no sign is found, or the assertion fails, is refused during preparation, or is not recorded, the part is unproved: quote `STATE_PROPERTY_ABSENT` and any available failure reason.
   In “if X, do Y” a successful recorded sign of the requested state proves X, a sign of the alternative proves X false; Y is performed and recorded only for proved X. Evidence of the alternative does not satisfy a mandatory `expected` about the requested state. This proof does not create branching in the saved test.
   Failed attempts stay recorded: delete or correct each before saving, even after a successful opposite-state assertion.
   Visibility is `IS_DISPLAYED`, but failure of `IS_DISPLAYED` does not prove absence or X false; absence needs the negative-check rules (positive reference element, loading finished); `NEGATIVE_ASSERTION_TARGET_APPEARED_AFTER_LOADING` does not prove X false — unproved, no Y.
   “Enable the switch” with unknown state: no blind click; report the state part as unproved.
   **Later items still run after an earlier one fails** in a batch of assertions; a batch of actions stops at its first failed item. Retry only the failed items — replaying the batch records duplicates.
   Do not put `Thread.sleep` in the test body; wait for a UI state with the assertion timeout.
8. **Assert.** `assertum assert run --uid <uid> --type HAS_TEXT --value "<expected>"`; several checks of one screen in one call: `--do 'uid=<a> type=IS_DISPLAYED' --do 'uid=<b> type=HAS_TEXT value=…'`. `--timeout-ms 15000` (`timeoutMs=15000` in `--do`): a device-side wait saved with the assertion, for late content; `--timeout` bounds the CLI call and never reaches the generated test. `EXISTS`: present in the tree; `IS_DISPLAYED`: shown. `--text "<exact text>"` (`text=`) replaces `--uid` when exactly one node carries that text; `--field <Screen>.<field>` (`field=`) names a declared ScreenObject field (`assertum screen list`).

   A node with `id=` is recorded as the bare id: check its value with `--type HAS_TEXT --value <text>`, not through a text in its locator. `TEXT_STARTS_WITH`: a stable beginning on a View or UiAutomator text node (unavailable to Compose and Web); `TEXT_CONTAINS`: a stable middle part.

   When the recorded locator itself is the exact text being verified (a title printed as `byText(expectedTitle)`), `IS_DISPLAYED` is enough: one check, not `HAS_TEXT` plus `IS_DISPLAYED` (such a `HAS_TEXT` is recorded as `IS_DISPLAYED` with `[locator-proves-value]`). Judge by the recorded line, not by how you found the node.

   **A part of `expected` that names an element** (an article, an item) is proved only by a recorded check that contains that name: `HAS_TEXT` / `TEXT_CONTAINS` with the name on the element's field, the exact text locator above, or a list row chosen by the text of its descendant; otherwise it is not asserted. A row picked as the first one (row first: `--row first`, `firstItem()`), `IS_DISPLAYED` or `LIST_SIZE_AT_LEAST` on the list do not prove such a part: the visibility of a list does not say which item is in it. "The first result is shown" is `assertum assert run --uid <list-uid> --type IS_DISPLAYED --row first` — only when `expected` names no item.

   A check repeats the steps of `expected`: a scroll or expand it names is recorded first (`assertum action run --uid <uid> --type SCROLL_TO`, or the expanding click), even when the target is already visible on this device — the test must pass on a smaller screen; `SWIPE_*` does not replace it. Then `--type IS_DISPLAYED` ("shown"); do not weaken a failed one to `EXISTS` — scroll and repeat it.

   "the list is not empty", "at least one result/row/card": `assertum assert run --uid <list uid> --type LIST_SIZE_AT_LEAST --value 1` on the list node itself (`RecyclerView`, `LazyColumn`, `LazyRow`); `IS_DISPLAYED` on the list does not prove it — an empty list is displayed too. Open the list the `expected` is about (the screen, tab or section it names) first. A missing empty-state placeholder does not prove non-emptiness and is never recorded in its place: a negative check failing with `errorCode: negative_assertion_target_appeared_after_loading` is this substitution — drop it, record the positive one.

   **A part of `expected` that claims a node is selected, chosen, enabled, switched on, checked, or marked** is proved only by a recorded state assertion on the node that carries that state: `IS_SELECTED` / `IS_NOT_SELECTED`, `IS_CHECKED` / `IS_NOT_CHECKED`, `IS_ENABLED` / `IS_DISABLED`. `IS_DISPLAYED` or text on a label is not a substitute: visibility of its label does not prove the state. Refused or failed (also when the node has no state semantics): the part is not asserted; report the refusal or failure text. When the refusal is `STATE_PROPERTY_ABSENT`, a successful recorded assertion of a distinguishing sign (see the rule in the act step) proves the part instead; name the sign and quote the refusal. A proved opposite state does not satisfy a mandatory `expected`.

   "X is no longer shown" / "disappears": `assertum assert run --type DOES_NOT_EXIST` or `--type IS_NOT_DISPLAYED`, by the `--uid` X had in an earlier tree (recent frames are remembered) or by `--field <Screen>.<field>`; never add the check by hand.
   - Do not skip the positive check "X is shown" before the action that removes X: it is a scenario step, and the absence check is printed through its field.
   - Put it after the positive check, on the same screen, of a loaded reference element of the screen the `expected` names (its title, its list, a ScreenObject field): earlier it passes on an unloaded screen, on another screen it passes vacuously, and the part is not asserted.
   - A whole screen gone (another Activity, a dialog): use a field of that screen declared before the transition — the `--uid` from its last tree, or its `--field`.
   - Refused by `assert run`: report the refusal (error code and first line); the check is not done. On `TEXT_CHANGED`, record `HAS_TEXT` for the exact scenario-expected new value on the same field; when it succeeds, report the part as `asserted` with the field and the recorded `HAS_TEXT` as evidence; do not repeat `DOES_NOT_EXIST` or `IS_NOT_DISPLAYED`. Other refusals remain `refused` with their refusal text.
9. **Extract reusable steps.** `assertum step create <name> --from <scenarioIndex> --count <n> --arg <argName> --template '{{argName}}'` for reusable behavior, named by domain intent (`login(username, password)`), not example data. `--template` is positional: the first applies to the command at `--from`, the next to the following one; `--template ''` skips a command. `--screen <name>` when the target ScreenObject matters.
10. **Review the scenario.** `assertum scenario view --limit 40`: `aggregateIndex` is for `scenario edit move --from <i> --to <j>` and `scenario edit delete --index <i>`, `scenarioIndex` for `step create --from <i>`. Several items in **one** call: `scenario edit delete --index 0,1,2`, indexes as `scenario view` printed them; the reply is the scenario after the edit, no second `scenario view` needed. `assertum scenario clear` drops every recorded step.
    **Record each independent test from its own start** (`assertum session restart --wait`, or stop and start): the saved test replays from app launch. A beginning several tests share (onboarding, login) is recorded by hand once; in each later test, right after the restart and before any other command, `assertum scenario replay --count <n>` repeats the first `n` commands of the last saved scenario. `Stopped at <index> <code>: <reason>`: everything before it is recorded — continue from that screen yourself. Step calls and absence checks stop the replay.
    First-run screens (onboarding, promo sheets) you walked through stay in the scenario: the generated test starts from the same app state as the recording. Delete them only when the user asked for a test that starts past them or the project's `AssertumTestConfig.kt` already suppresses them; never restart the session or read the app's sources to get rid of them.
11. **Save.** First compare the recording with every numbered scenario step and `expected`: `assertum scenario save <TestName> --prompt "<what the test covers>"`.
    Recording stopped early, an `expected` unproved, or a departure from the requested route (extra action, other route, a check in another UI location): add a Kotlin comment to the saved file naming the last completed step, the first omitted step, the reason, the unproved expectation, or requested versus recorded behavior, and put the same gap on a separate final-report line. A green run does not prove an unrecorded step or expectation. Re-saving regenerates the file: restore the comments after the final save.
    Non-empty `backLeftAppSteps`: `PRESS_BACK` steps that left the app — delete them and save again. Device-rejected assertions are saved as expectations: delete a failed probe (`scenario edit delete`) before saving.
12. **Run it.** `assertum test list`, `assertum test view <TestName>`, `assertum test run <TestName>` (Android only): exit 0 passed, 1 failed with the output on stdout.

## Traffic And Backend Tests

A project with `trafficConfig` in `assertum.json` records the app's network exchanges with every scenario; nothing extra to call. `assertum session status` shows `Traffic  recording, …, cassette cassettes/<id>, N exchanges`: `0 exchanges` after an action that loads data means the host is not in `trafficConfig.interceptHosts` — say so in the report, do not edit the config unasked. The saved test names its cassette (`@AssertumTrafficCassette`); `scenario save` prints it with the replay command. Run such a test only with `assertum --timeout 900s test run <TestName>`: the host answers the app from the cassette instead of the network (reproducible, no backend needed) and, with `appStateBeforeRun: clear`, wipes the app's data first, so the run needs no manual `pm clear`. A direct Gradle run of the same class goes to the live network. Commit `cassettes/` with the tests.

Backend (API) tests are written only when you ask: `assertum scenario save <TestName> --backend-tests default` (the project's configured languages, Python unless configured; or `all`, or a list, `--backend-tests python,go`) generates them from the cassette recorded with the test, under `backend-tests/<language>/<package>/`: the recorded requests replayed against a backend and its answers checked. A plain `scenario save` writes none. It needs `trafficConfig.backendTests` in `assertum.json`; when generation is not possible the test is still saved and a warning says why. `assertum test backend [<TestName> …] [--language python,go]` generates them later for tests already saved and prints, per test, the directory, the run command and the base URL variables to set (one per recorded host, e.g. `EXAMPLE_ORG_BASE_URL=https://example.org`). Do not edit generated files: regeneration replaces an untouched one, but refuses a hand-edited one, names it and writes nothing (Assertum has no `--force`) — put the change in the suite's own steps file (`steps.py`, `Steps.kt`, `steps_test.go`, `steps.ts`) or `proximo-names.json`, or delete the edited file and regenerate. The test's `testdata/<test>/` is not protected: every regeneration deletes and rewrites it, hand edits included.

## Tree After Actions

`treeAfterAction` in `assertum.json` sets what `assertum action run` prints after the action:

- `full` (default): the tree.
- `none`: a line `screen new|same · <n> nodes · "<first text>"`.
- `screen`: the tree only when no ScreenObject covers the new screen; otherwise `screen same|new · ScreenObject <Name> (was <Name>) · <n> nodes` (`(was …)` only when the action left another ScreenObject).
- `search`: never a tree — not after actions or steps, and `tree get` refuses the whole screen (`tree_search_only`); the `screen …` line names the screen (with its ScreenObject when one covers it).

**Act and check by words** (the way with `search`): `--find "<words>"` instead of `--uid` on `action run` / `assert run` (`find=` in `--do`) — the words of `tree search` below. Plan the route from the scenario and send several steps at once (chain with `&&`, or repeat `--do`: each `find` waits for the screen the previous step leaves). The answer names the uid found. The answer to an action that changed the screen lists labels of that screen (`labels: … | …`): when the label you need is in the line, take the words for the next `--find` from it, with no search of its own. The line is a selection: a tail `+N more` means the screen has other labels too — then `--find` the text directly or look it up with `tree search`; only a line without that tail is the whole list. `FIND_AMBIGUOUS` / `FIND_NO_MATCH`: nothing was sent, the candidates are printed — take a uid from them. Run `tree search` itself only when that did not help or to look around.

**Name the screen on the step**: `--screen <Name>` on `action run` / `assert run` (`screen=<Name>` in `--do`) — the ScreenObject the target is on. It is selected, or created from the current screen when the project has none of that name, before the step runs: no separate `screen create` / `screen select`; the answer says `[screen] created <Name>` or `[screen] selected <Name>`. On a new screen name it on the first step there: it is created without your reading the screen, and one call can go through several screens.

**Searching by words**: `assertum tree search "<words>"` — words of the element's text, content description, test tag or resource id, plus its kind (`button`, `field`, `tab`, `switch`, `checkbox`, `icon`, `list`): `"search button"`, `"email field"`, `"Got it"`. It prints the best candidates: `<uid> <kind> "<label>" id=… tag=… flags [→ click <uid>]`. `(content)` after the label: the control has no label of its own, the words are its content's. `→ click <uid>`: the matched node takes no click — tap that uid (`--find` does); assert text on the matched node. With `search`, `tree get --uid <uid>` and `element view --uid <uid>` show only that node and its direct children (a list's rows, a sheet's items). On no match, try other words of the label or id, or scroll the list the answer names and search again.

No tree printed: `assertum tree find --text <text, tag or id>` searches the tree taken after the action; or run a ScreenObject step (`assertum step list`). `assertum tree get` only on an unfamiliar screen where you must choose a target or create a ScreenObject. `window opened:` / `window closed:` lines still come.

## iOS projects

`init` currently performs Android project/dependency setup. Create or edit an iOS config through
Desktop's iOS setup form, then address it with `--config <path>`; do not run Android initialization,
APK installation, ADB reverse or recorderclient Maven publication for iOS. Use
[verify-assertum-ios-locally](../verify-assertum-ios-locally/SKILL.md) for native prerequisites,
recorder package/target setup and separate offline XCTest execution.

Use the same device list/select and session commands with the iOS config. Device identity is an
opaque Xcode destination, and `running` requires an authenticated native runner with a usable
initial frame. iOS requires macOS/Xcode for local execution. Discovery or build success does not
prove signing, physical network readiness or target source membership.

Native trees expose XCUI accessibility identifiers, labels, values and app/window scope. Choose
only advertised supported actions/assertions and use fresh frame UIDs. Native artifacts use
`.swift` plus sibling `.assertum` metadata. Desktop and MCP expose the full typed native parameter
creation UI/schema; the CLI's legacy `--arg`/`--template` form is text-oriented. Do not invent CLI
flags for locator-use declarations. `test run` remains Android-only until its native execution
path is implemented; run saved Swift through the selected Xcode UI-test target offline.

## Exit Codes

1 command failed; 2 usage error; 3 no recorder session (`assertum session start`); 4 host unreachable (`assertum host status`, `assertum host logs`; `host_port_in_use` / `host_orphaned`: `assertum host stop --force`); 5 authentication (`assertum auth login`); 6 device (step 2); 7 JVM too old (JDK 21, `JAVA_HOME`).

## Reading the Project

`assertum project view` prints the `config=` path of `assertum.json` (`workDirPath`, `testsPath`, `screensPath`); `assertum screen list` gives ScreenObject paths. Follow the package convention in use. App sources are planning input (flow, stable identifiers), not an authoring channel.

## Recovering From Common Failures

- **`host_timeout` or `host_response_lost` (exit 1)** — the command may be recorded or still recording. Do not repeat the command blindly (the step may be recorded twice). Do not restart the session. Read `assertum scenario view` and `assertum host logs` (same `--config` and `--session`); repeat only when the scenario lacks the step. A `host_timeout` message names the stage the command is stuck at (`device`, `frame_wait`, `enrich`, `tree_fetch`, ...) and how long, also in `error.details` as JSON; `"stateQuery":"unanswered"` there means the host does not answer at all. If it recurs on the same screen, stop and report a tool failure: the error code, the exact command, the stage and the screen.
- **`command_not_prepared`** — nothing was sent to the device; the first line names the cause (`STATE_PROPERTY_ABSENT`, `TEXT_CHANGED`, `TARGET_UNDER_OVERLAY`, an ambiguous locator), the `Tip:` the fix.
- **`session start --wait` never leaves `STARTING`** — `assertum doctor project` checks the app's `android.permission.INTERNET`; `assertum doctor env` checks the client.

## Tooling Rules

- Drive the app only through `assertum`; no other UI automation.
- `--no-input` (never prompts) in every agent and CI invocation; `--json` when another tool parses the output; `--limit` to bound it.

## Host start policy

- STARTS_HOST: `session start`, `session restart`, `device list`, `device select`, `device view`, `test run`, `test list`, `test view`, `test backend`, `project list`, `project view`, `screen list`, `screen view`, `mcp`.
- DOES_NOT_START_HOST: `session status`, `session stop`, `session watch`, `host status`, `host list`, `host stop`, `host logs`, `tree get`, `tree find`, `tree search`, `tree watch`, `action run`, `assert run`, `step list`, `step view`, `step run`, `step create`, `scenario view`, `scenario edit`, `scenario save`, `scenario export`, `scenario clear`, `scenario replay`, `screen select`, `screen create`, `state view`, `element view`, `screenshot save`, `screenshot print`, `test watch`, `api`.
- EXPLICIT_HOST_CONTROL: `host restart`.

`--no-spawn` suppresses every launch, including `host restart`; `assertum host status` checks without starting. The host stays resident after a saved-test run: `assertum host stop` for CI cleanup.
