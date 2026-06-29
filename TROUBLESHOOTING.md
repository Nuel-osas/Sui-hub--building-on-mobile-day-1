# Troubleshooting — Errors You Will Hit

The errors below are sorted by how often they hit new zkLogin mobile teams. If your problem isn't here, ask in the room.

---

### 1. `redirect_uri_mismatch` from Google

**What you see:** OAuth screen says "Access blocked: ..." or you get redirected to an error page after sign-in.

**Why:** The redirect URI your app sends to Google does not exactly match what's registered in the Google Cloud Console OAuth Client.

**Fix:**
1. In Expo, add this somewhere temporarily and check the console:
   ```ts
   import * as AuthSession from 'expo-auth-session';
   console.log('Redirect URI:', AuthSession.makeRedirectUri());
   ```
2. Copy that URI **verbatim**.
3. Paste it into Google Cloud Console → Credentials → your OAuth client → "Authorized redirect URIs".
4. Save. Try again.

---

### 2. Different Sui address every time you sign in

**Why:** You're regenerating the `userSalt` on each login. Same OAuth account + same salt = same Sui address. New salt = new address.

**Fix:** Persist salt in `SecureStore`:
```ts
let userSalt = await SecureStore.getItemAsync('sui_salt');
if (!userSalt) {
  userSalt = generateRandomness();
  await SecureStore.setItemAsync('sui_salt', userSalt);
}
```

---

### 3. `InvalidProof` / `MaxEpochExceeded` from the validator

**Why:** Your `maxEpoch` is in the past. zkLogin signatures are valid until that epoch — and Sui epochs roll every ~24h on mainnet, ~30 min on testnet.

**Fix:** Always compute `maxEpoch` from the **current** Sui system epoch right before generating the nonce. Don't reuse one from yesterday's session.

```ts
const { epoch } = await client.getLatestSuiSystemState();
const maxEpoch = Number(epoch) + 2;
```

If `maxEpoch` has passed, the user needs to sign in again (re-OAuth).

---

### 4. Prover returns 400 or "invalid JWT"

**Why:** Several possibilities:
- Wrong prover URL (devnet vs mainnet)
- JWT was tampered with after Google signed it
- The `nonce` you sent to Google ≠ the nonce derived from your ephemeral key
- `extendedEphemeralPublicKey` doesn't match the keypair used in the nonce

**Fix:** Make sure you reuse the **same** `ephemeralKeyPair`, `randomness`, and `maxEpoch` for both:
1. The nonce you send Google
2. The proof request you send the prover

If you regenerate any of these in between, the proof fails.

---

### 5. `Insufficient gas budget` when submitting a transaction

**Why:** zkLogin transactions are slightly larger than normal Sui transactions because they include the proof. Default gas budgets sometimes aren't enough.

**Fix:** Set the gas budget explicitly:
```ts
tx.setGasBudget(10_000_000); // 0.01 SUI
```

---

### 6. `Account not found` / `Object not found` errors

**Why:** Your zkLogin Sui address has zero balance — it's never been funded.

**Fix:** Call the testnet faucet:
```ts
await fetch('https://faucet.testnet.sui.io/v2/gas', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ FixedAmountRequest: { recipient: suiAddress } }),
});
```

Wait ~5 seconds, then check balance.

---

### 7. Expo Go: "You cannot import expo-auth-session in Expo Go"

**Why:** Some Expo modules don't work in Expo Go and require a dev client build.

**Fix:** Build a dev client:
```bash
pnpm dlx expo prebuild
pnpm dlx expo run:ios          # or run:android
```

This builds a custom native app that includes the modules. You install it once and use it instead of Expo Go for the rest of development.

---

### 8. JWT decoded but missing `sub` or `aud`

**Why:** Some OAuth flows return an `access_token` instead of an `id_token`. zkLogin needs the `id_token` (a signed JWT).

**Fix:** In your `AuthSession.AuthRequest`, make sure:
```ts
responseType: AuthSession.ResponseType.IdToken,
scopes: ['openid', 'email'],
```

The `openid` scope is required for Google to return a JWT.

---

### 9. App works on simulator but not on real device

**Why:** Several possible causes:
- iOS simulator can hit `https://prover-dev.mystenlabs.com` over your laptop's network — your phone may be on a different network
- `SecureStore` works the same on both, so that's not the issue
- iOS may block insecure HTTP connections — make sure all URLs are HTTPS

**Fix:** Test on the same network as your laptop, and verify all your `fetch` URLs are `https://`.

---

### 10. Swift: "Module 'GoogleSignIn' not found"

**Why:** Swift Package Manager didn't fully install the dependency, or you forgot to add it to your target.

**Fix:** Project → Targets → your app → Frameworks, Libraries, and Embedded Content → **+** → add `GoogleSignIn` and `GoogleSignInSwift`.

---

## When all else fails

- Paste the full error in the SuiHub Lagos workshop group
- Open Mysten's [zkLogin docs](https://docs.sui.io/concepts/cryptography/zklogin) — they're surprisingly good
- The Sui Discord `#zklogin` channel has Mysten engineers responding daily
