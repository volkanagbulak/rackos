import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, AppState, Pressable, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { Alert } from '@/components/notice';
import { Chamfer, Display, PrimaryButton, T } from '@/components/ui';
import { checkPending, latestBackup, markOfferDone, maybeBackup, offerDone, restore, startCloud, useCloud, type BackupMeta, type CloudStatus } from '@/lib/cloud';
import { summarize } from '@/lib/cloud-app';
import { C, F } from '@/theme';

const pad = (n: number) => String(n).padStart(2, '0');

export function IconCloud({ color = C.cyan, size = 14 }: { color?: string; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d="M7 18h10a4 4 0 0 0 .5-8A6 6 0 0 0 6 9.5 4.3 4.3 0 0 0 7 18z" stroke={color} strokeWidth={2.2} fill="none" strokeLinejoin="round" />
    </Svg>
  );
}

/** What the header chip says, and in which colour. */
export function chipState(s: CloudStatus): { text: string; color: string } {
  if (!s.ready) return { text: '…', color: C.muted };
  if (!s.user) return { text: 'KAPALI', color: C.muted };
  if (s.busy) return { text: 'YEDEKLENİYOR', color: C.cyan };
  if (s.error) return { text: 'HATA', color: C.redText };
  const days = s.lastAt ? Math.floor((Date.now() - new Date(s.lastAt).getTime()) / 86400000) : null;
  if (s.pending) return days !== null && days >= 2 ? { text: `${days} GÜN`, color: C.redText } : { text: 'BEKLİYOR', color: C.yellow };
  if (!s.lastAt) return { text: 'HAZIR', color: C.cyan };
  const d = new Date(s.lastAt);
  const today = new Date().toDateString() === d.toDateString();
  return { text: today ? `${pad(d.getHours())}:${pad(d.getMinutes())}` : `${pad(d.getDate())}.${pad(d.getMonth() + 1)}`, color: C.cyan };
}

/** Small cloud badge for the header's system line; opens the backup screen. */
export function CloudChip() {
  const db = useSQLiteContext();
  const s = useCloud();
  useFocusEffect(
    useCallback(() => {
      checkPending(db).catch(() => {});
    }, [db]),
  );
  const { text, color } = chipState(s);
  return (
    <Pressable
      onPress={() => router.push('/yedek' as never)}
      hitSlop={8}
      accessibilityLabel={`Bulut yedek: ${text}`}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 6, height: 24, paddingHorizontal: 8, borderWidth: 1, borderColor: color }}>
      <IconCloud color={color} size={13} />
      <T style={{ fontFamily: F.monoX, fontSize: 10, color }}>{text}</T>
    </Pressable>
  );
}

/** Mounted once inside SQLiteProvider: restores the session and backs up on start / when the app goes to background. */
export function CloudAgent() {
  const db = useSQLiteContext();
  const { user } = useCloud();
  useEffect(() => {
    startCloud();
    const sub = AppState.addEventListener('change', (st) => {
      if (st === 'background') maybeBackup(db);
    });
    return () => sub.remove();
  }, [db]);
  useEffect(() => {
    if (user) maybeBackup(db);
  }, [user, db]);
  return null;
}

/** New phone: signed in, nothing local, a backup in the cloud. Shown once. */
export function RestoreOffer({ onRestored }: { onRestored: () => void }) {
  const db = useSQLiteContext();
  const { user, busy } = useCloud();
  const [offer, setOffer] = useState<BackupMeta | null>(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      if (!user || (await offerDone())) return;
      if (!(await summarize(db)).empty) return;
      const b = await latestBackup().catch(() => null);
      if (alive) setOffer(b);
    })();
    return () => {
      alive = false;
    };
  }, [user, db]);

  if (!offer) return null;
  const d = new Date(offer.at);
  return (
    <Chamfer border={C.yellow} style={{ marginHorizontal: 20, marginBottom: 12, padding: 14, gap: 10 }}>
      <T style={{ fontFamily: F.monoX, fontSize: 10, color: C.yellow }}>● BULUTTA YEDEK BULUNDU</T>
      <Display style={{ fontSize: 22, color: C.white }}>{offer.big}</Display>
      <T style={{ fontSize: 11, color: C.muted }}>{`${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())} yedeği · ${offer.summary}`}</T>
      {busy ? (
        <ActivityIndicator color={C.cyan} />
      ) : (
        <PrimaryButton
          label="GERİ YÜKLE"
          onPress={async () => {
            try {
              await restore(db, offer.id);
              setOffer(null);
              onRestored();
            } catch (e) {
              Alert.alert('Geri yüklenemedi', e instanceof Error ? e.message : String(e));
            }
          }}
        />
      )}
      <Pressable
        onPress={() => {
          markOfferDone();
          setOffer(null);
        }}
        style={{ alignItems: 'center', paddingVertical: 4 }}>
        <T style={{ fontSize: 11, color: C.muted }}>boş başla</T>
      </Pressable>
    </Chamfer>
  );
}

export function Switch({ on, onPress, label }: { on: boolean; onPress: () => void; label: string }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="switch" accessibilityState={{ checked: on }} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
      <T style={{ fontSize: 13, color: C.text }}>{label}</T>
      <View style={{ width: 52, height: 28, backgroundColor: on ? C.red : C.line2, justifyContent: 'center', paddingHorizontal: 4 }}>
        <View style={{ width: 20, height: 20, backgroundColor: C.white, alignSelf: on ? 'flex-end' : 'flex-start' }} />
      </View>
    </Pressable>
  );
}
