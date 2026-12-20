# Google Play Billing

Everything here is **B4A only** — the `GooglePlayBilling` library wraps the Android Play
Billing Library and has no B4J or B4i counterpart. In shared modules, keep it behind
`#If B4A`.

The wrapper exposes four types: `BillingClient`, `SkuDetails`, `Purchase` and
`BillingResult`. Generated code often reaches for the raw Java names
(`queryProductDetailsAsync`, `BillingFlowParams`, `ProductDetails`) — those are the
underlying API, not the B4A one. Use the wrapper; drop to `JavaObject` only where the
wrapper genuinely has no equivalent (see Subscriptions below).

## Where the client lives

Two constraints decide this:

- `PurchasesUpdated` is raised **in the module that initialized the client** — not
  wherever you happen to call from.
- `LaunchBillingFlow` must be called from an Activity or a class with an activity
  context.

The library's own examples put it in `Starter.Billing`, which predates B4XPages. A
B4XPages project does not need the Starter service: put the client in a **class**,
initialize that class from `B4XMainPage`, and have it re-dispatch results to the page.

```b4x
' B4A only — in the billing class
Sub Class_Globals
    Private mEventName As String        'ignore
    Private mCallBack As Object          'ignore
    Private billing As BillingClient
    Private BILLING_KEY As String
    'only used to reach the BillingResult.CODE_* constants, never initialized
    Private mCodes As BillingResult      'ignore

    Public PRODUCT_TYPE_INAPP As String = "inapp"
    Public PRODUCT_TYPE_SUBS As String = "subs"
End Sub

Public Sub Initialize (Callback As Object, EventName As String, AppPublicKey As String)
    mEventName = EventName
    mCallBack = Callback
    BILLING_KEY = AppPublicKey
    billing.Initialize("billing")        'PurchasesUpdated will fire in THIS module
End Sub
```

Declaring an uninitialized `BillingResult` purely to read its `CODE_*` constants is a
deliberate idiom, not an oversight — the constants are instance members.

## Connect before every operation

`ConnectIfNeeded` is cheap when already connected and must precede the other calls. The
connection can drop, so this belongs at the head of each operation rather than once at
startup.

```b4x
' B4A only
Wait For (billing.ConnectIfNeeded) billing_Connected (ResConnect As BillingResult)
If ResConnect.IsSuccess = False Then Return ResConnect
```

Every other call returns an object to `Wait For`; only `PurchasesUpdated` arrives as a
plain event.

| Call | Event it resolves to |
|------|----------------------|
| `ConnectIfNeeded` | `Connected (Result As BillingResult)` |
| `QuerySkuDetails(SkuType, SKUs)` | `SkuQueryCompleted (Result, SkuDetails As List)` |
| `QueryPurchases(SkuType)` | `PurchasesQueryCompleted (Result, Purchases As List)` |
| `Consume(PurchaseToken, "")` | `ConsumeCompleted (Result)` |
| `AcknowledgePurchase(PurchaseToken, "")` | `AcknowledgeCompleted (Result)` |
| `LaunchBillingFlow(Sku)` | returns `BillingResult`; **`PurchasesUpdated`** follows |

## Buying

```b4x
' B4A only
'QuerySkuDetails throws on an empty list — guard first
If lSKUs.IsInitialized = False Or lSKUs.Size = 0 Then Return

Wait For (billing.ConnectIfNeeded) billing_Connected (ResConnect As BillingResult)
If ResConnect.IsSuccess = False Then Return

Dim sf As Object = billing.QuerySkuDetails(PRODUCT_TYPE_INAPP, lSKUs)
Wait For (sf) Billing_SkuQueryCompleted (ResQuery As BillingResult, SkuDetails As List)
If ResQuery.IsSuccess = False Then Return
If SkuDetails.Size = 0 Then Return          'no SKU matched: success, empty list

'the PurchasesUpdated event will be raised when the flow completes
Dim ResFlow As BillingResult = billing.LaunchBillingFlow(SkuDetails.Get(0))
Log("flow opened: " & ResFlow.IsSuccess)
```

`LaunchBillingFlow` returning success only means the flow opened. The outcome arrives in
`PurchasesUpdated`.

Note what the library does **not** give you: there is no call to build a `BillingResult`
of your own, so an application-level condition like "no such SKU" cannot be reported as
one. Signal those with your own return type or a Boolean. Production code that wants a
uniform `BillingResult` everywhere has to construct one through `JavaObject`
(`com.android.billingclient.api.BillingResult.newBuilder`), which is a deliberate choice,
not part of the wrapper.

## Consume or acknowledge — decide per product type

