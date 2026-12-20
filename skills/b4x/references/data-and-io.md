# Data & I/O — SQLite, Files, JSON

## SQLite

### Where the SQL object lives

A shared database belongs in `Main.Process_Globals` (referenced as `Main.SQL1`), or in
one page's `Class_Globals` if no other module needs it. It is **not** put in a Starter
service in new B4XPages projects.

> **This assumes one thread touches the database.** It holds for B4A, B4i and B4J UI
> apps. It does **not** hold for a B4J server with multithreaded handlers — a single
> `SQL` object shared across concurrent requests is a genuine bug. Use a
> `ConnectionPool`, take a connection per request and close it; see `platform-b4j.md`.

### Initializing — and copying a prepared DB (order matters!)

**Critical bug to avoid:** if you call `Initialize(..., True)` (CreateIfNecessary = True)
*before* checking `File.Exists`, an empty DB file is created, `File.Exists` then returns
True, and your prepared database in `DirAssets` **never gets copied**. Always copy first,
then initialize with `CreateIfNecessary = False`.

```b4x
' B4X — correct order: copy the prepared DB first, THEN initialize
Private Const DB_NAME As String = "mydb.db"

#If B4J
    xui.SetDataFolder("MyApp")      ' required on B4J before DefaultFolder is valid
#End If

If File.Exists(xui.DefaultFolder, DB_NAME) = False Then
    File.Copy(File.DirAssets, DB_NAME, xui.DefaultFolder, DB_NAME)
End If

#If B4J
    SQL1.InitializeSQLite(xui.DefaultFolder, DB_NAME, False)
#Else
    SQL1.Initialize(xui.DefaultFolder, DB_NAME, False)
#End If
```

If you want SQLite to create a fresh empty DB when none exists (no prepared asset), then
`CreateIfNecessary = True` is correct and you skip the copy block entirely.

### Schema migrations

**Shipping a new prepared database does not update anyone.** Both the copy block above and
`DBUtils.CopyDBFromAssets` copy only when the target file is absent — `CopyDBFromAssets`
tests `File.Exists(TargetDir, FileName) = False` before copying. Every existing install
keeps the schema it already has, so a schema change reaches it through a migration or not
at all.

Track the schema with SQLite's own `PRAGMA user_version`: an integer in the database
header that SQLite never touches, there for exactly this. A database that has never set it
reads `0`.

```b4x
' B4X — read and set; PRAGMA takes no parameters, so the value is concatenated.
' This is the documented exception to parameterising; it is an integer you control,
' never user input.
Dim v As Int = SQL1.ExecQuerySingleResult("PRAGMA user_version")
SQL1.ExecNonQuery("PRAGMA user_version = 2")
```

`user_version` is transactional: set inside a transaction it is rolled back with
everything else, so a migration and its version bump either both land or neither does.

Run migrations in order, each one a step, each in its own transaction:

```b4x
' B4A only — see the transaction note under Rules for the B4J closing call
Private Sub MigrateSchema
    Dim v As Int = SQL1.ExecQuerySingleResult("PRAGMA user_version")

    If v < 1 Then
        If RunStep(1, Array As String( _
            "ALTER TABLE users ADD COLUMN Email TEXT")) = False Then Return
    End If

    If v < 2 Then
        If RunStep(2, Array As String( _
            "CREATE INDEX idx_users_email ON users (Email)")) = False Then Return
    End If
End Sub

' B4A only — one step, one transaction. False means the step did not apply.
Private Sub RunStep (Version As Int, Statements() As String) As Boolean
    Dim ok As Boolean = False
    SQL1.BeginTransaction
    Try
        For Each s As String In Statements
            SQL1.ExecNonQuery(s)
        Next
        SQL1.ExecNonQuery("PRAGMA user_version = " & Version)
        SQL1.TransactionSuccessful
        ok = True
    Catch
        Log("migration to v" & Version & " failed: " & LastException.Message)
    End Try
    SQL1.EndTransaction
    Return ok
End Sub
```

**Stop at the first failing step.** Returning `False` and bailing out matters: if a step
fails, its transaction rolls back and `user_version` stays where it was, so continuing to
the next step would run it against a schema that never got the previous change. The
database is left on the last version that fully applied, which is a state the next launch
can retry from.

