# CLAUDE.md

## What this repo is

A Claude Code plugin containing one Agent Skill about **B4X** (B4A/B4J/B4i). It is
documentation, not B4X source: nothing here compiles or runs on a device. The
deliverable is what the skill tells another model about B4X.

Published as `b4x@b4x-marketplace`; `.claude-plugin/marketplace.json` and the plugin
live in the same repo, `source: "./"`.

## The rule that matters most

**Never write a B4X API from memory, and never conclude one does not exist from a
search that returned nothing.**

This has produced a real shipped bug in both directions. `B4XPages.HandleInsets` was
written in from a summary of a forum thread without checking; later it was deleted as
"fabricated" because two library searches came back empty. It exists — as
`Public HandleInsets as Boolean = True` in `B4XPages.bas`.

The blind spot: `mcp__b4x-mcp__get_library_docs` lists a `.b4xlib` module's **Subs**,
and `search_library` covers types, methods, properties and events. A `Public` variable
in `Process_Globals` is none of those.

So:

- Compiled libraries (`.xml`) — the MCP tools are reliable.
- `.b4xlib` — extract and read the source before asserting anything:

```bash
cp "C:/Program Files/Anywhere Software/B4A/Libraries/B4XPages.b4xlib" /tmp/x.zip
cd /tmp && unzip -o -q x.zip && grep -rni "membername" .
```

Forum threads are a lead, not a source. Two of the worst defects here came from
trusting a summary of one.

## What belongs in the skill, and what does not

Sort content by **shelf life**, not by topic. This is why `compatibility.md` was
deleted in 1.1.0.

| Kind of fact | Example | Include? |
|---|---|---|
| Behaviour of a platform generation | at targetSdk 36 the E2E opt-out is inert | yes |
| A feature's **floor** version | `Initialized()` needs B4A 13.3 / B4J 10.2 / B4i 8.90 | yes — permanent |
| A dated policy | Play requires API 36 from 31 Aug 2026 | yes, dated — harmless once past |
| The **current** release | "B4A is at 13.70" | **no** — wrong within months |
| Release-note detail | log filters, autocomplete tweaks | no — never changes generated code |
| Beta status | "13.7 is in beta, wait a few days" | **no** — a state, not a property |

For shared code the floor is the **highest of the three platforms**, not B4A's.

## Platform labelling

Every code block carries `' B4X`, `' B4A only`, `' B4J only`, `' B4i only`, or sits
inside `#If`. `common-mistakes.md` calls mixing platform APIs the most damaging class
of error, and the skill has committed it more than once — `CSBuilder` and
`ThrowException` were both labelled `' B4X` while absent from B4J. (`ThrowException`
has since reached B4J 10.7 and B4i 10.3; the lesson is that a platform claim ages, so
re-verify one against the installed library before leaning on it, in either direction.)

`evals/content-checks.mjs` enforces this. Code inside `#If B4A … #End If` is exempt;
that guard is how shared code is supposed to reach a platform API.

## Checks

```bash
node scripts/validate.mjs        # structure: routing, links, frontmatter, packaging
node evals/content-checks.mjs    # content: platform purity, regression assertions
```

Both run in CI. Neither can tell you a claim is wrong — `evals/cases.md` holds
behavioural cases graded by hand, run before a release that changes guidance.

**When you fix a defect, add a regression assertion to `content-checks.mjs`.** Each
one names the version that fixed it and why it matters, so a future reader can see
it is a guard rather than an opaque string match. A fix without one can silently
come back.

If you add a second skill under `skills/`, the validator will fail on purpose: its
checks are hardcoded to one skill and it refuses to report health it never measured.
Generalise it rather than suppressing it.

## Release

1. Edit content, run both checks.
2. Bump `version` in `.claude-plugin/plugin.json`.
3. Add a `## [x.y.z]` entry to `CHANGELOG.md` — the validator fails if the version
   has no entry.
4. Branch, commit, `--ff-only` merge to `main`, push, then annotated tag `vX.Y.Z`.

Semver for a knowledge skill: **MAJOR** guidance reverses or scope changes,
**MINOR** new coverage, **PATCH** corrections. Rearranging `references/` is not
breaking — the interface is what the skill says about B4X, not its file layout.

**Do not edit released changelog entries.** 1.3.0 claimed an API was fabricated;
1.3.1 reversed it in a new entry rather than rewriting history. The old entry is an
accurate record of what that version claimed.

## Conventions and traps

- `docs/` is gitignored — local research inputs, not skill content. Once swept into a
  commit by `git add -A`; check `git status` before staging.
- Reference files are routed from `SKILL.md`'s table. Adding one without a routing row
  fails validation, as does an orphan.
- **Shell**: the user's Run button executes PowerShell 5.1, where `&&` is a parser
  error — give one command per block, or the `; if ($?) { }` form. In the Bash tool,
  never use PowerShell here-strings (`@'…'@`); for multi-line commit messages write
  the message to a file and use `git commit -F`.
- `gh` is not installed. Check CI via
  `https://api.github.com/repos/Jerryk133/b4x-skill/actions/runs` — WebFetch caches
  15 minutes per URL, so vary the query string to force a refresh.
- Plugin packaging has **no** ignore mechanism; the whole plugin directory is copied
  to the cache. `.claudeignore` does nothing here.
