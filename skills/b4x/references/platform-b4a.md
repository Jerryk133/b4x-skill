# Platform: B4A (Android)

Everything here is **B4A only**. In shared modules, wrap it in `#If B4A … #End If`.

## Project shape (new projects)

- Use **B4XPages** (`B4XMainPage`), not Activities.
- Don't add the Starter service to new B4XPages projects. Put shared singletons in
  `Main.Process_Globals` and `Application_Error` in the Main module.

## Project attributes vs the Manifest Editor

These are **two different places** and mixing them is a common generated-code error.
`#…` attributes go in Main; manifest entries go in the Manifest Editor (Project →
Manifest Editor), which is a separate pane, not a code module.

```b4x
' B4A only — project attributes, in Main
#ApplicationLabel: My App
#VersionCode: 1
#VersionName: 1.0
#SupportedOrientations: unspecified   ' or portrait / landscape
#BridgeLogger: True
```

**`minSdkVersion` and `targetSdkVersion` are not project attributes.** They live in the
Manifest Editor:

```
' B4A only — Manifest Editor, NOT Main
AddManifestText(<uses-sdk android:minSdkVersion="21" android:targetSdkVersion="36"/>)
```

Google Play requires `targetSdkVersion 36` for new apps and updates **as of 31 August
2026**, and 35 for an existing app to stay installable for new users on newer devices.
Other device families differ: Wear OS and Automotive 35, Android TV and XR 34. These
thresholds move, and any extension window is itself time-limited, so confirm the figures
for your own submission date in Play Console rather than from this page. Targeting 36
turns on edge-to-edge — see the next section, because it changes how layouts behave.

Android 14+ requires an explicit foreground-service type if you run a foreground service,
and stricter background limits — another reason new UI projects lean on B4XPages instead
of long-lived services.

## Edge-to-edge (targetSdkVersion 36+)

At `targetSdkVersion 36` the app draws under the status and navigation bars and **there
is no opt-out**. Content anchored to the top or bottom of a Designer layout will sit
underneath the system bars unless insets are handled.

Handling insets arrived in **B4A 13.7** (IME library v2.01, B4XPages v1.15). What you do
depends on the project shape.

**B4XPages — nothing to do.** Each page is a panel that B4XPages sizes to the content
area for you; on B4A the library depends on IME for exactly this. The behaviour is
controlled by a public Boolean in the B4XPages code module:

```b4x
' B4A only — default is True; set it before the first page is shown
B4XPages.HandleInsets = False
```

`True` (the default) sizes the page root to `ime.GetContentRect`. `False` gives it
`0, 0, 100%x, 100%y`, so the page fills the screen and draws under the system bars —
correct only for genuinely full-screen apps such as games and video players. The branch
that reads it is inside `#If B4A`, so it has no effect on B4J or B4i.

**Legacy Activity projects — every activity needs a root panel.** Load the layout into
that panel rather than into the Activity:

```b4x
' B4A only — requires the IME library
Private ime As IME
Private root As B4XView

ime.Initialize("ime")
root = xui.CreatePanel("")
Dim Content As Rect = ime.GetContentRect
Activity.AddView(root, Content.Left, Content.Top, Content.Width, Content.Height)
root.LoadLayout("MainLayout")          ' into the panel, not the Activity
```

This works on E2E and non-E2E devices alike, so it isn't conditional code.

Useful IME members for this (all verified signatures):

| Member | What it does |
|--------|--------------|
| `GetContentRect As Rect` | content area excluding system bars, display cutouts and the ActionBar |
| `IsEdgeToEdge As Boolean` | whether the activity is actually in E2E mode — accounts for targetSdkVersion, device version and the opt-out flag |
| `GetActionBarHeight As Int` | action bar height, 0 if none |
| `AddHeightChangedEvent` | enables the `HeightChanged` and `InsetsChanged` events; `InsetsChanged` fires only in E2E mode |
| `UpdatePercentageReference(Width, Height)` | resets the reference for `%x` / `%y` — needed if your layout uses percentages inside a root panel smaller than the screen |

`#EdgeToEdgeOldDevices` turns E2E on for older devices too, which is recommended so you
get one layout behaviour instead of two. Note that `enableOnBackInvokedCallback` defaults
to `False`.

This is the strongest practical argument for rule 1 of this skill: a B4XPages project
needed no changes for targetSdk 36, while an Activity project needs the block above in
every activity.

## R8: shrinking, optimization and obfuscation (B4A 14.2+)

B4A dexes with **D8** by default and that is unchanged. **R8** is an opt-in alternative
that also shrinks, optimizes and obfuscates — including the names of referenced SDK
classes. On a non-trivial project most of the dex comes from referenced SDKs, so the
saving is large.

Two keywords, and they live in the two different places described above:

```b4x
' B4A only — project attribute, in Main
#R8Optimizer: True
```