Steps are cumulative and never renumbered: a device on v0 runs 1 then 2, a device on v1
runs only 2. Fold a step into an earlier one and installs that already passed it skip the
change for good.

**The prepared asset must carry its own `user_version`.** Set it in the `.db` you ship to
match the schema it actually contains. Ship it at 0 and a fresh install replays every
migration against an already-current schema, failing on the first `ALTER TABLE` with a
duplicate column.

#### ADD COLUMN, or rebuild

SQLite's `ALTER TABLE` supports only `RENAME TO`, `RENAME COLUMN`, `ADD COLUMN` and
`DROP COLUMN`. `ADD COLUMN` additionally cannot add a `PRIMARY KEY` or `UNIQUE` column,
and a `NOT NULL` column needs a default other than `NULL`.

**On B4A, which of those exist depends on the device, not on your IDE.** B4A uses
Android's bundled SQLite, and Android documents the version per API level: API 21 → 3.8,
24 → 3.9, 26 → 3.18, 28 → 3.22, 30 → 3.28, 31–33 → 3.32, 34 → 3.39, 35 → 3.44, 36+ → 3.50.
Against the versions that introduced each statement:

| Statement | Needs SQLite | So on Android |
|-----------|--------------|---------------|
| `ADD COLUMN` | 3.2 (2005) | everywhere |
| `RENAME TO` | 3.1 era (2005) | everywhere |
| `RENAME COLUMN` | 3.25 (2018) | **API 30+** |
| `DROP COLUMN` | 3.35 (2021) | **API 34+** |

A project at `minSdkVersion 21` therefore cannot use `RENAME COLUMN` or `DROP COLUMN` at
all — they fail at runtime on older devices, not at build time. **`ADD COLUMN` plus the
table rebuild below are the portable path**; treat the other two as available only when
your `minSdkVersion` says so.

This constraint is B4A's alone: B4J ships its own SQLite with the JDBC driver, and B4i
uses iOS's. The same migration code can therefore do more on desktop than on a phone.

Anything else — changing a column's type, adding or removing a `UNIQUE` constraint or
primary key, reordering columns — needs the table rebuilt. SQLite documents the order, and
one step of it is easy to get wrong:

1. `PRAGMA foreign_keys = OFF` — **before** the transaction. This pragma is a no-op inside
   one; foreign-key enforcement can only be switched with no transaction pending.
2. Begin the transaction.
3. `CREATE TABLE new_X (…)` with the new shape, under a temporary name.
4. `INSERT INTO new_X SELECT … FROM X`.
5. `DROP TABLE X`.
6. `ALTER TABLE new_X RENAME TO X`.
7. Recreate indexes, triggers and views.
8. `PRAGMA foreign_key_check` if foreign keys were on.
9. Commit, bumping `user_version` in the same transaction.
10. `PRAGMA foreign_keys = ON` again, after the commit.

Build the new table under a temporary name and rename it at the end. Renaming the old
table first is the documented wrong order.

### CRUD

Static DDL has no data values → plain `ExecNonQuery` is fine. Anything with **data
values** must be parameterized with `ExecNonQuery2` / `ExecQuery2` and
**`Array As Object(...)`** (so numbers stay numbers, `Null` stays `Null`).

```b4x
' B4X — DDL: no user data, plain ExecNonQuery is correct
SQL1.ExecNonQuery("CREATE TABLE IF NOT EXISTS users " & _
    "(ID INTEGER PRIMARY KEY, Name TEXT, Age INTEGER)")

' B4X — INSERT: list columns explicitly, parameterize values, use Array As Object
SQL1.ExecNonQuery2("INSERT INTO users (Name, Age) VALUES (?, ?)", _
    Array As Object("John", 30))

' B4X — UPDATE
SQL1.ExecNonQuery2("UPDATE users SET Age = ? WHERE Name = ?", _
    Array As Object(31, "John"))

' B4X — SELECT
Dim rs As ResultSet = SQL1.ExecQuery2("SELECT ID, Name, Age FROM users WHERE Age > ?", _
    Array As Object(25))
Do While rs.NextRow
    Dim id As Long = rs.GetLong("ID")
    Dim name As String = rs.GetString("Name")
    Dim age As Int = rs.GetInt("Age")
Loop
rs.Close       ' always close the ResultSet

' B4X — DELETE
SQL1.ExecNonQuery2("DELETE FROM users WHERE ID = ?", Array As Object(id))
```

