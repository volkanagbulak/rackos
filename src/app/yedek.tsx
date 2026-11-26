import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';

import { Alert, notify } from '@/components/notice';
import { AppVersion } from '@/components/app-version';
import { Switch } from '@/components/cloud';
import { TransferPanel } from '@/components/transfer';
import {
  BackBar,
  Chamfer,
  Display,
  Field,
  GhostButton,
  GlitchTitle,
  Hud,
  KeyboardScroll,
  PrimaryButton,
  Screen,
  SectionLabel,
  Sheet,
  T,
} from '@/components/ui';
import {
  authMessage,
  backupNow,
  checkPending,
  fmtAt,
  listBackups,
  logOut,
  resetPassword,
  restore,
  setAuto,
  setWifiOnly,
  signIn,
  signUp,
  useCloud,
  type BackupMeta,
} from '@/lib/cloud';
import { APP_NAME, summarize } from '@/lib/cloud-app';
import { C, F } from '@/theme';

export default function Backup() {
  const s = useCloud();
  return (
    <Screen>
      <>
        <BackBar title={`// ${APP_NAME} · BULUT_YEDEK`} />
        {!s.ready ? <ActivityIndicator color={C.cyan} style={{ marginTop: 40 }} /> : s.user ? <Signed /> : <Login />}
      </>
    </Screen>
  );
}

function Login() {
  const [email, setEmail] = useState('');
  const [pass, setPass] = useState('');
  const [busy, setBusy] = useState(false);

  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      Alert.alert('Olmadı', authMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <KeyboardScroll contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 40, gap: 16 }} keyboardShouldPersistTaps="handled">
      <GlitchTitle>BULUT YEDEK</GlitchTitle>
      <Chamfer style={{ padding: 12, gap: 8 }}>
        <T style={{ fontSize: 11, color: C.muted2 }}>{'> verilerin telefonda kalır, kopyası bulutta durur'}</T>
        <T style={{ fontSize: 11, color: C.muted2 }}>{'> telefon sıfırlanırsa giriş yap → GERİ YÜKLE'}</T>
        <T style={{ fontSize: 11, color: C.muted2 }}>{'> 3 uygulama aynı hesabı kullanır, her birine bir kez gir'}</T>
      </Chamfer>
      <Field label="E-posta" value={email} onChangeText={setEmail} autoCapitalize="none" autoComplete="email" keyboardType="email-address" />
      <Field label="Şifre" value={pass} onChangeText={setPass} secureTextEntry autoCapitalize="none" placeholder="en az 6 karakter" />
      {busy ? (
        <ActivityIndicator color={C.cyan} />
      ) : (
        <>
          <PrimaryButton label="GİRİŞ YAP" onPress={() => run(() => signIn(email, pass))} />
          <GhostButton label="HESAP OLUŞTUR" onPress={() => run(() => signUp(email, pass))} />
          <Pressable
            onPress={() => {
              if (!email.trim()) return Alert.alert('E-postanı yaz', 'Sıfırlama bağlantısı bu adrese gönderilecek.');
              run(async () => {
                await resetPassword(email);
                notify.ok('GÖNDERİLDİ', 'Şifre sıfırlama bağlantısı e-postana gitti');
              });
            }}
            style={{ alignItems: 'center', paddingVertical: 4 }}>
            <T style={{ fontSize: 12, color: C.cyan }}>şifremi unuttum</T>
          </Pressable>
        </>
      )}
      <TransferPanel />

      <AppVersion name={APP_NAME} />
    </KeyboardScroll>
  );
}

