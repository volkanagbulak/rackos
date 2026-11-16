import * as Updates from 'expo-updates';
import { useState } from 'react';
import { ActivityIndicator, View } from 'react-native';

import { Alert, notify } from '@/components/notice';
import { GhostButton, T } from '@/components/ui';
import { C } from '@/theme';

const pad = (n: number) => String(n).padStart(2, '0');
const fmt = (d: Date) => `${pad(d.getDate())}.${pad(d.getMonth() + 1)} ${pad(d.getHours())}:${pad(d.getMinutes())}`;

/** Which code is running (the APK's own or a downloaded update) and a manual update check. */
export function AppVersion({ name }: { name: string }) {
  const [busy, setBusy] = useState(false);
  if (!Updates.isEnabled) return <T style={{ fontSize: 10, color: C.muted }}>{`> ${name} · geliştirme modu`}</T>;

  const running = Updates.isEmbeddedLaunch || !Updates.createdAt ? 'APK içindeki sürüm' : `güncelleme ${fmt(Updates.createdAt)}`;

  const check = async () => {
    setBusy(true);
    try {
      const r = await Updates.checkForUpdateAsync();
      if (!r.isAvailable) return notify.info('GÜNCEL', 'Yeni güncelleme yok');
      await Updates.fetchUpdateAsync();
      Alert.alert('Güncelleme indi', 'Uygulama yeniden başlatılacak.', [{ text: 'Tamam', onPress: () => Updates.reloadAsync() }]);
    } catch {
      notify.err('KONTROL_EDİLEMEDİ', 'İnternet bağlantını kontrol et');
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ gap: 8 }}>
      <T style={{ fontSize: 10, color: C.muted }}>{`> ${name} · sürüm ${Updates.runtimeVersion ?? '?'} · ${running}`}</T>
      {busy ? <ActivityIndicator color={C.cyan} /> : <GhostButton label="GÜNCELLEMEYİ KONTROL ET" onPress={check} />}
    </View>
  );
}
