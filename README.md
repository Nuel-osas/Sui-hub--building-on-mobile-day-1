# Building on Mobile · Day 1 — Sui Mobile with zkLogin

Companion repo for **Day 1 of the SuiHub Lagos Mobile Workshop**: building a zkLogin-authenticated mobile app on Sui with **Swift** or **Expo**.

> On mobile, there is no Suiet, no browser extension, no "connect wallet" button. The desktop dApp pattern doesn't apply. **zkLogin replaces the wallet entirely** — users sign in with Google or Apple, and an ephemeral keypair + zero-knowledge proof handle the rest.

By the end of today, you'll have a zkLogin-authenticated app running on your real phone, signing testnet transactions, no extension wallet anywhere in sight.

---

## What's in this repo

| Path | What's there |
|---|---|
| [`SETUP.md`](SETUP.md) | Environment setup — Sui CLI, Node, Expo, Xcode, Google OAuth |
| [`WALKTHROUGH.md`](WALKTHROUGH.md) | Step-by-step coding guide for the workshop |
| [`snippets/expo/`](snippets/expo/) | TypeScript code snippets for the Expo / React Native path |
| [`snippets/swift/`](snippets/swift/) | Swift code snippets for the native iOS path |
| [`TROUBLESHOOTING.md`](TROUBLESHOOTING.md) | The errors you will hit, and how to fix them |
| [`slides/`](slides/) | Slide deck for the workshop |

---

## The 5-step zkLogin flow

This is the model to keep in your head all day:

```
1. Ephemeral Key       App generates a fresh Ed25519 keypair on device.
2. Nonce + OAuth       App computes a nonce from that key. Google signs a JWT
                       containing the nonce.
3. ZK Proof            Prover service proves: "JWT is valid, knows nonce,
                       derives address X" — without revealing the JWT.
4. Sui Address         Address derived from (issuer, subject, salt).
                       Same Google account + same salt = same Sui address.
5. Sign + Submit       App signs PTB with the ephemeral key + the zk proof.
                       Validators accept the transaction.
```

Memorize these. The rest of the workshop is filling in the code for each.

---

## Quick start (Expo path — recommended)

```bash
# 1. Scaffold a fresh Expo app
pnpm dlx create-expo-app@latest sui-mobile-day1 --template tabs
cd sui-mobile-day1

# 2. Install Sui + zkLogin SDKs and Expo auth deps
pnpm install @mysten/sui @mysten/zklogin
pnpm install expo-auth-session expo-crypto expo-secure-store expo-web-browser

# 3. Add your Google OAuth client ID to .env
echo "EXPO_PUBLIC_GOOGLE_CLIENT_ID=your-client-id-here" > .env

# 4. Start dev server
pnpm start
```

Then follow [`WALKTHROUGH.md`](WALKTHROUGH.md) step by step, pasting from [`snippets/expo/`](snippets/expo/) as you go.

---

## Quick start (Swift path)

```bash
# 1. Open Xcode → File → New → Project → iOS → App (SwiftUI)
#    Bundle ID: com.yourname.suiapp
#    Interface: SwiftUI

# 2. Add Sui Swift SDK via Swift Package Manager
#    File → Add Package Dependencies →
#    https://github.com/opendive/suikit

# 3. Add Google Sign-In SDK
#    File → Add Package Dependencies →
#    https://github.com/google/GoogleSignIn-iOS

# 4. Add your Google OAuth client ID to Info.plist
#    GIDClientID = your-ios-client-id
```

Then follow [`WALKTHROUGH.md`](WALKTHROUGH.md) and paste from [`snippets/swift/`](snippets/swift/).

---

## Stack choice — which should you pick?

| | **Swift + SwiftUI** | **Expo + React Native** |
|---|---|---|
| **Platforms** | iOS only | iOS + Android from one codebase |
| **UX** | Best (native, smooth) | Very good, occasional native quirks |
| **Apple sign-in** | One line | Possible but more work |
| **Google sign-in** | GoogleSignIn-iOS SDK | expo-auth-session |
| **Sui SDK maturity** | Newer, less docs | `@mysten/sui` — mature, well-documented |
| **Requires** | Mac + Xcode | Any laptop |
| **Best for** | iOS-first consumer apps | Shipping to both stores fast |

**Default to Expo today** unless you're already a Swift developer or your target is iOS-only.

---

## The references you'll actually use today

- [Mysten zkLogin docs](https://docs.sui.io/concepts/cryptography/zklogin)
- [zkLogin Integration Guide](https://docs.sui.io/guides/developer/cryptography/zklogin-integration)
- [Sui TS SDK reference](https://sdk.mystenlabs.com)
- [Google Cloud Console](https://console.cloud.google.com) — create OAuth client
- [Sui testnet faucet (HTTP)](https://faucet.testnet.sui.io)
- [Sui Explorer (testnet)](https://testnet.suivision.xyz) — see your transactions

---

## What's next — Day 2 preview

Day 1 ends with a testnet-signing app on your phone. Day 2 (tomorrow) turns it into something installable on the App Store / Play Store:

- **Sponsored transactions** — gas station services so users never need SUI to start
- **Push notifications** — APNs / FCM driven by on-chain Sui events
- **Mainnet zkLogin** — production prover service, salt management, mainnet OAuth redirect URIs
- **TestFlight / Play Internal** — building, signing, and distributing your app to real testers

---

## Credits

Built by [@minting_ruru](https://x.com/minting_ruru) for the SuiHub Lagos Mobile Workshop.

## License

Apache-2.0.
