# Walkthrough — Building a zkLogin Mobile App, Step by Step

This is the workshop in document form. Work through it linearly. Snippets are in [`snippets/`](snippets/).

> Default path: **Expo + React Native**. The Swift equivalents live in [`snippets/swift/`](snippets/swift/) — the concepts map 1:1.

---

## Step 0 — Scaffold the project

```bash
pnpm dlx create-expo-app@latest sui-mobile-day1 --template tabs
cd sui-mobile-day1

pnpm install @mysten/sui @mysten/zklogin
pnpm install expo-auth-session expo-crypto expo-secure-store expo-web-browser

# Add your Google Client ID to .env
echo "EXPO_PUBLIC_GOOGLE_CLIENT_ID=YOUR_CLIENT_ID_HERE" > .env

pnpm start
```

Scan the QR with **Expo Go** on your phone. You should see the default tabs template.

---

## Step 1 — Generate an ephemeral keypair

This is the keypair that signs transactions during this session. It's regenerated on each login (the zk proof binds it to the user's OAuth identity).

Create `lib/zklogin.ts`:

```ts
import { Ed25519Keypair } from '@mysten/sui/keypairs/ed25519';

export function makeEphemeralKeypair(): Ed25519Keypair {
  return new Ed25519Keypair();
}
```

See [`snippets/expo/zklogin.ts`](snippets/expo/zklogin.ts) for the complete file.

---

## Step 2 — Compute the nonce

The nonce binds the ephemeral key + max-epoch + a randomness value. Google will include the nonce in the JWT it signs. The zk proof later verifies that the same nonce ties everything together.

```ts
import { generateNonce, generateRandomness } from '@mysten/zklogin';
import { SuiClient, getFullnodeUrl } from '@mysten/sui/client';

const client = new SuiClient({ url: getFullnodeUrl('testnet') });

const { epoch } = await client.getLatestSuiSystemState();
const maxEpoch = Number(epoch) + 2;          // valid for ~2 epochs (~48h)
const randomness = generateRandomness();
const nonce = generateNonce(
  ephemeralKeyPair.getPublicKey(),
  maxEpoch,
  randomness,
);
```

Store `maxEpoch`, `randomness`, and the keypair somewhere reachable later — you'll need them when calling the prover.

---

## Step 3 — Launch the OAuth flow

```ts
import * as AuthSession from 'expo-auth-session';

const discovery = {
  authorizationEndpoint: 'https://accounts.google.com/o/oauth2/v2/auth',
};

const request = new AuthSession.AuthRequest({
  clientId: process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID!,
  scopes: ['openid', 'email'],
  redirectUri: AuthSession.makeRedirectUri(),
  responseType: AuthSession.ResponseType.IdToken,
  extraParams: { nonce },
});

await request.makeAuthUrlAsync(discovery);
const result = await request.promptAsync(discovery);

if (result.type !== 'success') throw new Error('OAuth cancelled');
const jwt = result.params.id_token;
```

Now you have a Google-signed JWT containing the nonce you computed in Step 2.

---

## Step 4 — Derive the Sui address from the JWT

```ts
import { jwtToAddress } from '@mysten/zklogin';
import * as SecureStore from 'expo-secure-store';

// Salt is the per-user identifier that makes the address unique
// Same OAuth account + same salt = same Sui address every time
let userSalt = await SecureStore.getItemAsync('sui_salt');
if (!userSalt) {
  userSalt = generateRandomness(); // 16-byte hex string
  await SecureStore.setItemAsync('sui_salt', userSalt);
}

const suiAddress = jwtToAddress(jwt, userSalt);
console.log('User Sui address:', suiAddress);
```

⚠️ **The #1 trap**: regenerate `userSalt` on every login and you get a new address every time. Always persist it.

---

## Step 5 — Get a ZK proof from the prover

```ts
import { getExtendedEphemeralPublicKey } from '@mysten/zklogin';

const extendedEphemeralKey = getExtendedEphemeralPublicKey(
  ephemeralKeyPair.getPublicKey(),
);

const proverResponse = await fetch('https://prover-dev.mystenlabs.com/v1', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    jwt,
    extendedEphemeralPublicKey: extendedEphemeralKey,
    maxEpoch,
    jwtRandomness: randomness,
    salt: userSalt,
    keyClaimName: 'sub',
  }),
});

const zkProof = await proverResponse.json();
```