Play revokes a purchase that is neither consumed nor acknowledged. The library puts it
plainly: *"All purchases must be acknowledged or consumed in 3 days."* Past that the
purchase is refunded automatically and the entitlement withdrawn. The clock starts when
the state becomes `PURCHASED`, not when the flow opens, so a `PENDING` purchase has not
started it.

Treat the window as a safety net for users, not as a mechanism of yours: acknowledge or
consume as soon as entitlement is granted rather than relying on expiry to tidy up.

| Product | Do this | Why |
|---------|---------|-----|
| **Consumable** (coins, one more credit) | `Consume` | Consuming also satisfies the acknowledgement requirement. Acknowledging *instead* leaves the item owned, and the next purchase fails with `CODE_ITEM_ALREADY_OWNED`. |
| **Non-consumable** (unlock pro) | `AcknowledgePurchase` | Must stay owned so it can be restored later. |
| **Subscription** | `AcknowledgePurchase` | Same; renewals raise `PurchasesUpdated` again. |

So "acknowledge everything" is wrong. It is right for non-consumables and subscriptions
and it breaks rebuying for consumables.

```b4x
' B4A only — non-consumable / subscription
Private Sub HandlePurchase (p As Purchase)
    If p.PurchaseState <> p.STATE_PURCHASED Then Return      'PENDING is not a sale yet
    If billing.VerifyPurchase(p, BILLING_KEY) = False Then Return
    If p.IsAcknowledged = False Then
        Wait For (billing.AcknowledgePurchase(p.PurchaseToken, "")) _
            Billing_AcknowledgeCompleted (ResAck As BillingResult)
        If ResAck.IsSuccess = False Then
            'still valid until the window expires — the caller can retry
            Log("acknowledge failed (" & ResAck.ResponseCode & ") " & ResAck.DebugMessage)
        End If
    End If
    CallSubDelayed2(mCallBack, mEventName & "_PurchaseCompleted", p)
End Sub
```

`PurchaseState` has three values: `STATE_PURCHASED`, `STATE_PENDING`,
`STATE_UNSPECIFIED`. Grant entitlement only on `STATE_PURCHASED`.

## Restoring purchases

A purchase is not local state. After a reinstall, on a second device, or when the user
redeems a promo code outside the app, the only source of truth is Play. Query owned
products once the connection is established, and do it for both product types —
`QueryPurchases` takes one type per call.

```b4x
' B4A only — True if ProductId is currently owned
Public Sub IsOwned (SkuType As String, ProductId As String) As ResumableSub
    Wait For (billing.ConnectIfNeeded) billing_Connected (ResConnect As BillingResult)
    If ResConnect.IsSuccess = False Then Return False

    Wait For (billing.QueryPurchases(SkuType)) _
        Billing_PurchasesQueryCompleted (ResQuery As BillingResult, Purchases As List)
    'success with an uninitialized list is possible — see below
    If ResQuery.IsSuccess = False Or Purchases.IsInitialized = False Then Return False

    For Each p As Purchase In Purchases
        If p.Sku = ProductId And p.PurchaseState = p.STATE_PURCHASED Then
            Return True
        End If
    Next
    Return False
End Sub
```

Call it per product type, since `QueryPurchases` takes one type per call:

```b4x
' B4A only
Wait For (IsOwned(PRODUCT_TYPE_INAPP, "pro_unlock")) Complete (Owned As Boolean)
```

Pending purchases are listed too, which is the other reason to test `PurchaseState`.

## Behaviour to guard against

These are not in the library documentation. They come from working production code.

- **`QueryPurchases` and `PurchasesUpdated` can report `IsSuccess = True` with an
  uninitialized `Purchases` list.** Seen when a promo code is redeemed in Play while this
  app did not start the flow. `For Each` over an uninitialized `List` takes down the
  process, so test `Purchases.IsInitialized` before iterating. This is the single most
  damaging omission in generated billing code.
- **`QuerySkuDetails` throws an unhandled `IllegalArgumentException` on an empty list.**
  Guard `lSKUs.IsInitialized = False Or lSKUs.Size = 0` before calling.
- **Never pass a `Purchase` or `BillingResult` through a parameter typed `As Object`.**
  B4A unwraps the library wrapper and the receiving sub gets the raw
  `com.android.billingclient.api.*` object instead. Type the parameter concretely, in
  `CallSubDelayed2` targets as well.
- **`VerifyPurchase` cannot be done with a test id**, so a signature check has to be
  skippable while testing.

## Subscription offers need JavaObject

