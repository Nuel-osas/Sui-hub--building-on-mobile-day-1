// Drop into `app/(tabs)/index.tsx`.
// Shows the user's Sui address, balance, and a "send 0.001 SUI to yourself" button.

import React, { useEffect, useState } from 'react';
import { View, Text, Button, ActivityIndicator, Alert, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import { Transaction } from '@mysten/sui/transactions';

import {
  client,
  loadSession,
  clearSession,
  signAndExecute,
  type ZkSession,
} from '../../lib/zklogin';

export default function HomeScreen() {
  const router = useRouter();
  const [session, setSession] = useState<ZkSession | null>(null);
  const [balance, setBalance] = useState<string>('—');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    (async () => {
      const s = await loadSession();
      if (!s) {
        router.replace('/login');
        return;
      }
      setSession(s);
      const { totalBalance } = await client.getBalance({ owner: s.address });
      setBalance((Number(totalBalance) / 1_000_000_000).toFixed(4));
    })();
  }, []);

  async function sendSuiToSelf() {
    if (!session) return;
    setSubmitting(true);
    try {
      const tx = new Transaction();
      const [coin] = tx.splitCoins(tx.gas, [1_000_000]);
      tx.transferObjects([coin], session.address);

      const result = await signAndExecute({ tx, session });
      Alert.alert('Transaction sent', `Digest: ${result.digest}`);

      // Refresh balance
      const { totalBalance } = await client.getBalance({ owner: session.address });
      setBalance((Number(totalBalance) / 1_000_000_000).toFixed(4));
    } catch (e: any) {
      console.error(e);
      Alert.alert('Transaction failed', e.message ?? String(e));
    } finally {
      setSubmitting(false);
    }
  }

  async function signOut() {
    await clearSession();
    router.replace('/login');
  }

  if (!session) return <ActivityIndicator style={{ flex: 1 }} />;

  const shortAddress = `${session.address.slice(0, 8)}…${session.address.slice(-6)}`;

  return (
    <View style={styles.container}>
      <Text style={styles.label}>YOUR SUI ADDRESS</Text>
      <Text style={styles.address}>{shortAddress}</Text>

      <Text style={styles.label}>BALANCE</Text>
      <Text style={styles.balance}>{balance} SUI</Text>

      <View style={styles.buttons}>
        {submitting ? (
          <ActivityIndicator size="large" />
        ) : (
          <Button title="Send 0.001 SUI to yourself" onPress={sendSuiToSelf} />
        )}
      </View>

      <View style={{ marginTop: 32 }}>
        <Button title="Sign out" color="#888" onPress={signOut} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 24, paddingTop: 80, gap: 8 },
  label: { fontSize: 11, color: '#888', letterSpacing: 1.5, marginTop: 16 },
  address: { fontSize: 18, fontFamily: 'Courier', color: '#111' },
  balance: { fontSize: 36, fontWeight: '700', color: '#111' },
  buttons: { marginTop: 24 },
});
