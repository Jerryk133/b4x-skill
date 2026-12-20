# Language & Modules

All examples here are shared-code (`' B4X`) unless labelled otherwise.

## Modules and where variables live

B4X has several module kinds, and they use **different global blocks**. Getting this
wrong is the single most common structural error.

| Module kind      | Global block      | Notes |
|------------------|-------------------|-------|
| Code module (`Main`, custom code modules) | `Sub Process_Globals` | One instance per process. `Public` here = accessible via `ModuleName.Var`. |
| Class module (incl. **B4XMainPage** and other B4XPages) | `Sub Class_Globals` | One block per instance. **`Process_Globals` is not valid here.** |
| Activity (legacy B4A only) | `Sub Globals` (+ `Process_Globals`) | Avoid in new projects — use B4XPages. |
| Service (legacy) | `Sub Process_Globals` | Starter service is legacy; not needed by B4XPages. |

**Rule:** process-wide singletons (a shared `SQL` object, app settings) go in
**`Main.Process_Globals`** and are referenced as `Main.SQL1`. State that belongs to one
page goes in that page's **`Class_Globals`**.

```b4x
' B4X — Main is a CODE module
Sub Process_Globals
    Public SQL1 As SQL          ' shared singleton, referenced as Main.SQL1
End Sub
```

```b4x
' B4X — B4XMainPage is a CLASS module
Sub Class_Globals
    Private Root As B4XView
    Private xui As XUI
    Private mUserName As String  ' state that belongs to this page only
End Sub
```

> Views must never be process-global (memory-leak risk). Keep them page/class scoped.

## Variable declaration & scope

`Dim` is used **inside subs**; `Private`/`Public` are used **in the globals blocks**.
Objects are **not** auto-initialized — a bare `Dim m As Map` must be `.Initialize`d (or
created via a factory like `CreateMap`) before use.

```b4x
' B4X
Dim name As String = "John"       ' inside a Sub
Dim a, b, c As Int                ' several of one type
Dim days() As String = Array As String("Mon", "Tue", "Wed")

Private Const MAX_SIZE As Int = 100   ' in a globals block

Dim m As Map                      ' NOT usable yet
m.Initialize                      ' now it is
```

### Naming and collisions

Identifiers are **case-insensitive**, so `Count`, `count` and `COUNT` are one name. Names
that would coexist happily in Java or C# collide here, and the compiler rejects the
result. Generated code hits this often, because a name is picked in one place without
checking what else already uses it.

Names that must not clash:

| These share a namespace | Consequence |
|-------------------------|-------------|
| A Sub and a variable in the same module | one name, two things — rejected |
| A Sub parameter and a global variable | rejected: *"Parameter name cannot hide global variable name"* |
| A variable or Sub and a **module** name | modules are qualifiers (`Main.Something`), so the reference is ambiguous |
| A Designer view and anything else in the module | `LoadLayout` binds views to same-named declared variables, so the view name is already taken |
| Anything and a keyword or library type (`Label`, `List`, `Timer`, `File`…) | shadows the type; `Dim List As List` is not valid |

Erel's own library sources use a lowercase `m` prefix for module-level state — `mPM`,
`mMainForm` in B4XPages — which keeps globals clear of parameters, locals and view names.
It is a convention worth following for the same reason.

Practical rules when writing or reviewing code:

- Never reuse a module name for a variable, Sub or view.
- Give Sub parameters names that cannot be globals: `NewTitle`, not `Title`.
- Keep view names in the Designer distinct from any Sub — `btnSave` and `Sub btnSave_Click`
  are fine, because the event handler name is derived, not equal.
- If a compile error names an identifier that looks correct, search the project for the
  name before changing anything else. The other definition is usually the problem.

### Types (structures)

Declared **in a globals block**, never inline in a sub.

```b4x
' B4X — put this in Process_Globals / Class_Globals
Type Person(FirstName As String, LastName As String, Age As Int)
```

```b4x
' B4X — using it in a sub
Dim user As Person
user.Initialize      ' user types must be initialized too
user.FirstName = "John"
```

### Primitive types

| Type    | Size   | Range |
|---------|--------|-------|
| Boolean | –      | True / False |
| Byte    | 8-bit  | -128 … 127 |
| Short   | 16-bit | -32768 … 32767 |
| Int     | 32-bit | ±2.14e9 |
| Long    | 64-bit | ±9.22e18 |
| Float   | 32-bit | ~1.4e-45 … 3.4e38 |
| Double  | 64-bit | ~4.9e-324 … 1.79e308 |
| String  | –      | variable |
| Char    | –      | single character |

## Operators

| Category | Operators |
|----------|-----------|
| Math | `+ - * /  Mod  Power(x,y)` |
| Relational | `=`  `<>`  `>`  `<`  `>=`  `<=`  (equality is `=`, inequality is `<>`) |
| Boolean | `And`  `Or`  `Not(x)` — **`Not` is a function**, needs parentheses |
| String join | `&` — **not `+`** |

