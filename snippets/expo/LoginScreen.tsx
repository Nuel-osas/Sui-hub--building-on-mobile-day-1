// Drop into `app/login.tsx` (or wherever your login route lives).
// Wires Google OAuth → zkLogin proof → persisted session.

import React, { useEffect, useState } from 'react';
import { View, Text, Button, ActivityIndicator, Alert } from 'react-native';
import * as AuthSession from 'expo-auth-session';
import * as WebBrowser from 'expo-web-browser';
import { useRouter } from 'expo-router';
import { Ed25519Keypair } from '@mysten/sui/keypairs/ed25519';

import {
  prepareAuth,
  deriveAddress,
  getProof,
  fundFromFaucet,
  saveSession,
  loadSession,
} from '../lib/zklogin';

WebBrowser.maybeCompleteAuthSession();

const GOOGLE_CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID!;

const discovery = {
  authorizationEndpoint: 'https://accounts.google.com/o/oauth2/v2/auth',
};

export default function LoginScreen() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  // If a valid session already exists, jump straight to the app.
  useEffect(() => {
    (async () => {
      const session = await loadSession();
      if (session) router.replace('/');
    })();
  }, []);

  async function signIn() {
    setLoading(true);
    try {
      // Step 1+2: ephemeral key + nonce
      const { ephemeralKeyPair, maxEpoch, randomness, nonce } = await prepareAuth();

      // Step 3: OAuth
      const redirectUri = AuthSession.makeRedirectUri();
      const request = new AuthSession.AuthRequest({
        clientId: GOOGLE_CLIENT_ID,
        scopes: ['openid', 'email'],
        redirectUri,
        responseType: AuthSession.ResponseType.IdToken,
        extraParams: { nonce },
      });

      await request.makeAuthUrlAsync(discovery);
      const result = await request.promptAsync(discovery);

      if (result.type !== 'success') {
        throw new Error('OAuth cancelled or failed');
      }

      const jwt = result.params.id_token;
      if (!jwt) throw new Error('No id_token returned — check scopes/responseType');

      // Step 4: derive address
      const { address, salt } = await deriveAddress(jwt);

      // Step 5: zk proof
      const zkProof = await getProof({
        jwt, ephemeralKeyPair, maxEpoch, randomness, salt,
      });

      // Step 6: fund (first-time)
      await fundFromFaucet(address);

      // Persist session
      await saveSession({
        address,
        jwt,
        salt,
        maxEpoch,
        randomness,
        ephemeralPrivateKey: ephemeralKeyPair.export().privateKey,
        zkProof,
      });

      router.replace('/');
    } catch (e: any) {
      console.error(e);
      Alert.alert('Login failed', e.message ?? String(e));
    } finally {
      setLoading(false);
    }
  }

  return (
    <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24 }}>
      <Text style={{ fontSize: 28, fontWeight: '700', marginBottom: 8 }}>Sui Mobile · Day 1</Text>
      <Text style={{ color: '#666', textAlign: 'center', marginBottom: 32 }}>
        Sign in with Google to derive your Sui address and start signing transactions.
      </Text>
      {loading ? (
        <ActivityIndicator size="large" />
      ) : (
        <Button title="Continue with Google" onPress={signIn} />
      )}
    </View>
  );
}
