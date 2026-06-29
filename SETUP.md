# Environment Setup

Do as much of this **before the workshop** as you can — the day moves fast.

---

## 1. Core tools (everyone)

```bash
# Node.js 20+ via nvm or asdf
node --version   # should print v20+ or v22+

# pnpm (faster than npm for Expo projects)
npm install -g pnpm

# Sui CLI
brew install sui
sui --version

# Switch CLI to testnet
sui client switch --env testnet
```

If `sui client` asks to create a new wallet, accept — you only need it for the faucet later, not for the app itself.

---

## 2. If you're going Swift / iOS

You'll need:
- **macOS** with **Xcode 15+** installed
- A free **Apple ID** (no paid developer account needed for the simulator or your own device)
- Your iPhone with a USB cable (optional but recommended — real device is more reliable than simulator for zkLogin testing)

```bash
# Verify Xcode is installed and command-line tools are set
xcode-select -p
# If empty: xcode-select --install

# Open Xcode at least once to accept the license
```

Swift package dependencies will be added inside Xcode during the workshop:
- [`suikit`](https://github.com/opendive/suikit) — Sui Swift SDK
- [`GoogleSignIn-iOS`](https://github.com/google/GoogleSignIn-iOS) — Google OAuth

---

## 3. If you're going Expo / React Native

```bash
# Optional: install the Expo CLI globally (we use dlx in the workshop anyway)
pnpm install -g expo

# Install Expo Go on your phone (App Store / Play Store)
# Search "Expo Go" — you'll scan a QR code from your laptop to load your dev build
```

Verify it works:

```bash
pnpm dlx create-expo-app@latest sui-mobile-test --template blank
cd sui-mobile-test && pnpm start
# Scan the QR with Expo Go on your phone → you should see the default Expo screen
```

---

## 4. Google OAuth client (required for zkLogin)

You need a Google OAuth Client ID before zkLogin will work.

1. Go to https://console.cloud.google.com
2. Create a new project (top-left dropdown → "New Project") — name it anything
3. Hamburger menu → **APIs & Services → Credentials**
4. Click **+ Create Credentials → OAuth client ID**
5. If prompted, configure the OAuth consent screen first:
   - User type: **External**
   - App name: anything
   - Support email: your email
   - Scopes: skip (defaults are fine)
6. Application type — pick one:
   - **iOS** (for Swift) — bundle ID = your app's bundle (e.g. `com.yourname.suiapp`)
   - **Web application** (for Expo)
7. For Web application — Authorized redirect URI:
   - Use: `https://auth.expo.io/@your-expo-username/your-app-slug`
   - (We'll figure out the exact URI together in the workshop if you don't have an Expo account yet)
8. **Save the Client ID**. You'll paste it into your app later.

> ⚠️ Don't commit the Client ID to git. Put it in `.env` (Expo) or `Info.plist` (Swift).

---

## 5. Sui testnet wallet for faucet calls

Your zkLogin Sui address gets generated on the fly during the app. But you may want a CLI-controlled testnet address handy too:

```bash
sui client active-address       # prints your CLI address
sui client faucet               # gets testnet SUI
sui client balance              # confirm you got 1 SUI
```

---

## 6. Editor

Anything works. Recommended:
- **VS Code** with the [Sui Move](https://marketplace.visualstudio.com/items?itemName=mysten.move) extension (if you're going to write any Move today)
- **Cursor** if you want AI-assisted coding for the TS / Swift snippets

---

## What you should see before the workshop starts

| Check | Pass criteria |
|---|---|
| `node --version` | v20+ or v22+ |
| `sui --version` | Any recent build |
| `sui client envs` | `testnet` is in the list and active |
| Expo Go on phone | Installed and you scanned the test QR successfully |
| Xcode (if Swift) | Opens, no errors, real device shows up under "destinations" |
| Google Client ID | Saved somewhere safe |

If anything fails, message in the SuiHub Lagos group before the session — we'll debug together at the start.