There is no `++`, `+=`, `==`, `!=`, or `? :` in B4X. Write `i = i + 1`, `<>`, `=`, and
use `IIf` for inline conditionals.

## Control flow

```b4x
' B4X
If cond Then
    ...
Else If cond2 Then
    ...
Else
    ...
End If                     ' NOT "EndIf"; "Else If" is two words

If cond Then a = 1 Else a = 0      ' single-line form
```

`IIf` is an inline conditional expression — B4X's ternary. It is a **language keyword, not
a function call**, and it evaluates only the branch that is taken. Erel's own example of
what works is a guarded access:

```b4x
' B4X
Label1.Text = IIf(score >= 60, "Pass", "Fail")

' safe: list.Get(0) is not evaluated when the list is empty
Dim first As Object = IIf(list.Size > 0, list.Get(0), "none")
```

This is the difference from the sub you would write yourself — a hand-rolled
`IIf(Condition, TrueValue, FalseValue)` receives both arguments already evaluated, so the
same guarded call crashes inside it. Use the keyword, and do not "fix" a working `IIf` by
expanding it on the belief that both branches run.

`IIf` arrived in **B4J 9.10** and **B4i 7.50** (both July 2021); it is present in B4A 14.2's
Core, but its B4A introduction was not found in that tool's change log, so check before
assuming it on an old B4A.

```b4x
' B4X
Select value
    Case 1, 2, 3
        ...
    Case Else
        ...
End Select

For i = 0 To 10
    ...
Next

For i = 10 To 0 Step -1
    ...
Next

For Each item As String In list
    ...
Next

Do While cond
    ...
Loop

Do Until cond
    ...
Loop
```

## Errors

`Catch` takes no parameter — the exception is read from `LastException`.

```b4x
' B4X — Try/Catch/LastException.Message works on every platform
Try
    Dim n As Int = "not a number"
Catch
    Log(LastException.Message)
End Try
```

```b4x
' B4X (B4A 13.7+ / B4J 10.7+ / B4i 10.3+)
Log(LastException.StackTrace)
ThrowException("Config file is missing")
```

`ThrowException(Message As String)` and `Exception.StackTrace As String` reached **B4A's**
Core in 13.7 and the other two in **B4J 10.7** and **B4i 10.3**, so shared code needs the
highest of the three. Below any of those floors the members do not compile and the code
has to branch:

```b4x
' B4X — only needed to support an IDE below the floor
#If B4A
    Log(LastException.StackTrace)
#End If
```

On an IDE below its platform's floor, log `LastException.Message` alone and raise errors
by triggering a runtime error instead.

## Subs

```b4x
' B4X
Sub CalcTotal(price As Double, tax As Double) As Double
    Return price * (1 + tax)
End Sub

Dim result As Double = CalcTotal(100, 0.08)
```

Note: it is `Sub ... End Sub` with an optional `As <ReturnType>` — there is no
`Function`/`End Function` keyword.

### Optional parameters (B4A 14.0+ / B4J 10.7+ / B4i 10.3+)

A parameter declared with `= value` may be omitted by the caller; the compiler inserts the
default. **All optional parameters must come last** — a required parameter cannot follow an
optional one.

```b4x
' B4X — B4A 14.0+ / B4J 10.7+ / B4i 10.3+
Public Sub RunQuery (Statement As String, Args As List = Null, DefaultValue As Object = Null) As Object
    ' …
End Sub

RunQuery("SELECT COUNT(*) FROM users")
RunQuery("SELECT name FROM users WHERE id = ?", Array As String(id))
```

Three rules that decide whether generated code compiles:

- **Arguments cannot be skipped.** There is no `Foo(a, , c)` form — to reach a later
  optional parameter, pass every one before it.
- **`CallSub` and `CallSubDelayed` still need every parameter.** Defaults are resolved at
  compile time, and a dynamic call has no call site to resolve.
- A default may be a string, a number, `Null` or a simple expression. In a Java or
  Objective-C library the default is declared as a **string** that is parsed when the
  library loads, and expressions are not supported there.

The bundled libraries already use this. In the installed **B4A 14.2** and **B4J 10.7** Core
libraries, `BytesToString`, `Sort`, `NumberFormat`, `NumberFormat2`, `OpenOutput` and the
`JavaObject` methods carry defaults, so calls that once needed filler arguments no longer
do:

```b4x
' B4A / B4J — same defaults in both; B4i's iCore was not checked
Dim s As String = BytesToString(data)    ' same as (data, 0, -1, "UTF-8")
list1.Sort                               ' same as list1.Sort(True)
```

