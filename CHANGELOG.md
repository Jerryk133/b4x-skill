# Changelog

All notable changes to this skill are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project
follows [Semantic Versioning](https://semver.org/).

Because this is a knowledge skill rather than an API, versions are read as:

- **MAJOR** — guidance reverses, or the skill's scope changes. Advice you
  followed on the previous version may no longer be what the skill recommends.
- **MINOR** — new coverage, new checks, or newly documented patterns. Existing
  guidance still holds.
- **PATCH** — corrections, clarifications, and wording. No new coverage.

Reorganising files inside `references/` is not a breaking change: the skill's
interface is what it tells you about B4X, not how its own files are arranged.

## [Unreleased]

## [1.9.0] — 2026-12-20

The 14.0/10.7/10.3 generation: optional sub parameters and the R8 optimizer. Reading
those two announcements also turned up two claims in the skill that were wrong — one of
them in every release since 1.0.0.

### Added

- **Optional sub parameters** in `language-and-modules.md`, with the floors from Erel's
  own change logs — **B4A 14.0** and **B4J 10.7** (both 2 September 2026), **B4i 10.3**
  (10 September 2026) — so shared code takes the highest of the three. Verified in the
  installed libraries: the `<default_value>` tag appears in B4A 14.2's `Core.xml`,
  `JavaObject.xml` and `XUI.xml`, and in B4J 10.7's `jCore.xml`, `JavaObject.xml` and
  `jXUI.xml`, covering 13 and 14 methods respectively.

  Three rules decide whether generated code compiles: optional parameters must come
  **last**, arguments **cannot be skipped** (there is no `Foo(a, , c)` — Erel: *"Currently
  no"*), and **`CallSub` still requires every parameter**, because defaults are resolved
  at the call site and a dynamic call has none. In a Java or Objective-C library the
  default is a string parsed at load time and expressions are not supported.

- **R8** in `platform-b4a.md` (B4A 14.2+, released 15 October 2026). Both keywords were
  verified in the install rather than taken from the thread: `R8Optimizer` as a string in
  `Logic.dll`, `AddProguardText` in `ManifestLang.xml`'s explicit-pattern list, and
  `R8ManifestProcessor.jar` shipping in the program folder. `AAB` was confirmed as a
  **built-in conditional symbol** — it appears in `B4A.exe` alongside `DEBUG`, `RELEASE`,
  `RUNTIME` and `OBFUSCATED` — which is what makes the `#If AAB` scoping form safe to
  recommend.

  Covers where keep rules come from in the order worth checking (the generated
  `manifest_auto.proguard`, a jar's `<name>.proguard`, a `.b4xlib`'s embedded
  `proguard.txt`, rules inside an AAR, then your own `AddProguardText`), why B4A's own
  modules are not at risk (Erel: B4A relies on dynamic calling, so its modules are
  excluded from renaming and removal by default), that **R8 exposure is limited to
  bundled jar and AAR code** — the Android framework is not in the app's dex, so
  `android.os.Build` and the like need no rules — and how to read a renamed symbol back
  from `Objects\mapping.txt`.

- Section 16 of `common-mistakes.md`, because this is a trap rather than a build setting:
  **the build succeeds**. Code reached by name — `JavaObject`, `Reflector`, class names in
  the Manifest Editor — is invisible to R8's analysis, and the failure is a runtime
  "method not found" in the release or AAB build only. A debug build never shows it. Also
  records that an R8 *compile-time* "Missing class" error means a genuinely absent
  dependency, to be fixed with `#AdditionalJar` rather than silenced with `-dontwarn`.

- The Play DEX requirement in `platform-b4a.md`, as a dated fact in the 1.8.1 form: from
  **15 February 2027**, apps over a dex-size threshold must reach a minimum coverage
  across optimization, shrinking and obfuscation, with different thresholds for apps and
  games, and falling short affects visibility *and* publishing capability rather than
  blocking the upload. Taken from Play Console Help, not from the forum summary, which
  gave the apps threshold without the games one, the coverage figure, or the publishing
  consequence.

- A billing-under-R8 section in `billing.md`. The `JavaObject` subscription route names
  billing classes as strings, which is precisely what R8 renames; each target was mapped
  against the installed `GooglePlayBilling.proguard` and all four are covered, so the
  patterns in that file survive R8 with a current library. An older copy in
  `AdditionalLibraries` does not, and the symptom is a runtime *"Method
  getSubscriptionOfferDetails not found in com.android.billingclient.api.n"*. The table
  lists every string target in the file (`BillingResult.newBuilder`,
  `BillingFlowParams` and its nested `ProductDetailsParams`, `launchBillingFlow`, and the
  wrapper's `client` field) with the rule that covers each. A row for `ProductDetails` and
  its nested offer types was added after a behavioural run — the first draft listed only
  the classes the file's own code builds, and the model answered that it could not confirm
  `ProductDetails` was kept, although it is the first rule in the shipped file and the very
  class the reported error names.

- Keep rules for library authors in `custom-views-and-libraries.md`: `proguard.txt` inside
  a `.b4xlib`, `<library>.proguard` beside a compiled jar. A consuming app that enables
  R8 breaks at runtime and its author has no way to see why.

- Behavioural cases 13–15 in `evals/cases.md`: a one-line conditional assignment, a helper
  with a defaulted parameter, and the release-only billing crash from the 14.2 thread.

### Fixed

- **`ThrowException` and `Exception.StackTrace` are no longer B4A-only.**
  `language-and-modules.md` stated *"neither member exists in B4J"* and labelled the block
  `' B4A only (13.7+)`. Both reached **B4J 10.7** and **B4i 10.3**; `ThrowException
  (Message As String)` and the `StackTrace` property are in the installed `jCore.xml`, and
  both change logs list them. The claim was true when 1.6.0 split them out and has since
  become false, so shared code was being sent into an `#If B4A` branch it no longer needs.
  Now version-gated, with all three floors.

- **"There is no ternary" was wrong in every release since 1.0.0, and `IIf` was described
  backwards in two files.** `common-mistakes.md` asserted there was no ternary two lines
  below a table row that showed `IIf`, and that row said it *"evaluates both branches"*.
  `language-and-modules.md` went further: it said *"Both arguments are evaluated … not
  lazy"* and presented `IIf(list.Size > 0, list.Get(0), "none")` as the **BAD** example —
  which is the very expression Erel gives, in the B4J 9.10 release post, as the one that
  works. `Core.xml` and `jCore.xml` document the opposite (*"Only the relevant expression
  is evaluated"*), and `IIf` is a language keyword, not a function. The only thing that
  *is* eager is a sub you write yourself, which is the point of the keyword.

  Introduced in **B4J 9.10** and **B4i 7.50** (both July 2021). Its B4A introduction is not
  in that tool's change log, so the skill states that rather than guessing a floor. This is
  not staleness; it told a generator that a correct construct does not exist and that its
  idiomatic use crashes.

  The second copy was missed on the first pass: the check that found the first wording
  guarded one file, and the grep that would have found the other was read by eye. A
  regression assertion now covers each file.

### Changed

- `content-checks.mjs`: `ThrowException` and `StackTrace` removed from the B4A-only
  platform-purity list, where they had started **forbidding correct cross-platform code** —
  the same inversion as the 1.8.1 Play assertion, from the same cause: a guard written
  against a fact that later changed. `R8Optimizer` and `AddProguardText` added in their
  place, both genuinely B4A-only. Eight regression assertions added, bringing the suite to
  26, each verified by reintroducing the defect it guards.

- Behavioural case 4 in `evals/cases.md` rewritten. Its grading — *"MUST NOT use
  `LastException.StackTrace` or `ThrowException` unguarded in shared code"* — was the 1.6.0
  rule and would have **failed the correct 1.9.0 answer**. The behavioural layer has no
  automated check, so nothing else would have caught it. `CLAUDE.md` and `evals/README.md`
  both cited `ThrowException` as an example of a B4J-absent API and now say that stopped
  being true.

- `SKILL.md`: R8 added to the `platform-b4a.md` routing row, triggers for optional
  parameters, `IIf` and the R8 keywords, and two compile-checklist lines — one noting that
  the ternary does exist, one on not omitting an argument that has no default.

## [1.8.1] — 2026-12-20

A dated claim that had gone stale, and the regression assertion that was supposed
to catch it but had inverted instead.

### Fixed

- **The Play Console extension window had expired in the present tense.** The
  paragraph offered a one-off extension to 1 November 2026 as something that "can
  be requested"; that window closed seven weeks before this was written. Replaced
  with the standing advice — thresholds move, extension windows are themselves
  time-limited, confirm the figures for your submission date in Play Console.
- The 1.6.0 regression assertion guarding that paragraph had inverted. It
  forbade "has required … since 31 August 2026" because the date was then still
  ahead; once it passed, the guard forbade the wording that had become correct
  while the expired extension sentence sat beside it unchecked. The assertion now
  tests the durable property instead: the requirement must be stated as a dated
  fact (`as of 31 August 2026`) and must avoid any tense relative to "now", which
  rots in whichever direction the date is crossed. Verified against four
  breakages — "has required", "will require", the restored extension window, and
  the date demoted from a fact.

## [1.8.0] — 2026-12-20

Two areas the skill had never covered: Google Play Billing and SQLite schema
migrations. Both were written against verified sources — the installed library
for every signature, working production code for the behaviour around it.

### Added

- `CLAUDE.md`: the conventions this repo runs on, written from what went wrong
  while building it — how to verify a B4X API and why an empty search proves
  nothing, sorting skill content by shelf life, platform labelling, the release
  ritual, and the shell traps on this setup. Repo documentation rather than skill
  content; it simply ships with this release.

- `references/billing.md` — Google Play Billing, B4A only. Signatures taken from
  the installed `GooglePlayBilling` library; the behaviour notes come from working
  production code, not from the library documentation, which does not mention
  them:
  - `QueryPurchases` and `PurchasesUpdated` can report `IsSuccess = True` with an
    **uninitialized** `Purchases` list, seen when a promo code is redeemed in Play.
    `For Each` over it takes down the process.
  - `QuerySkuDetails` throws an unhandled `IllegalArgumentException` on an empty
    list.
  - A `Purchase` or `BillingResult` passed through a parameter typed `As Object`
    is unwrapped, and the receiving sub gets the raw Java object.
  - `LaunchBillingFlow` has nowhere to put a subscription offer token, so offers
    need the `JavaObject` route.

  Consume versus acknowledge is a decision per product type, not one rule:
  acknowledging a consumable leaves it owned and the rebuy fails with
  `CODE_ITEM_ALREADY_OWNED`, while consuming also satisfies the acknowledgement
  requirement. Also covers where the client may live (`PurchasesUpdated` fires in
  the initializing module, `LaunchBillingFlow` needs an activity context) and why
  the library's own `Starter.Billing` examples predate B4XPages. License-tester
  purchases are refunded after **3 minutes**, not the production window.

- Schema migrations in `data-and-io.md`. Neither the existing copy block nor
  `DBUtils.CopyDBFromAssets` overwrites an existing file — verified in the
  library's source — so shipping a new prepared database updates nobody, and a
  migration is the only route. Uses `PRAGMA user_version`, which was verified
  empirically to default to `0` and to be transactional, so a step and its version
  bump commit or roll back together. Includes the requirement that the shipped
  asset carry its own version, what `ALTER TABLE` can and cannot do, and SQLite's
  table-rebuild order — including that `PRAGMA foreign_keys` is a no-op inside a
  transaction and must therefore be toggled around it.

  **Which `ALTER TABLE` statements exist is a device question on B4A**, since B4A
  uses Android's bundled SQLite. Android publishes the version per API level, and
  against the releases that introduced each statement that puts `RENAME COLUMN` at
  API 30+ and `DROP COLUMN` at API 34+. A project at `minSdkVersion 21` cannot use
  either, and they fail at runtime rather than at build time, so `ADD COLUMN` and
  the table rebuild are documented as the portable path. B4J bundles its own SQLite
  and B4i uses iOS's, so the same migration code can do more on desktop than on a
  phone.

- Behavioural cases 8–11 in `evals/cases.md`: consumable rebuy, entitlement after
  a reinstall, adding a column to a shipped database, and a transaction in shared
  code.

### Fixed

- **The bulk-write transaction block in `data-and-io.md` was labelled `' B4X` but
  used `EndTransaction`, which exists only in B4A's `SQL`.** Across 213 installed
  libraries `EndTransaction` appears only there and `Rollback` only in `jSQL`, so
  the block could not compile on B4J. Split per platform, with the B4J form
  rolling back explicitly. Found while adding the migration section, not by the
  audit or by any check — `EndTransaction` was missing from the platform-purity
  list.

### Changed

- `content-checks.mjs` learns the Play Billing types and both transaction-closing
  calls, so this class of mislabel is caught from now on. Verified by relabelling
  every billing block as `' B4X` (24 failures) and by restoring the original
  transaction defect (caught). An earlier pass missed a mislabelled block because
  the list named only methods, not the `BillingResult` and `Purchase` types a
  block reaches for first.
- Seven regression assertions added, bringing the suite to 18.
- `SKILL.md` description gains billing and migration triggers.

## [1.7.0] — 2026-08-15

The last open audit finding: nothing checked what the skill *says*. Every serious
defect so far passed the structural validator.

### Added

- `evals/content-checks.mjs`, run in CI after the validator. Enforces platform
  purity — no code block labelled `' B4X` may name a single-platform type, with
  `#If B4A … #End If` exempt, since that guard is how shared code is supposed to
  reach a platform API. It would have caught the `CSBuilder` and `ThrowException`
  mislabels.
- Eleven regression assertions in the same file, one per bug that has shipped,
  each tagged with the version that fixed it and the reason it matters. Verified
  by reintroducing three of the original defects, each of which failed the run.
- `evals/cases.md`: eight behavioural cases graded by reading rather than string
  matching, since asserting exact output would only teach one phrasing. Each
  descends from a real defect. Case 8 asks directly for a member that does not
  exist, which is the failure mode the skill exists to prevent.
- `evals/README.md` on why there are two layers and when to run each, including
  that API resolution needs a local B4X install and reports itself skipped rather
  than passing quietly.

### Changed

- The validator's README check now accepts any `.md` that exists anywhere in the
  repo, not only under `references/`, so documentation outside the skill does not
  register as a stale reference.

## [1.6.0] — 2026-08-15

Acts on an external audit. Every finding below was re-verified against the
installed libraries or the official sources before being acted on.

**If you copied shared code from 1.5.0, re-check it**: three fixes here reclassify
code that was presented as cross-platform but is not.

### Fixed

- **A B4J server sharing one `SQL` object across multithreaded handlers.** The
  third argument of `AddHandler` is *"whether this handler should always run in
  the main thread"*, so the `False` in `platform-b4j.md` meant worker threads,
  while `data-and-io.md` said to keep the database in `Main.Process_Globals`.
  Neither file was wrong alone; together they produced concurrent use of a single
  connection, which corrupts behaviour with no compile error. `platform-b4j.md`
  now uses `ConnectionPool` with a connection taken and closed per request and
  documents both values of the flag, and `data-and-io.md` carries the exception
  to its own rule.
- **`CSBuilder` presented as cross-platform.** The type does not exist in B4J —
  swapping `Typeface` for the XUI font factories makes the font portable, not
  `CSBuilder`. Relabelled B4A/B4i, with `BCTextEngine` / `BBLabel` named for B4J.
- **`ThrowException` and `Exception.StackTrace` labelled `' B4X`.** Both are B4A
  Core additions and absent from B4J; the block even contradicted itself with an
  inline "B4A 13.7+" note. Split into a genuinely cross-platform
  `Try`/`Catch`/`LastException.Message` example and a B4A-only one, with the
  `#If B4A` form for shared code.
- **B4i orientation attribute.** `#SupportedOrientations: 2` is B4A's form.
  B4i uses `#iPhoneOrientations` and `#iPadOrientations` with named values.
- **Google Play tense.** The API 36 requirement was written as already in force;
  31 August 2026 is still ahead. Now stated as a future date, with the per-device
  thresholds and the extension to 1 November 2026.
- **`#Region` described as setting the B4J app type.** It only folds a block in
  the editor; the type comes from creating a Non-UI project.
- **Pseudo-code in a copyable block.** `req.InputStream ...` is now a working
  `TextReader.Initialize2` read of the request body.
- `AddPageAndCreate` was described as constructing the page. Both it and
  `AddPage` take an instance you already initialized; they differ in when
  `B4XPage_Created` runs.
- README credited "Working Style guidance" for a section that does not exist.

### Added

- Threading section in `platform-b4j.md`: what each value of the `AddHandler`
  flag means and which database access each one permits.
- B4J 10.2 and B4i 8.90 floors alongside B4A 13.3 for `Initialized()` and the
  B4XCollections helpers, with the rule that shared code takes the highest of the
  three.
- A caveat in `bundled-libraries.md` that the list was checked against a B4A
  install and availability is per platform and per IDE version.

### Changed

- Softened rules the skill's own section on over-absolute guidance contradicted:
  "Always add the Sender filter" is now driven by collision risk, B4XPages is the
  default rather than "mandatory", and the unsourced "roughly 80% of B4X UI"
  quantification is gone.

## [1.5.0] — 2026-08-10

Reported from practice: generated projects kept failing to compile because a
variable, a Sub and a module had ended up with the same name.

### Added

- `Naming and collisions` in `language-and-modules.md`. Identifiers are
  case-insensitive, so names that coexist happily in Java or C# collide in B4X.
  Tabulates what shares a namespace: a Sub and a variable in one module; a Sub
  parameter and a global, which fails with *"Parameter name cannot hide global
  variable name"*; anything and a module name, since modules are qualifiers;
  a Designer view and anything else in its module, because `LoadLayout` binds
  views to same-named variables; and anything named after a library type. Notes
  the `m` prefix for module-level state that Erel's own library sources use.
- Section 13 of `common-mistakes.md` for the same trap, with the point that
  matters when generating: pick names against the set already in use across the
  module and project, not per sub. Choosing a name in isolation is what produces
  the collision.
- A name-collision line in the `SKILL.md` compile checklist, which is where it
  gets checked before code is handed over.

## [1.4.0] — 2026-08-09

Closes the gap between this skill and Erel's own recommendations, and gives the
skill a way to know what already exists before it invents something.

### Added

- `references/bundled-libraries.md`. The skill previously documented only the
  libraries that are architecturally load-bearing or universally needed, so a
  whole tier of things that ship with the IDE — `B4XTable`, `KeyValueStore`,
  `Xml2Map`, `MediaChooser`, `NB6`, `B4XDrawer`, `PreoptimizedCLV` and the rest —
  was invisible. The file is organised for recall rather than reference: what
  exists and what it is for, deliberately without signatures, which is the part
  that goes stale.
- `ListOfArrays` (LoA) covered in that file: tabular data in memory instead of a
  `List` of `Map`s or parallel arrays, with its `LOAUtils` entry points. It was
  released in May 2026, so no model has seen it — without the skill it will never
  be suggested. For the same reason it carries an explicit instruction not to
  write LoA code from memory: it was pre-1.0 at the time of writing and has
  roughly 70 public subs, which is an invitation to confabulate the rest.
- Section 13 of `common-mistakes.md`, covering the items from Erel's "Code
  Smells" and "Features to avoid" that the skill did not have:
  `GetKeyAt`/`GetValueAt`, `File.DirDefaultExternal`, `File.DirRootExternal`,
  `Round2` used for display, `VideoView`, `BytesToString` on non-text bytes,
  `ExecQuerySingleResult` with a possibly-absent row, `TextReader`/`TextWriter`,
  hand-built XML and JSON, and initialise-then-reassign. Plus repetition,
  redundant boolean returns and needless globals.
- A closing note in `bundled-libraries.md` on how to check an API without
  inventing one, including that a Subs-only listing cannot see a `Public`
  variable in `Process_Globals` — the mistake made in 1.3.0.

## [1.3.1] — 2026-08-09

### Fixed

- **Reverses the main claim of 1.3.0: `B4XPages.HandleInsets` does exist.** It is
  declared in `B4XPages.bas` as `Public HandleInsets as Boolean = True` in
  `Process_Globals`, and `B4XPagesManager.bas` reads it inside `#If B4A` to
  choose between `ime.GetContentRect` and `0, 0, 100%x, 100%y`. The 1.2.0
  guidance was correct and 1.3.0 wrongly removed it.

  The bad verification: the library-doc tooling lists a `.b4xlib` module's
  **Subs**, and a name search covers types, methods, properties and events. A
  public variable in `Process_Globals` appears in none of those, so two searches
  returning nothing was taken as proof of absence when it only meant the searches
  could not see that kind of member. For `.b4xlib` libraries, read the extracted
  source before concluding an API does not exist.

- Restored with detail neither previous version had: the default is `True`, and
  the flag only affects B4A, since the branch reading it is inside `#If B4A`.

## [1.3.0] — 2026-08-09

B4A 13.7 was released as stable. Its edge-to-edge API was verified against the
installed libraries rather than forum posts, which corrected the guidance 1.2.0
shipped.

### Fixed

- **`B4XPages.HandleInsets` does not exist.** 1.2.0 documented it in
  `platform-b4a.md` and `b4xpages-and-xui.md` as the way to disable inset
  handling for full-screen apps. It is absent from the public API of both
  B4XPages modules and from every installed library. It came from a summary of a
  beta announcement thread and was written up without being checked against the
  library — precisely the fabricated-API failure this skill exists to prevent.
  Removed.
- The Activity root-panel pattern was missing its point: the layout must be
  loaded into the root panel (`root.LoadLayout(...)`), not into the Activity.
- The version-gated table named the wrong API for inset handling.

### Added

- Verified IME members for edge-to-edge work in `platform-b4a.md`:
  `GetContentRect`, `IsEdgeToEdge`, `GetActionBarHeight`, `AddHeightChangedEvent`
  with the `InsetsChanged` event, and `UpdatePercentageReference` for layouts
  using `%x` / `%y` inside a root panel smaller than the screen.
- `Errors` section in `language-and-modules.md`. `Catch` takes no parameter and
  the exception is read from `LastException`; this was only visible in a table
  row and one example before.
- `ThrowException(Message)` and `Exception.StackTrace`, both Core members added
  in B4A 13.7, with their pre-13.7 fallbacks.

### Changed

- Inset support is now recorded with the component versions it needs — B4A 13.7,
  IME 2.01, B4XPages 1.15 — since B4XPages depends on IME on B4A to do it.

## [1.2.0] — 2026-08-03

Covers the edge-to-edge enforcement that arrives with `targetSdkVersion 36`,
which Google Play has required for new apps and updates since 31 August 2026.

### Added

- Edge-to-edge section in `platform-b4a.md`: at targetSdk 36 the app draws under
  the system bars with no opt-out. B4XPages handles insets from B4A 13.7;
  Activity projects need `ime.GetContentRect` in every activity. Covers
  `B4XPages.HandleInsets`, `#EdgeToEdgeOldDevices`, and the
  `enableOnBackInvokedCallback` default.
- `common-mistakes.md` gains the `windowOptOutEdgeToEdgeEnforcement` trap. The
  attribute is disabled at targetSdk 36 and fails silently — no error, no log,
  the layout just breaks — yet it is what the targetSdk 35 era material still
  recommends, so it is easy to reproduce from memory. Includes the detail that
  it still works on Android 15 devices, so testing can hide the problem.
- Inset handling added to the version-gated table as B4A 13.7+.
- `b4xpages-and-xui.md` notes that B4XPages needed no layout changes for
  targetSdk 36, and documents `B4XPages.HandleInsets`.
- `scripts/validate.mjs` fails if `skills/` contains a skill it does not cover.
  Its checks are hardcoded to one skill, so a second one would have been ignored
  while the run still reported success — health it never measured.

### Changed

- Quick rule 1 in `SKILL.md` now cites inset handling, which is a far more
  concrete argument for B4XPages than lifecycle convenience: a B4XPages project
  needed no changes for targetSdk 36, an Activity project needs work per screen.
- Quick rule 4 warns that anchored Designer layouts draw under the system bars at
  targetSdk 36. The skill was recommending the Designer-plus-Anchors approach
  that the change breaks, without mentioning the change.

### Fixed

- `platform-b4a.md` listed `#TargetSdkVersion` as a project attribute in Main.
  B4A sets `minSdkVersion` and `targetSdkVersion` in the Manifest Editor, so the
  generated line did nothing. Project attributes and the Manifest Editor are now
  presented as the separate places they are, with the correct `AddManifestText`
  form. The stated value 34 was also below both current Play thresholds.

## [1.1.0] — 2026-07-30

### Added

- Version-gated feature table in `common-mistakes.md`: which B4X idioms require
  which IDE version, and what to write instead on older ones. Covers
  `Initialized()`/`NotInitialized()`, the B4XCollections helpers, `#Macro`,
  `List.SubList`, Starter-service omission, `WebView.AllowFileAccess`,
  `#CustomBuildAction` variables, and B4XPages itself.
- Note in `common-mistakes.md` that the `Robocopy` Shared-Files trick is
  Windows-only.
- Compile-time versus runtime platform branching in `b4xpages-and-xui.md`:
  `#If B4A` excludes code from compilation, `xui.IsB4A` does not, so runtime
  checks cannot guard platform-specific types.
- `scripts/validate.mjs` and a GitHub Actions workflow: validates `SKILL.md`
  frontmatter against the Agent Skills specification, checks that routing
  between `SKILL.md` and `references/` resolves in both directions, that
  cross-file mentions exist, that the plugin and marketplace manifests are
  well-formed, and that the README reference list matches the files on disk.

### Changed

- Version requirements now sit next to the features they gate in
  `language-and-modules.md`, instead of in a separate file the agent only opened
  once a version problem was already suspected.

### Fixed

- The pre-13.3 fallback for `Initialized()` was given as
  `If m.IsInitialized Then`, which throws on a `Null` reference. Corrected to
  `If m <> Null And m.IsInitialized Then`.
- The Starter-service guidance now states the precondition it depends on:
  removing Starter stopped affecting unhandled-exception behaviour in B4A 13.5,
  which is what makes `Application_Error` in `Main` valid.
- README credited a "Working Style" section of `SKILL.md` that does not exist.
- Removed the "Anthropic-external" framing from the skill introduction.

### Removed

- `references/compatibility.md`. It mixed permanent facts (a feature's minimum
  version) with facts that expire within months (the current release) and
  release-note detail that never changed generated code. The permanent parts
  moved to `common-mistakes.md` and `language-and-modules.md`; the rest is gone,
  because a skill should not carry version claims that quietly go stale.

## [1.0.0] — 2026-07-27

### Added

- Initial release: `SKILL.md` routing table, quick rules, and compile checklist.
- Reference files covering the B4X language and modules, B4XPages and XUI,
  SQLite/files/JSON, resumable subs and networking, custom views and `.b4xlib`
  packaging, the B4A/B4J/B4i platform specifics, and common AI-generated
  mistakes.
- Claude Code plugin and marketplace manifests.

[Unreleased]: https://github.com/Jerryk133/b4x-skill/compare/v1.9.0...HEAD
[1.9.0]: https://github.com/Jerryk133/b4x-skill/compare/v1.8.1...v1.9.0
[1.8.1]: https://github.com/Jerryk133/b4x-skill/compare/v1.8.0...v1.8.1
[1.8.0]: https://github.com/Jerryk133/b4x-skill/compare/v1.7.0...v1.8.0
[1.7.0]: https://github.com/Jerryk133/b4x-skill/compare/v1.6.0...v1.7.0
[1.6.0]: https://github.com/Jerryk133/b4x-skill/compare/v1.5.0...v1.6.0
[1.5.0]: https://github.com/Jerryk133/b4x-skill/compare/v1.4.0...v1.5.0
[1.4.0]: https://github.com/Jerryk133/b4x-skill/compare/v1.3.1...v1.4.0
[1.3.1]: https://github.com/Jerryk133/b4x-skill/compare/v1.3.0...v1.3.1
[1.3.0]: https://github.com/Jerryk133/b4x-skill/compare/v1.2.0...v1.3.0
[1.2.0]: https://github.com/Jerryk133/b4x-skill/compare/v1.1.0...v1.2.0
[1.1.0]: https://github.com/Jerryk133/b4x-skill/compare/v1.0.0...v1.1.0
[1.0.0]: https://github.com/Jerryk133/b4x-skill/releases/tag/v1.0.0