function Signed() {
  const db = useSQLiteContext();
  const s = useCloud();
  const [content, setContent] = useState('');
  const [list, setList] = useState<BackupMeta[] | null>(null);
  const [listErr, setListErr] = useState(false);
  const [confirm, setConfirm] = useState<BackupMeta | null>(null);

  const lastAt = s.lastAt;
  useEffect(() => {
    let alive = true;
    summarize(db).then((r) => alive && setContent(r.text));
    checkPending(db).catch(() => {});
    listBackups()
      .then((l) => {
        if (!alive) return;
        setList(l);
        setListErr(false);
      })
      .catch(() => alive && setListErr(true));
    return () => {
      alive = false;
    };
  }, [db, lastAt]);

  const statusLine = s.busy
    ? { t: '● YEDEKLENİYOR…', c: C.cyan }
    : s.error
      ? { t: `● HATA · ${s.error === 'timeout' ? 'internet yok ya da yavaş' : s.error}`, c: C.redText }
      : s.pending
        ? { t: '● DEĞİŞİKLİK BEKLİYOR', c: C.yellow }
        : { t: '● SENKRON TAMAM', c: C.mint };

  return (
    <KeyboardScroll contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 40, gap: 14 }}>
      <GlitchTitle>YEDEK</GlitchTitle>
      <Hud style={{ gap: 8 }}>
        <T style={{ fontFamily: F.monoX, fontSize: 10, color: statusLine.c }}>{statusLine.t}</T>
        <Display style={{ fontSize: 28, color: C.white }}>{s.lastAt ? fmtAt(s.lastAt) : 'HENÜZ YOK'}</Display>
        <Row k="hesap" v={s.user?.email ?? ''} />
        <Row k="telefonda" v={content} />
      </Hud>

      <PrimaryButton
        label={s.busy ? 'YEDEKLENİYOR…' : 'ŞİMDİ YEDEKLE'}
        disabled={s.busy}
        onPress={async () => {
          try {
            await backupNow(db);
            notify.ok('YEDEK_TAMAM', 'Bulut yedeği alındı');
          } catch (e) {
            Alert.alert('Yedeklenemedi', e instanceof Error && e.message === 'timeout' ? 'İnternet bağlantını kontrol et.' : String(e));
          }
        }}
      />

      <SectionLabel>AYARLAR</SectionLabel>
      <Chamfer style={{ padding: 12, gap: 14 }}>
        <Switch label="Otomatik yedek" on={s.auto} onPress={() => setAuto(!s.auto)} />
        <T style={{ fontSize: 10, color: C.muted, marginTop: -8 }}>{'> açılışta ve uygulamadan çıkınca, değişiklik varsa'}</T>
        <Switch label="Sadece Wi-Fi'da" on={s.wifiOnly} onPress={() => setWifiOnly(!s.wifiOnly)} />
        <T style={{ fontSize: 10, color: C.muted, marginTop: -8 }}>{'> 3 uygulamada ortak ayar'}</T>
      </Chamfer>

      <SectionLabel>YEDEK GEÇMİŞİ</SectionLabel>
      {list === null && !listErr ? <ActivityIndicator color={C.cyan} /> : null}
      {listErr ? <T style={{ fontSize: 11, color: C.redText }}>{'> liste alınamadı · internet?'}</T> : null}
      {list?.length === 0 ? <T style={{ fontSize: 11, color: C.muted }}>{'> bulutta henüz yedek yok'}</T> : null}
      <View>
        {list?.map((b) => (
          <View key={b.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: C.line }}>
            <View style={{ flex: 1, gap: 2 }}>
              <T style={{ fontSize: 12, color: C.text }}>{fmtAt(b.at)}</T>
              <T style={{ fontSize: 10, color: b.kind === 'pre-restore' ? C.yellow : C.muted }}>{b.kind === 'pre-restore' ? 'geri yükleme öncesi' : b.summary}</T>
            </View>
            <Pressable onPress={() => setConfirm(b)} hitSlop={6} disabled={s.busy}>
              <T style={{ fontFamily: F.monoX, fontSize: 10, color: C.cyan }}>GERİ YÜKLE</T>
            </Pressable>
          </View>
        ))}
      </View>
      <T style={{ fontSize: 10, color: C.muted }}>{'> son 7 günün yedekleri saklanır'}</T>

      <GhostButton
        label="ÇIKIŞ YAP"
        onPress={() =>
          Alert.alert('Çıkış yap', 'Telefondaki verilerin silinmez, sadece yedek durur.', [
            { text: 'Vazgeç', style: 'cancel' },
            { text: 'Çıkış yap', style: 'destructive', onPress: () => logOut() },
          ])
        }
      />

      <TransferPanel />

      <AppVersion name={APP_NAME} />

      <Sheet visible={!!confirm} onClose={() => setConfirm(null)}>
        {confirm ? (
          <>
            <T style={{ fontFamily: F.monoBold, fontSize: 11, color: C.redText }}>{'> GERİ YÜKLE'}</T>
            <Display style={{ fontSize: 22, color: C.white }}>{`${fmtAt(confirm.at)} YEDEĞİ`}</Display>
            <Chamfer style={{ padding: 12, gap: 8 }}>
              <Row k="yedekte" v={confirm.summary} />
              <Row k="telefonda şu an" v={content} color={C.yellow} />
            </Chamfer>
            <View style={{ borderWidth: 1, borderColor: C.red, backgroundColor: 'rgba(169,4,50,0.12)', padding: 12, gap: 4 }}>
              <T style={{ fontSize: 11, color: C.redText }}>⚠ Telefondaki veriler bu yedekle değiştirilecek. Yedekten sonra eklediklerin silinir.</T>
              <T style={{ fontSize: 11, color: C.redText }}>{'> önce mevcut hâlin otomatik yedeklenir, geri dönebilirsin.'}</T>
            </View>
            {s.busy ? (
              <ActivityIndicator color={C.cyan} />
            ) : (
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <GhostButton label="İPTAL" style={{ flex: 1 }} onPress={() => setConfirm(null)} />
                <PrimaryButton
                  label="GERİ YÜKLE"
                  style={{ flex: 1.6 }}
                  onPress={async () => {
                    try {
                      await restore(db, confirm.id);
                      setConfirm(null);
                      notify.ok('GERİ_YÜKLENDİ', 'Veriler yedekten geri geldi');
                      router.dismissTo('/');
                    } catch (e) {
                      Alert.alert('Geri yüklenemedi', e instanceof Error && e.message === 'timeout' ? 'İnternet bağlantını kontrol et.' : String(e));
                    }
                  }}
                />
              </View>
            )}
          </>
        ) : null}
      </Sheet>
    </KeyboardScroll>
  );
}

function Row({ k, v, color = C.text }: { k: string; v: string; color?: string }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}>
      <T style={{ fontSize: 12, color: C.muted }}>{k}</T>
      <T style={{ flex: 1, textAlign: 'right', fontSize: 12, fontFamily: F.monoBold, color }} numberOfLines={2}>
        {v}
      </T>
    </View>
  );
}