```b4x
' B4A / B4J — B4i has NativeObject instead of JavaObject
jo.RunMethod("clear")                    ' same as jo.RunMethod("clear", Null)
```

Both forms compile. Prefer the short one in new code, but **do not shorten a call on the
assumption that a parameter has a default** — check the library, because most methods
still have none. The defaults above were read from the installed library definitions, so
treat B4i as unverified until `iCore.xml` has been checked.

When writing a `.b4xlib`, a default is the better answer to an API that would otherwise
grow `DoThing2` / `DoThing3` variants. See
[custom-views-and-libraries.md](custom-views-and-libraries.md).

## Initialized / NotInitialized (current object check)

**Requires B4A 13.3+.** On an older IDE this doesn't compile — use the fallback below.

```b4x
' B4X — current (13.3+) form; also covers the Null case
If Initialized(map1) Then ...
If NotInitialized(map1) Then map1.Initialize

' Pre-13.3 fallback. Note the Null guard: calling .IsInitialized on a Null
' reference throws, so the bare `If map1.IsInitialized` seen in old snippets
' is not a safe equivalent.
If map1 <> Null And map1.IsInitialized Then ...
```

## Strings

```b4x
' B4X
Dim s As String = "Hello World"
s.Length
s.SubString2(0, 5)           ' "Hello"
s.IndexOf("l")               ' 2
s.Contains("World")          ' True
s.Replace("World", "Universe")
s.ToLowerCase
s.Trim
s.EqualsIgnoreCase("hello world")
```

### Smart strings (multi-line + interpolation)

Delimited by `$"..."$`. Interpolation is `{expr}`. **Number formatting uses
`$minIntegers.maxFractions{expr}$`** and date/time use `$date{...}$` / `$time{...}$`.

```b4x
' B4X
Dim name As String = "John"
Dim age As Int = 30
Log($"Hello {name}, you are {age} years old"$)

Log($"Value: $0.2{123.456}"$)   ' Value: 123.46  (min 0 int digits, max 2 fractions)
Log($"ID: $3.0{5}"$)            ' ID: 005         (min 3 int digits, 0 fractions)

Log($"Today: $date{DateTime.Now}"$)
Log($"Time: $time{DateTime.Now}"$)

Dim query As String = $"SELECT * FROM users
WHERE age > 18
ORDER BY name"$                 ' multi-line, no quote escaping
```

> The old `${0.2}(123.456)` form seen in some snippets is **wrong** and won't compile.

### StringBuilder / CSBuilder

```b4x
' B4X — many concatenations
Dim sb As StringBuilder
sb.Initialize
sb.Append("First").Append(CRLF).Append("Second")
Dim out As String = sb.ToString
```

```b4x
' B4A / B4i only — CSBuilder does not exist in B4J.
' Use the XUI font factories, not Typeface (B4A-only).
Dim cs As CSBuilder
cs.Initialize
cs.Color(xui.Color_Red).Append("Red ")
cs.Bold.Append("Bold ")
cs.Font(xui.CreateFontAwesome(20)).Append(Chr(0xF015))   ' cross-platform icon font
cs.PopAll
Label1.Text = cs
```

> `Typeface.FONTAWESOME` is **B4A only**. In shared code use
> `xui.CreateFontAwesome(size)` / `xui.CreateMaterialIcons(size)`.

> **Rich text is not cross-platform.** Swapping `Typeface` for the XUI font factories
> makes the *font* portable, not `CSBuilder` itself — the type does not exist in B4J. For
> formatted text in shared code, use `BCTextEngine` / `BBLabel`, or branch with
> `#If B4J`.

## Collections

```b4x
' B4X — List
Dim list As List
list.Initialize
list.Add(item)
list.AddAll(Array As String("a", "b"))
Dim n As Int = list.Size
For Each item As Object In list
    ...
Next
list.Sort(True)   ' ascending
```

```b4x
' B4X — Map. CreateMap builds AND initializes in one step.
Dim settings As Map = CreateMap("language": "English", "theme": "Dark")

' Or explicitly:
Dim m As Map
m.Initialize
m.Put("key", value)
If m.ContainsKey("key") Then ...
For Each k As String In m.Keys
    Dim v As Object = m.Get(k)
Next
```

> Maps do **not** preserve insertion order in general. Use `B4XOrderedMap` when order
> matters.

`CreateMap(...)` is a core built-in and the idiomatic way to make an initialized map.

The list/collection helpers `CreateList`, `EmptyList`, `EmptyMap`, `MergeLists`,
`MergeMaps`, `CopyOnWriteList`, `CopyOnWriteMap` ship in B4XCollections, which became an
internal library in **B4A 13.3+**. On older IDEs they need the library added manually or
aren't available at all. The universally safe list idiom, valid on every version, is:

```b4x
' B4X
Dim l As List
l.Initialize
l.AddAll(Array As String("a", "b"))
```
