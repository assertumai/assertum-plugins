---
name: assertum-naming-backend-test-steps
description: Use after backend tests were generated from recorded traffic (`assertum scenario save --backend-tests`, `assertum test backend`, or proximo's test export) and their steps still carry derived names such as `get_w_api_piprop_thumbnail` or titles such as `GET /w/api.php · piprop=thumbnail` — when asked to "назови шаги по-человечески", "сделай backend-тесты читаемыми", "give the API steps meaningful names", "rename the generated steps", or to make the Allure report of generated backend tests readable. Gives every step a meaningful title and identifier through the suite's `proximo-names.json`, regenerates, and verifies; never edits a generated file.
---

# Naming the steps of generated backend tests

## What the generator does, and what is left for you

The generator (proximo test export) already produces everything that can be derived
from the traffic: the suite layout, the steps, their parameters, the checks, and a **derived** name
for every step:

| | Derived by the generator | What only a reader of the API can add |
|---|---|---|
| Title (log, failure text, Allure) | `GET /w/api.php · piprop=thumbnail` | `Search articles by title prefix` |
| Identifier (the scenario code) | `get_w_api_piprop_thumbnail` | `search_articles` |
| Parameter | `gpssearch` | `prefix` |

The derived form is exact but says *how* the request looks, not *what it is for*. The purpose is
not in the traffic, so no code generation can produce it — that is the one thing this skill adds.
Everything else stays the generator's: do not restructure, reorder, merge or re-check anything.

## The one file you write

`<suite>/proximo-names.json` (next to `proximo-suite.json`; for Assertum the suite is
`<backendTests.outputPath>/<language>/api_suite`, one per language — `python`, `go`, `typescript`,
`kotlin`). The generator writes it once, empty, never overwrites it, and reads it on **every**
export — so names survive regeneration. Each language's suite has its own file and its own catalog.
**Do not copy one language's file into another blindly.** A `derived` name depends on the history
of that suite, not only on the traffic: a new step is named after its endpoint, and the endpoint
and the step take the name of whichever request shape reached that suite first; later shapes get a
discriminator, and the names taken by earlier steps push a new one aside. A Python suite started
from `GET /search?q=…` and a Go suite started from `GET /search?id=…` can give the same derived
name to different steps, and a copied file then silently names the wrong step — no
`unmatched` note warns about it. Carry names across languages by the step's `key` instead (see
step 3).

```json
{
  "step_titles": {
    "get_w_api_piprop_thumbnail": "Search articles by title prefix"
  },
  "step_names": {
    "get_w_api_piprop_thumbnail": "search_articles",
    "get_w_api_piprop_thumbnail.gpssearch": "prefix"
  }
}
```

- **Key** — the step's `derived` name from **this suite's** `proximo-suite.json` (`steps[].derived`).
  It stays the key after a rename, so the file never needs re-keying. A parameter is
  `<step derived>.<parameter derived>` (`steps[].params[].derived` of that step).
- `steps[].key` in the catalog is the request shape the step is found by — the same shape gives the
  same `key` in every language's catalog. It is what identifies a step across languages; `derived`
  is not.
