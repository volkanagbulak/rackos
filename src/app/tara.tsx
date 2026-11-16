import { type BarcodeScanningResult, CameraView, useCameraPermissions } from 'expo-camera';
import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Alert, notify } from '@/components/notice';
import { Cover, OwnerPicker, StatusBadge } from '@/components/book';
import {
  Chamfer,
  Display,
  GhostButton,
  IconAlert,
  IconBolt,
  IconButton,
  IconX,
  PrimaryButton,
  SectionLabel,
  Sheet,
  T,
  useKeyboard,
} from '@/components/ui';
import { saveRemoteCover } from '@/lib/covers';
import { addBook, findByIsbn, lastOwner, rememberOwner } from '@/lib/db';
import { colorForTitle, fmtDate } from '@/lib/format';
import { lookupIsbn, normalizeIsbn } from '@/lib/isbn';
import type { BookRow, LookupResult, Owner } from '@/lib/types';
import { C, F } from '@/theme';

export default function Scan() {
  const kb = useKeyboard();
  const db = useSQLiteContext();
  const [permission, requestPermission] = useCameraPermissions();
  const [torch, setTorch] = useState(false);
  const [manual, setManual] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [dupe, setDupe] = useState<{ book: BookRow; isbn: string } | null>(null);
  // A lookup hit waits here until the owner is chosen and it is confirmed.
  const [found, setFound] = useState<{ isbn: string; r: LookupResult } | null>(null);
  const [owner, setOwner] = useState<Owner>('volkan');
  const [adding, setAdding] = useState(false);

  useEffect(() => {
    lastOwner(db).then(setOwner);
  }, [db]);
  const [focused, setFocused] = useState(true);
  const lock = useRef(false);

  // Pause the camera while another screen is on top.
  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      lock.current = false;
      return () => setFocused(false);
    }, []),
  );

  const create = async (isbn: string) => {
    setBusy(`> ${isbn} sorgulanıyor…`);
    try {
      const r = await lookupIsbn(isbn);
      if (!r) {
        router.replace({ pathname: '/elle-ekle', params: { isbn } });
        return;
      }
      setFound({ isbn, r });
    } catch {
      Alert.alert('Bağlantı hatası', 'Kitap bilgisi alınamadı. İnternetini kontrol et ya da elle ekle.');
      lock.current = false;
    } finally {
      setBusy(null);
    }
  };

  const confirmFound = async () => {
    if (!found || adding) return;
    const { isbn, r } = found;
    setAdding(true);
    try {
      const cover = r.coverUrl ? await saveRemoteCover(r.coverUrl) : null;
      const id = await addBook(db, {
        isbn,
        title: r.title,
        author: r.author,
        publisher: r.publisher,
        page_count: r.pageCount,
        cover_uri: cover,
        cover_source: r.coverUrl,
        owner,
      });
      await rememberOwner(db, owner);
      setFound(null);
      notify.ok('KAYIT_TAMAM', `${r.title} kitaplığa eklendi`);
      router.replace(`/kitap/${id}`);
    } catch {
      Alert.alert('Kayıt hatası', 'Kitap eklenemedi. Tekrar dene.');
    } finally {
      setAdding(false);
    }
  };

  const editFound = async () => {
    if (!found || adding) return;
    const { isbn, r } = found;
    setAdding(true);
    try {
      const cover = r.coverUrl ? await saveRemoteCover(r.coverUrl) : null;
      setFound(null);
      router.replace({
        pathname: '/elle-ekle',
        params: {
          found: '1',
          isbn,
          title: r.title,
          author: r.author ?? '',
          publisher: r.publisher ?? '',
          pages: r.pageCount ? String(r.pageCount) : '',
          owner,
          cover: cover ?? '',
          coverSource: cover ? (r.coverUrl ?? '') : '',
        },
      });
    } finally {
      setAdding(false);
    }
  };

  const handle = async (raw: string, fromCamera = false) => {
    if (lock.current) return;
    const isbn = normalizeIsbn(raw);
    if (!isbn) {
      // Camera sees non-book barcodes all the time; only complain about typed input.
      if (!fromCamera) Alert.alert('Geçersiz ISBN', '10 ya da 13 haneli ISBN numarasını kontrol et.');
      return;
    }
    lock.current = true;
    const existing = await findByIsbn(db, isbn);
    if (existing) {
      setDupe({ book: existing, isbn });
      return;
    }
    await create(isbn);
  };

  const onScanned = (r: BarcodeScanningResult) => {
    if (!lock.current) handle(r.data, true);
  };

  const granted = permission?.granted;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg, paddingBottom: kb.height }} edges={['top', 'bottom']}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingVertical: 12 }}>
        <IconButton label="Kapat" onPress={() => router.back()}>
          <IconX />
        </IconButton>
        <T style={{ fontFamily: F.monoBold, fontSize: 12, color: C.cyan }}>{'// TARAYICI_AKTİF'}</T>
        <IconButton label="Fener" onPress={() => setTorch((t) => !t)}>
          <IconBolt color={torch ? C.yellow : C.redText} />
        </IconButton>
      </View>

      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        {granted && focused ? (
          <CameraView
            style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}
            facing="back"
            enableTorch={torch}
            barcodeScannerSettings={{ barcodeTypes: ['ean13', 'ean8', 'upc_a'] }}
            onBarcodeScanned={busy || dupe || found ? undefined : onScanned}
          />
        ) : null}
        {!granted ? (
          <View style={{ alignItems: 'center', gap: 14, paddingHorizontal: 40 }}>
            <T style={{ color: C.muted2, textAlign: 'center' }}>Barkod okumak için kamera izni gerekiyor.</T>
            <PrimaryButton label="KAMERAYA İZİN VER" onPress={requestPermission} style={{ alignSelf: 'stretch' }} />
          </View>
        ) : (
          <>
            <View style={{ width: 290, height: 170, backgroundColor: 'rgba(34,229,255,0.04)' }}>
              {[
                { left: 0, top: 0, borderLeftWidth: 3, borderTopWidth: 3 },
                { right: 0, top: 0, borderRightWidth: 3, borderTopWidth: 3 },
                { left: 0, bottom: 0, borderLeftWidth: 3, borderBottomWidth: 3 },
                { right: 0, bottom: 0, borderRightWidth: 3, borderBottomWidth: 3 },
              ].map((s, i) => (
                <View key={i} style={[{ position: 'absolute', width: 34, height: 34, borderColor: C.cyan }, s]} />
              ))}
              <View style={{ position: 'absolute', left: 16, right: 16, top: 84, height: 2, backgroundColor: C.red }} />
            </View>
            <View style={{ marginTop: 18, backgroundColor: 'rgba(11,13,18,0.7)', paddingHorizontal: 10, paddingVertical: 4 }}>
              <T style={{ fontSize: 12, color: C.muted2, textAlign: 'center' }}>
                {busy ?? 'Barkodu çerçeveye hizala. Otomatik okunur.'}
              </T>
            </View>
            {busy ? <ActivityIndicator color={C.cyan} style={{ marginTop: 12 }} /> : null}
          </>
        )}
      </View>

      <Chamfer border={C.line2} style={{ margin: 16, padding: 14, gap: 12 }}>
        <SectionLabel>BARKOD OKUNMUYOR MU?</SectionLabel>
        <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
          <Chamfer border={C.line2} bg={C.bg} cut={8} style={{ flex: 1 }}>
            <TextInput
              value={manual}
              onChangeText={setManual}
              placeholder="ISBN gir (978…)"
              placeholderTextColor={C.muted}
              keyboardType="number-pad"
              accessibilityLabel="ISBN numarası"
              style={{ height: 46, paddingHorizontal: 12, color: C.text, fontFamily: F.mono, fontSize: 15 }}
              onSubmitEditing={() => handle(manual)}
            />
          </Chamfer>
          <Pressable
            disabled={!!busy}
            onPress={() => {
              lock.current = false;
              handle(manual);
            }}>
            <Chamfer border={C.red} bg={C.red} cut={8} style={{ height: 46, paddingHorizontal: 16, justifyContent: 'center' }}>
              <T style={{ fontFamily: F.monoX, fontSize: 13, color: C.white }}>BUL</T>
            </Chamfer>
          </Pressable>
        </View>
        <GhostButton label="ISBN'SİZ ELLE EKLE" onPress={() => router.replace('/elle-ekle')} />
      </Chamfer>

      <Sheet
        visible={!!dupe}
        onClose={() => {
          setDupe(null);
          lock.current = false;
        }}>
        {dupe ? (
          <>
            <Chamfer border={C.yellow} bg="rgba(253,185,18,0.08)" cut={8} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10 }}>
              <IconAlert />
              <T style={{ fontFamily: F.monoBold, fontSize: 12, color: C.yellow }}>KAYIT ZATEN VAR</T>
            </Chamfer>
            <View style={{ flexDirection: 'row', gap: 14 }}>
              <Cover book={dupe.book} width={76} height={112} />
              <View style={{ flex: 1, gap: 4, justifyContent: 'center' }}>
                <Display style={{ fontSize: 20 }}>{dupe.book.title}</Display>
                <T style={{ fontSize: 12, color: C.muted2 }}>{[dupe.book.author, dupe.book.publisher].filter(Boolean).join(' · ')}</T>
                <T style={{ fontSize: 11, color: C.muted }}>{`> eklendi ${fmtDate(dupe.book.created_at)}`}</T>
                <View style={{ marginTop: 4 }}>
                  <StatusBadge status={dupe.book.status} />
                </View>
              </View>
            </View>
            <PrimaryButton
              label="KİTABI AÇ"
              onPress={() => {
                const id = dupe.book.id;
                setDupe(null);
                router.replace(`/kitap/${id}`);
              }}
            />
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <GhostButton
                style={{ flex: 1 }}
                label="BAŞKA TARA"
                onPress={() => {
                  setDupe(null);
                  setManual('');
                  lock.current = false;
                }}
              />
              <GhostButton
                style={{ flex: 1 }}
                label="2. KOPYA EKLE"
                onPress={() => {
                  const isbn = dupe.isbn;
                  setDupe(null);
                  create(isbn);
                }}
              />
            </View>
          </>
        ) : null}
      </Sheet>

      <Sheet
        visible={!!found}
        onClose={() => {
          setFound(null);
          setManual('');
          lock.current = false;
        }}>
        {found ? (
          <>
            <Chamfer border={C.mint} bg="rgba(61,220,151,0.08)" cut={8} style={{ padding: 10 }}>
              <T style={{ fontFamily: F.monoBold, fontSize: 12, color: C.mint }}>{`KAYIT_BULUNDU · ISBN ${found.isbn}`}</T>
            </Chamfer>
            <View style={{ flexDirection: 'row', gap: 14 }}>
              <Cover
                book={{ title: found.r.title, author: found.r.author, cover_uri: found.r.coverUrl, cover_color: colorForTitle(found.r.title) }}
                width={76}
                height={112}
              />
              <View style={{ flex: 1, gap: 4, justifyContent: 'center' }}>
                <Display style={{ fontSize: 20 }}>{found.r.title}</Display>
                <T style={{ fontSize: 12, color: C.muted2 }}>{[found.r.author, found.r.publisher].filter(Boolean).join(' · ')}</T>
                {found.r.pageCount ? <T style={{ fontSize: 11, color: C.muted }}>{`> ${found.r.pageCount} sayfa`}</T> : null}
              </View>
            </View>
            <SectionLabel>SAHİP</SectionLabel>
            <OwnerPicker value={owner} onChange={setOwner} />
            <PrimaryButton label={adding ? 'EKLENİYOR…' : 'KİTAPLIĞA EKLE'} onPress={confirmFound} disabled={adding} />
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <GhostButton
                style={{ flex: 1 }}
                label="BAŞKA TARA"
                onPress={() => {
                  setFound(null);
                  setManual('');
                  lock.current = false;
                }}
              />
              <GhostButton style={{ flex: 1 }} label="DÜZENLEYEREK EKLE" onPress={editFound} />
            </View>
          </>
        ) : null}
      </Sheet>
    </SafeAreaView>
  );
}
