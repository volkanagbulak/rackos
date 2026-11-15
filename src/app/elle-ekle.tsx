import { router, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from 'react-native';

import { Cover, StatusPicker } from '@/components/book';
import { CoverSheet } from '@/components/cover-sheet';
import { BackBar, Field, GlitchTitle, IconCam, PrimaryButton, Screen, SectionLabel, T } from '@/components/ui';
import { deleteCover } from '@/lib/covers';
import { addBook } from '@/lib/db';
import { colorForTitle } from '@/lib/format';
import { normalizeIsbn } from '@/lib/isbn';
import type { Status } from '@/lib/types';
import { C, F } from '@/theme';

export default function ManualAdd() {
  const db = useSQLiteContext();
  const params = useLocalSearchParams<{ isbn?: string }>();
  const [title, setTitle] = useState('');
  const [author, setAuthor] = useState('');
  const [publisher, setPublisher] = useState('');
  const [isbn, setIsbn] = useState(params.isbn ?? '');
  const [pages, setPages] = useState('');
  const [status, setStatus] = useState<Status>('okunacak');
  const [cover, setCover] = useState<string | null>(null);
  const [coverSource, setCoverSource] = useState<string | null>(null);
  const [color, setColor] = useState<string | null>(null);
  const [sheet, setSheet] = useState(false);
  const [saving, setSaving] = useState(false);

  const effectiveColor = color ?? colorForTitle(title || '?');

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
      });
      router.replace(`/kitap/${id}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Screen>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <BackBar />
        <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 40, gap: 14 }} keyboardShouldPersistTaps="handled">
          <GlitchTitle size={24}>YENİ_KAYIT</GlitchTitle>
          {params.isbn ? (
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
              <Field label="Başlık *" value={title} onChangeText={setTitle} autoFocus={!params.isbn} />
              <Field label="Yazar" value={author} onChangeText={setAuthor} />
            </View>
          </View>

          <Field label="Yayınevi" value={publisher} onChangeText={setPublisher} placeholder="örn. YKY" />
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Field label="ISBN" value={isbn} onChangeText={setIsbn} keyboardType="number-pad" />
            <Field label="Sayfa" value={pages} onChangeText={(t) => setPages(t.replace(/\D/g, ''))} keyboardType="number-pad" placeholder="örn. 160" />
          </View>

          <SectionLabel>DURUM</SectionLabel>
          <StatusPicker value={status} onChange={setStatus} />

          <PrimaryButton label="KİTAPLIĞA EKLE" onPress={save} disabled={saving} style={{ marginTop: 10 }} />
        </ScrollView>
      </KeyboardAvoidingView>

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