> The prover URL above is the **devnet** prover. For mainnet you'd use `https://prover.mystenlabs.com/v1` (and run your own in production).

---

## Step 6 — Fund the address from the testnet faucet

```ts
await fetch('https://faucet.testnet.sui.io/v2/gas', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    FixedAmountRequest: { recipient: suiAddress },
  }),
});

// Confirm balance
const { totalBalance } = await client.getBalance({ owner: suiAddress });
console.log('Balance (MIST):', totalBalance);
```

---

## Step 7 — Build, sign, and submit your first PTB

```ts
import { Transaction } from '@mysten/sui/transactions';
import { genAddressSeed, getZkLoginSignature } from '@mysten/zklogin';
import { decodeJwt } from 'jose'; // pnpm add jose

const tx = new Transaction();
tx.setSender(suiAddress);
const [coin] = tx.splitCoins(tx.gas, [1_000_000]);          // 0.001 SUI
tx.transferObjects([coin], '0xRECIPIENT_ADDRESS_HERE');

// Sign bytes with the ephemeral key
const { bytes, signature: userSignature } = await tx.sign({
  client,
  signer: ephemeralKeyPair,
});

// Wrap the user signature in a zkLogin signature
const decodedJwt = decodeJwt(jwt) as { sub: string; aud: string };
const addressSeed = genAddressSeed(
  BigInt(userSalt),
  'sub',
  decodedJwt.sub,
  decodedJwt.aud,
).toString();

const zkLoginSignature = getZkLoginSignature({
  inputs: { ...zkProof, addressSeed },
  maxEpoch,
  userSignature,
});

// Submit
const txResult = await client.executeTransactionBlock({
  transactionBlock: bytes,
  signature: zkLoginSignature,
});

console.log('TX submitted:', txResult.digest);
```

Open `https://testnet.suivision.xyz/txblock/<digest>` in a browser to see your transaction live on chain.

---

## Step 8 — Persist the session

Right now everything resets when the app reloads. Save the things that should survive:

```ts
import * as SecureStore from 'expo-secure-store';

await SecureStore.setItemAsync('zk_address', suiAddress);
await SecureStore.setItemAsync('zk_salt', userSalt);
await SecureStore.setItemAsync('zk_jwt', jwt);
await SecureStore.setItemAsync('zk_proof', JSON.stringify(zkProof));
await SecureStore.setItemAsync('zk_keypair', ephemeralKeyPair.export().privateKey);
await SecureStore.setItemAsync('zk_max_epoch', String(maxEpoch));
await SecureStore.setItemAsync('zk_randomness', randomness);
```

On app launch, read these back and reconstruct the session — no second OAuth round-trip needed until `maxEpoch` expires.

---

## Step 9 — Build a real screen around it

Open `app/(tabs)/index.tsx` and replace the placeholder with a screen that shows:

- The user's Sui address (truncated)
- Their balance
- A "Send 0.001 SUI to yourself" button (good test — your wallet should both send and receive)

See [`snippets/expo/HomeScreen.tsx`](snippets/expo/HomeScreen.tsx) for a reference implementation.

---

## You're done with Day 1

What you have now:
- A mobile app that authenticates users via Google sign-in
- A Sui address per user, deterministic across logins
- Working PTB signing on testnet
- Session persistence across app launches
- All running on your real phone

**What you don't have yet (Day 2 territory):**
- Users still need testnet SUI for gas → fixed by sponsored transactions
- App can't push notifications → fixed by event listeners + APNs/FCM
- Can't install on someone else's device without your Mac → fixed by TestFlight / Play Internal
- Still on testnet → fixed by mainnet zkLogin

Bring this exact code to Day 2 — we level it up from "working" to "shippable."

---

## If you get stuck

See [`TROUBLESHOOTING.md`](TROUBLESHOOTING.md) for the errors everyone hits.