```b4x
' B4A only — Main; AAB is a built-in conditional symbol, like DEBUG and RELEASE
#If AAB
    #R8Optimizer: True
#End If
```

```
' B4A only — Manifest Editor, NOT Main. May be called more than once.
AddProguardText(
    -keep class okhttp3.OkHttpClient { *; }
    -keep class okhttp3.Request { *; }
)
```

R8 is **slower than D8 and not incremental**, which is why scoping it to the app bundle is
the usual arrangement: debug and release APK builds stay fast, and the artefact that
actually ships is the optimized one.

**Where keep rules come from**, in the order worth checking before writing your own:

| Source | Applies to |
|---|---|
| `Objects\manifest_auto.proguard` | generated — manifest entries, detected `JavaObject` calls, heuristics |
| `Libraries\<name>.proguard` | a compiled jar library's own rules |
| `proguard.txt` inside a `.b4xlib` | that library's rules |
| rules embedded in an AAR | that dependency |
| `Objects\manifest_explicit.proguard` | generated from your `AddProguardText` |

Your own B4A modules are **not** at risk: per Erel, B4A relies on dynamic calling, so its
modules are excluded from renaming and removal by default. The B4A runtime and library
wrappers are kept too (`Core.proguard` keeps `anywheresoftware.**`). The exposure is SDK
and library code that *your* code reaches by name — see
[common-mistakes.md](common-mistakes.md), which covers the failure mode.

To read a stack trace from an R8 build, map the renamed symbol back with
`Objects\mapping.txt`, searching for `-> <obfuscated name>:`. That file is embedded in the
AAB and can also be uploaded to Play Console. It is **not** `ObfuscatorMap.txt`, which
belongs to B4A's own release obfuscation — two tools, two files.

### Why this matters for Play

As announced for **15 February 2027**, an app over **10 MB of dex code** (a game: 50 MB)
must reach at least **25% coverage** on each of optimization, shrinking and obfuscation.
Falling short affects visibility *and* publishing capability rather than blocking the
upload. Google states the thresholds will adapt, and Play Console reports your own
per-bundle coverage, so check the figures there for your submission rather than from this
page.

Below the size threshold R8 is optional, and it is optional in general for an app that is
not distributed through Play — D8 remains the default dexer in 14.2.

## Runtime permissions (mandatory on Android 6+/10+)

"Dangerous" permissions (location, camera, external storage, etc.) must be requested at
runtime, or the app crashes/denies silently on modern Android. In B4XPages the result
comes back through `B4XPage_PermissionResult`.

```b4x
' B4A only
#If B4A
Private rp As RuntimePermissions
rp.CheckAndRequest(rp.PERMISSION_ACCESS_FINE_LOCATION)
Wait For B4XPage_PermissionResult (Permission As String, Result As Boolean)
If Result Then
    ' granted — proceed
Else
    ' denied — degrade gracefully
End If
#End If
```

`RuntimePermissions` requires the **RuntimePermissions** library. Some permissions also
need a manifest declaration; add those in the Manifest Editor.

## JavaObject (native Android APIs)

```b4x
' B4A only
Dim jo As JavaObject
jo.InitializeStatic("android.os.Build")
Log(jo.GetField("MODEL"))

jo.InitializeNewInstance("java.lang.String", Array("Hello"))
Dim r As Object = jo.RunMethod("methodName", Array(arg1, arg2))
Dim v As Object = jo.GetField("fieldName")
jo.SetField("fieldName", newValue)

' wrap an existing view and attach a native listener
Dim vjo As JavaObject = SomeView
Dim e As Object = vjo.CreateEvent("android.view.View.OnTouchListener", "MyEvent", False)
vjo.RunMethod("setOnTouchListener", Array(e))
```

> `android.*`, `Typeface.*`, `Cursor`, `Activity.*` are all B4A-only. If you see them in
> "cross-platform" code, that code is mislabelled.

The classes above — `android.os.Build`, `java.lang.String`, `android.view.View` — belong
to the Android framework, which is not in your app's dex, so R8 never renames them and
they need nothing. The exposure is a `JavaObject` call into code that **is** in the dex:
a bundled jar or AAR such as androidx, the billing client or OkHttp. R8 can rename or
remove that, and the build will not complain. If the project enables `#R8Optimizer`, check
that each such target is covered by a shipped `.proguard` file and add a keep rule for
whatever is not:

```
' B4A only — Manifest Editor
AddProguardText(
    -keep class com.example.sdk.Thing { *; }
)
```

## B4A-only view casts

```b4x
' B4A only
myView.As(Label).Padding = Array As Int(5dip, 0, 5dip, 0)
Button1.Tag = 1
```

## Scheduling

Prefer `StartReceiverAt` / `StartReceiverAtExact` over the older
`StartServiceAt` / `StartServiceAtExact` for scheduled wake-ups.
