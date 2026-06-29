// Drop into `lib/zklogin.ts` in your Expo project.
// Centralizes the zkLogin pieces so the screens don't get cluttered.

import { Ed25519Keypair } from '@mysten/sui/keypairs/ed25519';
import { SuiClient, getFullnodeUrl } from '@mysten/sui/client';
import {
  generateNonce,
  generateRandomness,
  jwtToAddress,
  getExtendedEphemeralPublicKey,
  genAddressSeed,
  getZkLoginSignature,
} from '@mysten/zklogin';
import * as SecureStore from 'expo-secure-store';
import { decodeJwt } from 'jose';
import { Transaction } from '@mysten/sui/transactions';

const PROVER_URL = 'https://prover-dev.mystenlabs.com/v1';

export const client = new SuiClient({ url: getFullnodeUrl('testnet') });

export type ZkSession = {
  address: string;
  jwt: string;
  salt: string;
  maxEpoch: number;
  randomness: string;
  ephemeralPrivateKey: string;
  zkProof: any;
};

// === Step 1-2: prepare an ephemeral key + nonce ===

export async function prepareAuth() {
  const ephemeralKeyPair = new Ed25519Keypair();
  const { epoch } = await client.getLatestSuiSystemState();
  const maxEpoch = Number(epoch) + 2;
  const randomness = generateRandomness();
  const nonce = generateNonce(
    ephemeralKeyPair.getPublicKey(),
    maxEpoch,
    randomness,
  );
  return { ephemeralKeyPair, maxEpoch, randomness, nonce };
}

// === Step 4: derive Sui address from JWT ===

export async function deriveAddress(jwt: string): Promise<{ address: string; salt: string }> {
  let salt = await SecureStore.getItemAsync('sui_salt');
  if (!salt) {
    salt = generateRandomness();
    await SecureStore.setItemAsync('sui_salt', salt);
  }
  const address = jwtToAddress(jwt, salt);
  return { address, salt };
}

// === Step 5: get the ZK proof ===

export async function getProof(args: {
  jwt: string;
  ephemeralKeyPair: Ed25519Keypair;
  maxEpoch: number;
  randomness: string;
  salt: string;
}) {
  const extendedEphemeralKey = getExtendedEphemeralPublicKey(
    args.ephemeralKeyPair.getPublicKey(),
  );

  const resp = await fetch(PROVER_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      jwt: args.jwt,
      extendedEphemeralPublicKey: extendedEphemeralKey,
      maxEpoch: args.maxEpoch,
      jwtRandomness: args.randomness,
      salt: args.salt,
      keyClaimName: 'sub',
    }),
  });

  if (!resp.ok) throw new Error(`Prover error: ${resp.status} ${await resp.text()}`);
  return resp.json();
}

// === Step 6: faucet ===

export async function fundFromFaucet(address: string) {
  await fetch('https://faucet.testnet.sui.io/v2/gas', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ FixedAmountRequest: { recipient: address } }),
  });
}

// === Step 7: sign + execute a PTB ===

export async function signAndExecute(args: {
  tx: Transaction;
  session: ZkSession;
}) {
  const ephemeralKeyPair = Ed25519Keypair.fromSecretKey(args.session.ephemeralPrivateKey);

  args.tx.setSender(args.session.address);
  args.tx.setGasBudget(10_000_000);

  const { bytes, signature: userSignature } = await args.tx.sign({
    client,
    signer: ephemeralKeyPair,
  });

  const decoded = decodeJwt(args.session.jwt) as { sub: string; aud: string };
  const addressSeed = genAddressSeed(
    BigInt(args.session.salt),
    'sub',
    decoded.sub,
    decoded.aud,
  ).toString();

  const zkLoginSignature = getZkLoginSignature({
    inputs: { ...args.session.zkProof, addressSeed },
    maxEpoch: args.session.maxEpoch,
    userSignature,
  });

  return client.executeTransactionBlock({
    transactionBlock: bytes,
    signature: zkLoginSignature,
    options: { showEffects: true, showObjectChanges: true },
  });
}

// === Session persistence ===

const KEYS = ['address', 'jwt', 'salt', 'maxEpoch', 'randomness', 'ephemeralPrivateKey', 'zkProof'] as const;

export async function saveSession(s: ZkSession) {
  await SecureStore.setItemAsync('zk_address', s.address);
  await SecureStore.setItemAsync('zk_jwt', s.jwt);
  await SecureStore.setItemAsync('zk_salt', s.salt);
  await SecureStore.setItemAsync('zk_max_epoch', String(s.maxEpoch));
  await SecureStore.setItemAsync('zk_randomness', s.randomness);
  await SecureStore.setItemAsync('zk_ephemeral_key', s.ephemeralPrivateKey);
  await SecureStore.setItemAsync('zk_proof', JSON.stringify(s.zkProof));
}

export async function loadSession(): Promise<ZkSession | null> {
  const address = await SecureStore.getItemAsync('zk_address');
  const jwt = await SecureStore.getItemAsync('zk_jwt');
  const salt = await SecureStore.getItemAsync('zk_salt');
  const maxEpochStr = await SecureStore.getItemAsync('zk_max_epoch');
  const randomness = await SecureStore.getItemAsync('zk_randomness');
  const ephemeralPrivateKey = await SecureStore.getItemAsync('zk_ephemeral_key');
  const zkProofStr = await SecureStore.getItemAsync('zk_proof');

  if (!address || !jwt || !salt || !maxEpochStr || !randomness || !ephemeralPrivateKey || !zkProofStr) {
    return null;
  }

  const maxEpoch = Number(maxEpochStr);
  const { epoch } = await client.getLatestSuiSystemState();
  if (Number(epoch) >= maxEpoch) {
    await clearSession();
    return null;
  }

  return {
    address, jwt, salt, maxEpoch, randomness, ephemeralPrivateKey,
    zkProof: JSON.parse(zkProofStr),
  };
}

export async function clearSession() {
  for (const k of KEYS) await SecureStore.deleteItemAsync(`zk_${k}`);
}
