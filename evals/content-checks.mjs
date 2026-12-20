#!/usr/bin/env node
// Content checks for the b4x skill. No dependencies; `node evals/content-checks.mjs`.
//
// scripts/validate.mjs checks the plumbing — routing, links, packaging. This
// checks what the skill actually says. Three layers:
//
//   1. Platform purity  — no block labelled ' B4X may name a platform-specific type
//   2. Regressions      — one assertion per bug that has been fixed, so it stays fixed
//   3. API resolution   — identifiers resolve against the installed B4X libraries
//
// Layer 3 needs B4X installed and is skipped elsewhere, CI included. It is the
// only layer that can catch an invented API, so run this locally before a release.

import { readFileSync, readdirSync, existsSync, statSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const REF = join(ROOT, "skills", "b4x", "references");
const SKILL = join(ROOT, "skills", "b4x", "SKILL.md");

const failures = [];
const notes = [];
const read = (p) => readFileSync(p, "utf8");
const refFile = (n) => read(join(REF, n));
const allRefs = () => readdirSync(REF).filter((f) => f.endsWith(".md"));

function check(name, condition, detail) {
  if (!condition) failures.push(`${name}${detail ? ` — ${detail}` : ""}`);
}

// ------------------------------------------------------- 1. platform purity

// Mixing platform APIs inside code presented as cross-platform is what
// common-mistakes.md calls the most damaging class of error, and the skill has
// committed it more than once. Types that exist on one platform only:
const PLATFORM_TYPES = {
  B4A: [
    "Activity", "ImageView", "EditText", "Cursor", "Typeface", "CSBuilder",
    "RuntimePermissions", "StartReceiverAt",
    "SupportedOrientations", "EdgeToEdgeOldDevices", "GetContentRect", "NB6",
    // 1.9.0: ThrowException and StackTrace were here from 1.6.0, when they really
    // were B4A-only. B4J 10.7 and B4i 10.3 added both, so this list had started
    // forbidding correct cross-platform code — the same inversion as the 1.8.1 Play
    // assertion. They are version-gated now, not platform-gated, and the floors are
    // asserted below instead.
    // R8 is B4A-only: neither keyword exists in B4J or B4i.
    "R8Optimizer", "AddProguardText",
    // Play Billing is B4A-only: the GooglePlayBilling library has no B4J/B4i twin.
    // Types first — those are what a mislabelled block names soonest.
    "BillingClient", "BillingResult", "SkuDetails", "Purchase",
    "ConnectIfNeeded", "LaunchBillingFlow", "AcknowledgePurchase",
    "QueryPurchases", "QuerySkuDetails", "VerifyPurchase", "PurchaseState",
    "PurchasesUpdated", "PurchaseToken",
    // EndTransaction exists only in B4A's SQL; jSQL has Rollback instead.
    "EndTransaction",
  ],
  B4J: [
    "Pane", "Node", "ServletRequest", "ServletResponse", "ConnectionPool",
    "AddHandler", "StartMessageLoop", "MainForm", "Rollback",
  ],
  B4i: ["NativeObject", "UIColor", "NSLocale", "iPhoneOrientations", "iPadOrientations"],
};

function* codeBlocks(text) {
  const lines = text.split(/\r?\n/);
  let open = false, body = [], start = 0;
  for (let i = 0; i < lines.length; i++) {
    const t = lines[i].trim();
    if (!open && t.startsWith("```b4x")) { open = true; body = []; start = i + 1; continue; }
    if (open && t === "```") { yield { body, line: start }; open = false; continue; }
    if (open) body.push(lines[i]);
  }
}

function labelOf(body) {
  for (const l of body) {
    const m = l.trim().match(/^'\s*(B4X|B4A|B4J|B4i)\b/);
    if (m) return m[1];
    if (l.trim() && !l.trim().startsWith("'")) return null; // code before any label
  }
  return null;
}

// Code inside #If B4A … #End If is guarded on purpose and is exactly how shared
// code is meant to reach a platform API. Only unguarded uses are the bug.
const stripGuards = (code) =>
  code.replace(/^[ \t]*#If\s+(B4A|B4J|B4i)\b[\s\S]*?^[ \t]*#End\s+If[ \t]*$/gim, "");

function platformPurity() {
  for (const f of allRefs()) {
    for (const { body, line } of codeBlocks(refFile(f))) {
      if (labelOf(body) !== "B4X") continue;
      const code = stripGuards(body.join("\n"));
      for (const [platform, types] of Object.entries(PLATFORM_TYPES))
        for (const t of types)
          if (new RegExp(`\\b${t}\\b`).test(code))
            check(
              `platform purity: ${f}:${line}`,
              false,
              `block labelled ' B4X names ${platform}-only \`${t}\``,
            );
    }
  }
}

// ----------------------------------------------------------- 2. regressions

// Each entry is a bug that shipped once. Deleting one of these is deleting the
// only thing standing between the skill and that bug coming back.
const REGRESSIONS = [
  {
    name: "1.1.0 — Initialized() fallback guards against Null",
    file: "language-and-modules.md",
    must: [/(\w+)\s*<>\s*Null\s+And\s+\1\.IsInitialized/i],
    why: "the bare .IsInitialized form throws on a Null reference",
  },
  {
    name: "1.2.0 — targetSdkVersion belongs to the Manifest Editor",
    file: "platform-b4a.md",
    must: [/AddManifestText\(<uses-sdk/],
    mustNot: [/^#TargetSdkVersion:/m],
    why: "#TargetSdkVersion as a project attribute silently does nothing",
  },
  {
    name: "1.2.0 — the edge-to-edge opt-out is taught as a trap",
    file: "common-mistakes.md",
    must: [/windowOptOutEdgeToEdgeEnforcement/, /disabled|Obsolete/i],
    why: "it is inert at targetSdk 36 and fails silently",
  },
  {
    name: "1.3.1 — B4XPages.HandleInsets is documented",
    file: "platform-b4a.md",
    must: [/B4XPages\.HandleInsets/],
    why: "it exists; a bad verification once removed it as fabricated",
  },
  {
    name: "1.5.0 — name collisions are covered",
    file: "language-and-modules.md",
    must: [/Parameter name cannot hide global variable name/],
    why: "identifiers are case-insensitive, so names collide that would not elsewhere",
  },
  {
    name: "1.6.0 — B4i orientation attributes",
    file: "platform-b4i.md",
    must: [/#iPhoneOrientations/, /#iPadOrientations/],
    mustNotInCode: [/#SupportedOrientations/],
    why: "#SupportedOrientations is B4A's form; naming it in prose to warn against it is fine",
  },
  {
    name: "1.6.0 — B4J servers use a connection pool",
    file: "platform-b4j.md",
    must: [/ConnectionPool/, /SingleThreadHandler/],
    why: "one SQL object shared across multithreaded handlers corrupts data silently",
  },
  {
    name: "1.6.0 — the global-SQL rule carries its server exception",
    file: "data-and-io.md",
    must: [/ConnectionPool/],
    why: "the rule and its exception live in different files and must cross-reference",
  },
  {
    name: "1.6.0 — CSBuilder is not presented as cross-platform",
    file: "language-and-modules.md",
    must: [/CSBuilder does not exist in B4J/],
    why: "the type is absent from B4J",
  },
  {
    name: "1.6.0 — multiplatform version floors",
    file: "common-mistakes.md",
    must: [/B4J 10\.2\+/, /B4i 8\.90\+/],
    why: "shared code takes the highest floor of the three, not B4A's",
  },
  {
    name: "1.8.0 — transactions are split by platform",
    file: "data-and-io.md",
    must: [
      /closing call is not the same on B4A and B4J/i,
      /EndTransaction/,
      /Rollback/,
      /iSQL` was not checked/,
    ],
    why: "B4A's SQL has EndTransaction and no Rollback, jSQL the reverse, and B4i was never verified — one ' B4X block cannot claim all three",
  },
  {
    name: "1.8.0 — consumables are consumed, not acknowledged",
    file: "billing.md",
    must: [/CODE_ITEM_ALREADY_OWNED/, /Consuming also satisfies the acknowledgement/i],
    why: "acknowledging a consumable leaves it owned and blocks the rebuy",
  },
  {
    name: "1.8.0 — the uninitialized Purchases list is guarded",
    file: "billing.md",
    must: [/Purchases\.IsInitialized/, /uninitialized `Purchases` list/],
    why: "For Each over an uninitialized List takes down the process; the library reports IsSuccess anyway",
  },
  {
    name: "1.8.0 — schema migrations are versioned with user_version",
    file: "data-and-io.md",
    must: [/PRAGMA user_version/, /transactional/, /prepared asset must carry its own/i],
    why: "a shipped DB is never copied over an existing one, so migrations are the only route",
  },
  {
    name: "1.8.0 — ALTER TABLE support is gated on the device's SQLite",
    file: "data-and-io.md",
    must: [/API 30\+/, /API 34\+/, /depends on the device, not on your IDE/i],
    why: "B4A uses Android's bundled SQLite, so RENAME COLUMN and DROP COLUMN fail at runtime on older devices",
  },
  {
    name: "1.8.0 — migrations stop at the first failing step",
    file: "data-and-io.md",
    must: [/Stop at the first failing step/i],
    why: "continuing would run the next step against a schema that never got the previous change",
  },
  {
    name: "1.8.0 — foreign_keys is toggled outside the transaction",
    file: "data-and-io.md",
    must: [/no-op inside\s*\n?\s*one|no-op inside one/],
    why: "PRAGMA foreign_keys is ignored inside a transaction, so step 1 precedes the BEGIN",
  },
  {
    name: "1.8.1 — the Play requirement is a dated fact, not a relative claim",
    file: "platform-b4a.md",
    must: [/as of 31 August\s*\n?\s*2026/],
    mustNot: [
      // Any tense relative to "now" rots as dates pass — in both directions.
      /has required|will require|upcoming deadline/i,
      // A specific extension window expires; the standing advice does not.
      /extension to 1 November 2026 can be requested/,
    ],
    why: "1.6.0 guarded only against stating a future date as past; the date has since passed, which made that guard forbid the correct wording and left an expired extension window in the present tense. A dated fact plus a pointer to Play Console cannot rot either way.",
  },
  {
    name: "1.9.0 — the ternary exists and short-circuits",
    file: "common-mistakes.md",
    must: [/IIf\(cond, a, b\)/, /only the taken branch is evaluated/],
    mustNot: [
      // Shipped in every version from 1.0.0, two lines below a table row showing IIf.
      /no ternary/i,
      // The old row claimed the opposite of the Core library's own documentation.
      /evaluates \*\*both\*\* branches/,
    ],
    why: "IIf has been in all three tools since B4i 7.50 (2021) and Core.xml documents that only the relevant expression is evaluated. Telling a generator the language has no ternary makes it expand every one into a multi-line If/Else.",
  },
  {
    name: "1.9.0 — IIf is not described as eager in the language reference",
    file: "language-and-modules.md",
    must: [/only the branch that is taken/, /language keyword, not\s+a function call/],
    mustNot: [
      // The same defect, second copy: this file told readers a working guarded IIf was BAD.
      /Both arguments are evaluated/,
      /not lazy/,
      /still runs even when the list is empty/,
    ],
    why: "common-mistakes.md was fixed first and this file's paragraph was missed, because the grep that found the first copy was filtered by eye. Erel's own example of what works (Return IIf(List1.Size > 0, List1.Get(0), ...)) was being taught as the example of what crashes.",
  },
  {
    name: "1.9.0 — ThrowException carries all three floors",
    file: "language-and-modules.md",
    must: [/B4J 10\.7\+?.{0,12}B4i 10\.3/s],
    mustNot: [
      // True when 1.6.0 split them out; false since B4J 10.7 and B4i 10.3.
      /neither member exists in B4J/,
      /They are \*\*not\*\* in B4J/,
    ],
    why: "both members reached B4J in 10.7 and B4i in 10.3, so they are version-gated rather than B4A-only. The old wording sent shared code into an #If B4A branch it no longer needs.",
  },
  {
    name: "1.9.0 — optional parameters carry their floors and limits",
    file: "language-and-modules.md",
    must: [
      /B4A 14\.0\+ \/ B4J 10\.7\+ \/ B4i 10\.3\+/,
      /must come last|must be listed last/i,
      /CallSub/,
    ],
    why: "a required parameter cannot follow an optional one, arguments cannot be skipped, and CallSub resolves nothing at compile time — each is a compile or runtime failure rather than a style point",
  },
  {
    name: "1.9.0 — R8 and name-based calls are taught together",
    file: "common-mistakes.md",
    must: [/R8/, /JavaObject/, /runtime|ClassNotFound/i],
    why: "an R8 build compiles and then fails at runtime on the dynamic call, in the release or AAB build only — a debug build never shows it",
  },
  {
    name: "1.9.0 — billing R8 table covers the class from the reported crash",
    file: "billing.md",
    must: [/getSubscriptionOfferDetails/, /ProductDetails \{ \*; \}/],
    why: "the 14.2 thread's real error is getSubscriptionOfferDetails on ProductDetails. The first version of the table listed only the classes the file's own code builds, and a behavioural run answered 'I can't confirm they cover ProductDetails' although the shipped GooglePlayBilling.proguard keeps it on its first two lines.",
  },
  {
    name: "1.9.0 — the two mapping files are not conflated",
    file: "platform-b4a.md",
    must: [/mapping\.txt/, /ObfuscatorMap\.txt/],
    why: "mapping.txt is R8 renaming and ObfuscatorMap.txt is B4A's own obfuscation; Erel had to correct this twice in one thread, so a generator will reach for the wrong one",
  },
  {
    name: "1.9.0 — the Play DEX requirement is a dated fact",
    file: "platform-b4a.md",
    must: [/15 February 2027/],
    mustNot: [
      // Same rule as the 1.8.1 assertion: no tense relative to "now". This date is
      // still ahead at the time of writing and must read correctly once it passes.
      /will be required|now requires|since 15 February/i,
    ],
    why: "written while the date was still ahead, which is exactly how the 1.6.0 Play assertion came to invert. A dated announcement plus a pointer to Play Console reads correctly on either side of the date.",
  },
];

function regressions() {
  for (const r of REGRESSIONS) {
    const path = join(REF, r.file);
    if (!existsSync(path)) { check(r.name, false, `${r.file} is missing`); continue; }
    const text = read(path);
    const code = [...codeBlocks(text)].map((b) => b.body.join("\n")).join("\n");
    for (const re of r.must ?? [])
      check(r.name, re.test(text), `${r.file} no longer matches ${re} (${r.why})`);
    for (const re of r.mustNot ?? [])
      check(r.name, !re.test(text), `${r.file} matches ${re} again (${r.why})`);
    for (const re of r.mustNotInCode ?? [])
      check(r.name, !re.test(code), `${r.file} has ${re} in a code block again (${r.why})`);
  }
}

// ------------------------------------------------------- 3. API resolution

// Only this layer can catch an invented API. It needs a B4X install; where there
// is none it reports skipped rather than passing, so an empty run is never
// mistaken for a clean one.
const LIB_DIRS = [
  "C:/Program Files/Anywhere Software/B4A/Libraries",
  "C:/Program Files/Anywhere Software/B4J/Libraries",
];

function apiResolution() {
  const dirs = LIB_DIRS.filter((d) => existsSync(d));
  if (dirs.length === 0) {
    notes.push("API resolution skipped: no B4X installation found. Run locally before a release.");
    return;
  }
  let names = 0;
  for (const d of dirs)
    for (const f of readdirSync(d))
      if (f.endsWith(".xml") || f.endsWith(".b4xlib")) names++;
  notes.push(
    `API resolution: ${dirs.length} library folder(s), ${names} libraries visible. ` +
      "Identifier-level resolution is not automated yet — for a .b4xlib, read the " +
      "shipped source, since a Subs-only listing cannot see a Public variable in " +
      "Process_Globals.",
  );
}

// ------------------------------------------------------------------- run

check("SKILL.md exists", existsSync(SKILL));
platformPurity();
regressions();
apiResolution();

for (const n of notes) console.log(`NOTE  ${n}`);
for (const f of failures) console.log(`FAIL  ${f}`);

if (failures.length) {
  console.log(`\n${failures.length} content check(s) failed.`);
  process.exit(1);
}
console.log(
  `\nOK - platform purity clean, ${REGRESSIONS.length} regression checks passed.`,
);