Why explicit columns: `INSERT INTO users VALUES (...)` breaks the moment the schema
changes (added column, reordered). Naming columns is robust and self-documenting.

### Rules

- Use **`ResultSet`** (cross-platform), not `Cursor` (B4A-only).
- Wrap bulk writes in a transaction — ~10× faster:

**The closing call is not the same on B4A and B4J.** `BeginTransaction` and
`TransactionSuccessful` are shared, but B4A's `SQL` has `EndTransaction` and no
`Rollback`, while B4J's `jSQL` has `Rollback` and no `EndTransaction`. A single `' B4X`
transaction block therefore does not compile on both. (B4i's `iSQL` was not checked —
verify it before writing a block that claims to cover all three.)

```b4x
' B4A only
SQL1.BeginTransaction
Try
    For i = 1 To 1000
        SQL1.ExecNonQuery2("INSERT INTO users (Name, Age) VALUES (?, ?)", _
            Array As Object("User" & i, Rnd(18, 65)))
    Next
    SQL1.TransactionSuccessful      'without this, nothing is committed
Catch
    Log(LastException.Message)
End Try
SQL1.EndTransaction                 'always, success or not
```

```b4x
' B4J only — TransactionSuccessful commits and ends; roll back explicitly
SQL1.BeginTransaction
Try
    '…writes…
    SQL1.TransactionSuccessful
Catch
    Log(LastException.Message)
    SQL1.Rollback
End Try
```

In shared code, branch with `#If B4A` / `#If B4J` around the closing call, or put the
whole transaction behind a per-platform helper.

### Async queries (resumable)

```b4x
' B4X — batch write
For i = 1 To 1000
    SQL1.AddNonQueryToBatch("INSERT INTO users (Name, Age) VALUES (?, ?)", _
        Array As Object("User" & i, Rnd(18, 65)))
Next
Dim sf As Object = SQL1.ExecNonQueryBatch("SQL")
Wait For (sf) SQL_NonQueryComplete (Success As Boolean)

' B4X — async read
Dim sf2 As Object = SQL1.ExecQueryAsync("SQL", "SELECT * FROM users", Null)
Wait For (sf2) SQL_QueryComplete (Success As Boolean, rs As ResultSet)
If Success Then
    Do While rs.NextRow
        ' process
    Loop
    rs.Close
End If
```

## Files I/O

```b4x
' B4X — location
xui.SetDataFolder("MyApp")            ' B4J requirement
Dim dir As String = xui.DefaultFolder ' private app data (see caveat in b4xpages-and-xui.md)

If File.Exists(dir, "f.txt") Then ...
Dim text As String = File.ReadString(dir, "f.txt")
Dim list As List = File.ReadList(dir, "f.txt")
Dim map As Map = File.ReadMap(dir, "f.txt")
File.WriteString(dir, "f.txt", text)
File.Copy(srcDir, srcFile, dstDir, dstFile)
File.Delete(dir, "f.txt")
```

For simple key/value app settings, prefer the **KeyValueStore** library over hand-writing
a settings map to disk — it handles serialization and typing for you. Use
`TextReader`/`TextWriter` only when you need a specific non-UTF-8 encoding; for plain
UTF-8 use `File.ReadString`/`File.ReadList`, and for network streams use `AsyncStreams`.

## JSON

Everyday B4X: `JSONParser` to read, `JSONGenerator` to write, `CreateMap` to build the
object literally.

```b4x
' B4X — parse
Dim parser As JSONParser
parser.Initialize(jsonText)
Dim root As Map = parser.NextObject
Dim items As List = root.Get("items")
For Each item As Map In items
    Log(item.Get("name"))
Next
```

```b4x
' B4X — generate (initialize the generator WITH the map, then ToString)
Dim gen As JSONGenerator
gen.Initialize(CreateMap( _
    "name": "John", _
    "roles": Array As String("admin", "user")))
Dim jsonString As String = gen.ToString
```

> You cannot cast a `Map` straight to `JSONGenerator` (e.g. `map.As(JSONGenerator)` is
> invalid). Always `gen.Initialize(map)` then `gen.ToString`.

For serializing arbitrary B4X objects between B4X apps (not for external APIs), use
`B4XSerializator` instead of JSON.