- **`step_titles` value** — one line of 1–120 characters: no `"`, no `\`, no control character
  (tab and line break included), and no space or other whitespace at the start or the end. Any
  natural language.
- **`step_names` value** — an identifier of ASCII only: a Latin letter `A–Z`/`a–z`, then Latin
  letters, digits `0–9` and `_` (no Cyrillic, no `-`). Two steps cannot share one.
- No other field is accepted; an unknown field fails the export.

### The files of a suite, per language

| Language | Suite data (titles, what a step sends) | Steps (one method per step) | Scenarios of the tests | The project's own steps |
|---|---|---|---|---|
| Python | `suite_data.py` | `steps_generated.py` | `test_<test>.py`, `<test>_data.py` | `steps.py` |
| Go | `suite_data_test.go` | `steps_generated_test.go` | `<test>_test.go`, `<test>_data_test.go` | `steps_test.go` |
| TypeScript | `suite-data.ts` | `steps.generated.ts` | `<test>.test.ts`, `<test>.data.ts` | `steps.ts` |
| Kotlin | `SuiteData.kt` | `GeneratedSteps.kt` | `<Test>Test.kt`, `<Test>Data.kt` | `Steps.kt` |

Besides these, every suite holds one client file per backend host (`api_<host>.py`,
`api_<host>_test.go`, `api-<host>.ts`, `<Host>Api.kt`), the support files (`proximo_*`,
`proximo-*`, `Proximo*`) and `testdata/`.

**Never edit** a generated file — every file in the table except the project's own steps and
`proximo-names.json`, plus the client and support files. Each starts with a
`proximo:generated sha256=…` line; an edited one makes the next export refuse to write anything.
**Do not edit `proximo-suite.json` either.** It carries no checksum and is rewritten by every
export, but the next export also reads it back as the catalog of the suite, so a hand edit is not
refused — it silently changes what the next export generates, and is then overwritten.

## Steps

1. **Read the suite** — one language is enough to decide the purposes. `proximo-suite.json`
   lists every step: `key`, `derived`, `name`, `endpoint`, `params`, `owners` (the tests that call it). The
   suite data file shows what each step sends (its query, headers and body constants) — that is the
   evidence of its purpose. The scenarios show the order of calls, the UI step each call followed,
   and which values the UI test typed or asserted.
2. **Decide the purpose of each step** from that evidence: the endpoint, the constant query or body
   fields (`action=…`, `generator=prefixsearch`), the parameters, the checked response fields, the
   UI step it belongs to. If the project has API documentation or an OpenAPI file, use its
   operation names.
3. **Write `proximo-names.json`** — a title for every step, an identifier where the derived one is
   unclear, a parameter name where the wire name is cryptic. Then, **for every other language's
   suite, check each key in that suite's catalog before carrying the name over**: find the step
   whose `steps[].key` equals the `key` of the step you named, and key the entry by *that* step's
   `derived` (for a parameter: the parameter of that step with the same `place` that fills the same
   query field, header or path segment, and its `derived`). Where the `derived` names agree, the
   entry is copied as is; where they differ, re-key it; where no step of that suite has the `key`,
   leave the entry out of that language and say so. Never carry an entry by its `derived` name
   alone.
4. **Regenerate every test of the suite in every language that has a `proximo-names.json`**, not one
   test and not only the configured languages: a renamed step is renamed in a scenario only when
   that scenario is exported again, and a language left out keeps its old names. With Assertum:
   list the languages whose `<backendTests.outputPath>/<language>/api_suite/proximo-names.json`
   exists, and name them all —
   `assertum test backend --language python,go,typescript,kotlin` (only those that exist; no test
   operands, so every saved test with a cassette is regenerated). Without `--language` the command
   regenerates only `trafficConfig.backendTests.languages`, so a suite generated earlier with
   `--backend-tests all` or another list would not get the new names. With proximo directly: the
   same export command as before, naming every cassette of the suite and every template.
5. **Verify** (see below). Fix the file and regenerate until clean.

## Naming rules

- **Name the purpose, not the wire.** `Search articles by title prefix`, not `Query API with
  generator prefixsearch`.
- **Title:** an imperative phrase a tester would say aloud, starting with a verb: `Load article
  summary`, `Place an order`, `Sign in`. No step number (it is added at run time), no HTTP method,
  no trailing period.
- **Identifier:** the title in `snake_case`, shortened: `load_article_summary`. Verb first, the same
  verb for the same kind of action across the suite (`load_…` / `create_…` / `update_…` /
  `delete_…` / `search_…`).
- **A step is reusable: do not name it after a recorded value.** A step whose path froze a value
  (`/page/summary/Albert_Einstein`) is `Load article summary`, not `Load the summary of Albert
  Einstein`.
- **Steps of one endpoint must stay distinguishable** — name what differs between them.
- **Write titles in the language the project's tests and reports already use.**
- **When the evidence does not tell the purpose, leave the step out of the file.** A derived title
  is honest; a guessed one misleads. Say which steps you left and why.

## Verification

After regenerating:

1. Every entry took effect, in every language. Check it in the regenerated `proximo-suite.json`
   first — it is plain JSON, with no escaping or respelling:
   - a step entry of `step_names`: the step with that `derived` has `name` equal to your identifier;
   - a parameter entry (`<step>.<param>`): that step's parameter with that `derived` has `name`
     equal to your name. A parameter rename creates no method — it changes the parameter of the
     step's method (and the argument name the scenarios pass), so do not look for a method by it;
   - a `step_titles` entry: the step's title constant in the suite data file (`<NAME>_TITLE` in
     Python and Kotlin, `<name>Title` in Go and TypeScript) holds your title **as a string literal
     of that language**, not necessarily byte for byte: Python and TypeScript write `'` as `\'`,
     Kotlin writes `$` as `\$`, Go and Kotlin may write rare characters as `\u…` escapes. Compare the
     unescaped value, not the raw line.
   The method of a renamed step is spelled in the language's case — `def search_articles(`
   (Python), `func (s *GeneratedSteps) SearchArticles(` (Go), `async searchArticles(` (TypeScript),
   `fun searchArticles(` (Kotlin) — and the generator may respell a name that collides with a
   keyword or a member of the suite; the catalog `name` is the authority. An entry with no effect
   has a wrong key — compare with `steps[].derived` in that language's `proximo-suite.json`.
   (proximo's own export report also lists them as notes `step-title-unmatched: <key>` /
   `step-name-unmatched: <key>`.) An entry that took effect on a step with a different `key` than
   the step you meant is the blind-copy mistake above: re-key it.
2. No scenario calls a name that no longer exists: every step a scenario calls is defined in the
   generated steps file or in the project's own steps file. If the project's own steps file
   overrides or calls a step you renamed, rename it there too — that file is the project's and is
   not regenerated. In Go, TypeScript and Kotlin a stale call fails the build of the whole suite.
3. Run the suite. Names change nothing that is sent or checked, so the result must be the same as
   before your change: the same tests pass, the same steps fail with the same differences. A new
   failure means a scenario was not regenerated or `steps.py` still uses an old name.
4. Regenerate once more: nothing changes.

## Common mistakes

| Mistake | Fix |
|---|---|
| Editing a generated steps file or a scenario by hand | Revert; put the name in `proximo-names.json` and regenerate |
| Writing names into one language's `proximo-names.json` only | Carry them into every language's suite, keyed by that suite's catalog |
| Copying one language's `proximo-names.json` into another | Match steps by `steps[].key` in each catalog and key by that suite's `derived` |
| `assertum test backend` without `--language` after generating extra languages | Name every language that has a `proximo-names.json` |
| Keying by the new name after a rename | The key is always `derived` from the catalog |
| Regenerating one test after renaming a shared step | Regenerate every test of the suite |
| Naming a step after the recorded value in its path | Name the action; the value is data |
| Titling every step, including ones whose purpose is a guess | Leave those derived and report them |
