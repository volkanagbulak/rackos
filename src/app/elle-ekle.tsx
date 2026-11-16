import { router, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';

import { Alert, notify } from '@/components/notice';
import { Cover, OwnerPicker, StatusPicker } from '@/components/book';
import { CoverSheet } from '@/components/cover-sheet';
import { BackBar, Field, GlitchTitle, IconCam, KeyboardScroll, PrimaryButton, Screen, SectionLabel, T } from '@/components/ui';
import { deleteCover } from '@/lib/covers';
import { addBook, lastOwner, rememberOwner } from '@/lib/db';
import { colorForTitle } from '@/lib/format';
import { normalizeIsbn } from '@/lib/isbn';
import type { Owner, Status } from '@/lib/types';
import { C, F } from '@/theme';

export default function ManualAdd() {
  const db = useSQLiteContext();
  // found=1 comes from the scanner's "edit before adding": fields are prefilled from the lookup.
  const params = useLocalSearchParams<{
    isbn?: string;
    found?: string;
    title?: string;
    author?: string;
    publisher?: string;
    pages?: string;
    owner?: Owner;
    cover?: string;
    coverSource?: string;
  }>();
  const found = params.found === '1';
  const [title, setTitle] = useState(params.title ?? '');
  const [author, setAuthor] = useState(params.author ?? '');
  const [publisher, setPublisher] = useState(params.publisher ?? '');
  const [isbn, setIsbn] = useState(params.isbn ?? '');
  const [pages, setPages] = useState(params.pages ?? '');
  const [status, setStatus] = useState<Status>('okunacak');
  const [owner, setOwner] = useState<Owner>(params.owner === 'kubra' ? 'kubra' : 'volkan');
  const [cover, setCover] = useState<string | null>(params.cover || null);
  const [coverSource, setCoverSource] = useState<string | null>(params.coverSource || null);
  const [color, setColor] = useState<string | null>(null);
  const [sheet, setSheet] = useState(false);
  const [saving, setSaving] = useState(false);

  const effectiveColor = color ?? colorForTitle(title || '?');

  useEffect(() => {
    if (params.owner) return;
    let alive = true;
    lastOwner(db).then((o) => alive && setOwner(o));
    return () => {
      alive = false;
    };
  }, [db, params.owner]);

  const save = async () => {
    if (!title.trim()) {
      Alert.alert('Başlık gerekli', 'En azından kitabın adını yaz.');
      return;
    }
    const cleanIsbn = isbn.trim() ? normalizeIsbn(isbn) : null;
    if (isbn.trim() && !cleanIsbn) {
      Alert.alert('Geçersiz ISBN', 'ISBN hatalı görünüyor. Boş bırakabilir ya da düzeltebilirsin.');
      return;
    }
    setSaving(true);
    try {
      const id = await addBook(db, {
        isbn: cleanIsbn,
        title,
        author,
        publisher,
        page_count: pages ? Number(pages) || null : null,
        cover_uri: cover,
        cover_source: coverSource,
        cover_color: effectiveColor,
        status,
        owner,
      });
      await rememberOwner(db, owner);
      notify.ok('KAYIT_TAMAM', `${title} kitaplığa eklendi`);
      router.replace(`/kitap/${id}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Screen>
      <>
        <BackBar />
        <KeyboardScroll contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 40, gap: 14 }} keyboardShouldPersistTaps="handled">
          <GlitchTitle size={24}>YENİ_KAYIT</GlitchTitle>
          {params.isbn && !found ? (
            <View style={{ borderWidth: 1, borderStyle: 'dashed', borderColor: C.line2, padding: 10 }}>
              <T style={{ fontSize: 11, color: C.muted2 }}>{`> ISBN ${params.isbn} bulunamadı. Bilgileri gir, kayıt yine oluşsun.`}</T>
            </View>
          ) : null}

          <View style={{ flexDirection: 'row', gap: 14 }}>
            <Pressable onPress={() => setSheet(true)} accessibilityLabel="Kapak ekle">
              {cover ? (
                <Cover book={{ title: title || '?', author, cover_uri: cover, cover_color: effectiveColor }} width={96} height={140} />
              ) : (
                <View
                  style={{
                    width: 96,
                    height: 140,
                    borderWidth: 1,
                    borderStyle: 'dashed',
                    borderColor: C.cyan,
                    backgroundColor: 'rgba(34,229,255,0.04)',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 8,
                  }}>
                  <IconCam color={C.cyan} />
                  <T style={{ fontFamily: F.monoBold, fontSize: 10, color: C.cyan }}>KAPAK EKLE</T>
                </View>
              )}
            </Pressable>
            <View style={{ flex: 1, gap: 10 }}>
              <Field label="Başlık *" value={title} onChangeText={setTitle} autoFocus={!params.isbn && !found} />
              <Field label="Yazar" value={author} onChangeText={setAuthor} />
            </View>
          </View>

          <Field label="Yayınevi" value={publisher} onChangeText={setPublisher} placeholder="örn. YKY" />
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Field label="ISBN" value={isbn} onChangeText={setIsbn} keyboardType="number-pad" />
            <Field label="Sayfa" value={pages} onChangeText={(t) => setPages(t.replace(/\D/g, ''))} keyboardType="number-pad" placeholder="örn. 160" />
          </View>

          <SectionLabel>SAHİP</SectionLabel>
          <OwnerPicker value={owner} onChange={setOwner} />

          <SectionLabel>DURUM</SectionLabel>
          <StatusPicker value={status} onChange={setStatus} />

          <PrimaryButton label="KİTAPLIĞA EKLE" onPress={save} disabled={saving} style={{ marginTop: 10 }} />
        </KeyboardScroll>
      </>

      <CoverSheet
        visible={sheet}
        onClose={() => setSheet(false)}
        isbn={normalizeIsbn(isbn)}
        hasCover={!!cover}
        color={effectiveColor}
        onCover={(uri, source) => {
          deleteCover(cover);
          setCover(uri);
          setCoverSource(source);
        }}
        onColor={setColor}
      />
    </Screen>
  );
}