`LaunchBillingFlow` takes only a `SkuDetails` and has nowhere to put an offer token, so
subscriptions with multiple base plans or offers cannot be launched through it. Build the
flow params directly:

```b4x
' B4A only — subscriptions with an offer token
Private Sub LaunchSubsBillingFlow (Client As BillingClient, Sku As SkuDetails, _
        OfferToken As String) As BillingResult
    Dim ctxt As JavaObject
    ctxt.InitializeContext
    Dim pdp As JavaObject = pdp.InitializeStatic( _
        "com.android.billingclient.api.BillingFlowParams.ProductDetailsParams") _
        .RunMethod("newBuilder", Null)
    pdp.RunMethod("setProductDetails", Array(Sku))
    pdp.RunMethod("setOfferToken", Array(OfferToken))
    Dim list As List = Array(pdp.RunMethod("build", Null))

    Dim fp As JavaObject = fp.InitializeStatic( _
        "com.android.billingclient.api.BillingFlowParams").RunMethod("newBuilder", Null)
    fp.RunMethod("setProductDetailsParamsList", Array(list))
    Return Client.As(JavaObject).GetFieldJO("client") _
        .RunMethod("launchBillingFlow", Array(ctxt, fp.RunMethod("build", Null)))
End Sub
```

`SkuDetails` itself exposes only `Sku`, `Title`, `Description` and `Price` — `Price` is
documented as the formatted price for **one-time** offers. Subscription pricing phases and
offer tokens are reachable only by reading the wrapped `ProductDetails` through
`JavaObject`.

## Billing under R8

The `JavaObject` route above names billing classes as strings, which is exactly what R8
renames. As of B4A 14.2 the library ships `Libraries\GooglePlayBilling.proguard`, and its
rules already cover what this file uses:

Every string target in this file, against the installed rules:

| Reached by name | In | Kept by |
|---|---|---|
| `BillingResult.newBuilder` | *Buying* | `-keep class …BillingResult { *; }` and `…BillingResult$Builder { *; }` |
| `BillingFlowParams.newBuilder`, `setProductDetailsParamsList`, `build` | *Subscription offers* | `-keep class …BillingFlowParams {*;}` and `…BillingFlowParams$* {*;}` |
| `ProductDetailsParams.newBuilder`, `setProductDetails`, `setOfferToken`, `build` | *Subscription offers* | `…BillingFlowParams$* {*;}` (the nested `ProductDetailsParams` and its `Builder`) |
| `getSubscriptionOfferDetails` and the nested offer and pricing-phase types, read from the wrapped `ProductDetails` | *Subscription offers* | `-keep class …ProductDetails { *; }` and `…ProductDetails$* { *; }` — the first two lines of the shipped file |
| `launchBillingFlow` | *Subscription offers* | `-keepclassmembers … BillingClient { *** launchBillingFlow(...); }` |
| `GetFieldJO("client")` on the wrapper | *Subscription offers* | `Core.proguard`: `-keep class anywheresoftware.** { *; }` |

So the patterns here survive R8 **with a current library**. An outdated `GooglePlayBilling`
does not, and neither does a `JavaObject` call into a billing class not in the table — the
symptom is a runtime *"Method … not found in com.android.billingclient.api.n"* in the
release build only. Add what you need with `AddProguardText`; see
[platform-b4a.md](platform-b4a.md). If the IDE lists the library as *internal*, remember
it loads that copy and ignores any other.

## Testing

- Billing is blocked for apps not signed and uploaded to Play. **License testers bypass
  that check**; the Google account must be added as a license tester in Play Console and
  the package name must match the app configured there.
- **A license tester's purchase is refunded automatically after 3 minutes if the app does
  not acknowledge it** — minutes, not the production window. Unacknowledged test purchases
  disappear while you are still debugging.
- Test purchases run the real purchase flow; tax is not computed for them.
- Spend limits apply on draft and internal tracks and reset every 24 hours.
- Test some paths with a non-tester account as well: license testing can apply
  accelerated renewal and always-available resubscribe that production does not.

## Checklist

- [ ] `ConnectIfNeeded` before every operation, result checked.
- [ ] `Purchases.IsInitialized` tested before any `For Each`.
- [ ] `QuerySkuDetails` never called with an empty list.
- [ ] Entitlement granted only on `STATE_PURCHASED`.
- [ ] Consumables consumed; non-consumables and subscriptions acknowledged.
- [ ] Owned products queried at startup for both `"inapp"` and `"subs"`.
- [ ] No `Purchase` or `BillingResult` passed as `Object`.
- [ ] The public key is not a literal in a shared module.
- [ ] With `#R8Optimizer`, every `JavaObject` target has a keep rule.
