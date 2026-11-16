import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { Alert } from '@/components/notice';
import { BottomNav, Chamfer, Field, PrimaryButton, Screen, SectionLabel, Segments, Sheet, SysHeader, T } from '@/components/ui';
import { addShelf, deleteShelf, listBooksInShelf, listShelves, renameShelf } from '@/lib/db';
import { terminalName, upperTr } from '@/lib/format';
import type { BookRow, Shelf } from '@/lib/types';
import { C, F } from '@/theme';

const MAX_SPINES = 8;

function ledColor(b: BookRow): string {
  if (b.loan_person) return C.mint;
  if (b.status === 'okunuyor') return C.red;
  if (b.status === 'okundu') return C.yellow;
  if (b.status === 'yarim') return C.orange;
  return C.idle;
}

/** Spine heights vary like a real shelf, but stay stable per book. */
const spineHeight = (b: BookRow) => 92 + ((b.id * 37 + (b.page_count ?? 0)) % 18);

function Spine({ book }: { book: BookRow }) {
  const led = ledColor(book);
  const lit = led !== C.idle;
  return (
    <View style={{ width: 30, height: spineHeight(book), alignItems: 'center', gap: 4 }}>
      <View
        style={{
          width: 8,
          height: 4,
          backgroundColor: led,
          shadowColor: led,
          shadowOpacity: lit ? 0.9 : 0,
          shadowRadius: 6,
          elevation: lit ? 4 : 0,
        }}
      />
      <View
        style={{
          flex: 1,
          width: 30,
          backgroundColor: book.cover_color,
          borderWidth: 1,
          borderColor: C.line2,
          opacity: book.loan_person ? 0.45 : 1,
          alignItems: 'center',
          justifyContent: 'center',
          overflow: 'hidden',
        }}>
        {/* Rotated title, reading bottom to top like a real spine. */}
        <T
          numberOfLines={1}
          style={{
            width: spineHeight(book) - 16,
            transform: [{ rotate: '-90deg' }],
            fontFamily: F.monoBold,
            fontSize: 9,
            color: '#E9EEF5',
            textAlign: 'center',
          }}>
          {upperTr(book.title)}
        </T>
      </View>
    </View>
  );
}

function Rack({ index, shelf, books, onLong }: { index: number; shelf: Shelf; books: BookRow[]; onLong: () => void }) {
  const read = books.filter((b) => b.status === 'okundu').length;
  const pct = books.length ? read / books.length : 0;
  const more = books.length - MAX_SPINES;
  return (
    <Pressable
      onPress={() => router.replace({ pathname: '/', params: { raf: String(shelf.id) } })}
      onLongPress={onLong}
      style={({ pressed }) => ({ opacity: pressed ? 0.8 : 1 })}>
      <Chamfer border={C.line2} cut={12} style={{ flexDirection: 'row', overflow: 'hidden' }}>
        <View style={{ width: 26, backgroundColor: C.rail, borderRightWidth: 1, borderRightColor: C.line2, alignItems: 'center', justifyContent: 'space-between', paddingVertical: 12 }}>
          <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: C.line2 }} />
          <T style={{ fontFamily: F.monoX, fontSize: 9, color: C.cyan, transform: [{ rotate: '-90deg' }], width: 70, textAlign: 'center' }}>
            {`RACK-${String(index + 1).padStart(2, '0')}`}
          </T>
          <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: C.line2 }} />
        </View>
        <View style={{ flex: 1, padding: 12, gap: 10 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
            <T style={{ fontFamily: F.monoBold, fontSize: 12, color: C.cyan, flexShrink: 1 }} numberOfLines={1}>
              {`> ${terminalName(shelf.name)}`}
            </T>
            <T style={{ fontSize: 10, color: C.muted }}>{`${books.length} SLOT`}</T>
          </View>
          <View style={{ flexDirection: 'row', gap: 4, alignItems: 'flex-end', minHeight: 110, paddingBottom: 6, borderBottomWidth: 2, borderBottomColor: C.line2 }}>
            {books.length === 0 ? (
              <T style={{ fontSize: 11, color: C.muted, alignSelf: 'center' }}>{'> boş raf'}</T>
            ) : (
              books.slice(0, MAX_SPINES).map((b) => <Spine key={b.id} book={b} />)
            )}
            {more > 0 ? (
              <View style={{ width: 30, height: 96, gap: 4, alignItems: 'center' }}>
                <View style={{ width: 8, height: 4, backgroundColor: C.idle }} />
                <View style={{ flex: 1, width: 30, borderWidth: 1, borderStyle: 'dashed', borderColor: C.line2, alignItems: 'center', justifyContent: 'center' }}>
                  <T style={{ fontSize: 10, color: C.muted2 }}>{`+${more}`}</T>
                </View>
              </View>
            ) : null}
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <View style={{ flex: 1, height: 5 }}>
              <Segments total={12} filled={Math.round(pct * 12)} color={C.yellow} height={5} />
            </View>
            <T style={{ fontFamily: F.monoBold, fontSize: 10, color: C.yellow }}>{`%${Math.round(pct * 100)} OKUNDU`}</T>
          </View>
        </View>
      </Chamfer>
    </Pressable>
  );
}

export default function Shelves() {
  const db = useSQLiteContext();
  const [shelves, setShelves] = useState<Shelf[]>([]);
  const [books, setBooks] = useState<Record<number, BookRow[]>>({});
  const [sheet, setSheet] = useState<{ mode: 'new' } | { mode: 'rename'; shelf: Shelf } | null>(null);
  const [name, setName] = useState('');

  const load = useCallback(async () => {
    const s = await listShelves(db);
    const entries = await Promise.all(s.map(async (x) => [x.id, await listBooksInShelf(db, x.id)] as const));
    setShelves(s);
    setBooks(Object.fromEntries(entries));
  }, [db]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const totalBooks = new Set(Object.values(books).flat().map((b) => b.id)).size;

  const legend: [string, string][] = [
    ['OKUNUYOR', C.red],
    ['OKUNDU', C.yellow],
    ['ÖDÜNÇ', C.mint],
    ['SIRADA', C.idle],
  ];

  const manage = (shelf: Shelf) =>
    Alert.alert(shelf.name, undefined, [
      { text: 'Vazgeç', style: 'cancel' },
      {
        text: 'Yeniden adlandır',
        onPress: () => {
          setName(shelf.name);
          setSheet({ mode: 'rename', shelf });
        },
      },
      {
        text: 'Rafı sil',
        style: 'destructive',
        onPress: async () => {
          await deleteShelf(db, shelf.id);
          await load();
        },
      },
    ]);

  return (
    <Screen>
      <ScrollView contentContainerStyle={{ paddingBottom: 24 }}>
        <SysHeader
          sys="RAF_DİZİNİ"
          title="RAFLAR"
          sysRight={<T style={{ fontSize: 11, color: C.yellow }}>{`● ${shelves.length} RACK · ${totalBooks} KİTAP`}</T>}
          right={
            <Pressable
              onPress={() => {
                setName('');
                setSheet({ mode: 'new' });
              }}>
              <Chamfer border={C.red} bg={C.red} cut={8} style={{ height: 42, paddingHorizontal: 12, justifyContent: 'center' }}>
                <T style={{ fontFamily: F.monoX, fontSize: 11, color: C.white }}>+ YENİ RACK</T>
              </Chamfer>
            </Pressable>
          }
        />
        <View style={{ flexDirection: 'row', gap: 12, paddingHorizontal: 20, marginBottom: 10 }}>
          {legend.map(([t, c]) => (
            <View key={t} style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <View style={{ width: 8, height: 4, backgroundColor: c }} />
              <T style={{ fontSize: 9, color: C.muted2 }}>{t}</T>
            </View>
          ))}
        </View>

        <View style={{ paddingHorizontal: 16, gap: 12 }}>
          {shelves.length === 0 ? (
            <T style={{ color: C.muted, padding: 16, textAlign: 'center' }}>
              {'> henüz raf yok.\n> "+ YENİ RACK" ile oluştur, kitap detayından kitap ekle.'}
            </T>
          ) : (
            shelves.map((s, i) => <Rack key={s.id} index={i} shelf={s} books={books[s.id] ?? []} onLong={() => manage(s)} />)
          )}
          {shelves.length ? <T style={{ fontSize: 10, color: C.muted }}>{'> rafa basılı tut: yeniden adlandır / sil'}</T> : null}
        </View>
      </ScrollView>
      <BottomNav active="raf" />

      <Sheet visible={!!sheet} onClose={() => setSheet(null)}>
        <SectionLabel>{sheet?.mode === 'rename' ? 'RAFI YENİDEN ADLANDIR' : 'YENİ RACK'}</SectionLabel>
        <Field value={name} onChangeText={setName} placeholder="örn. Bilimkurgu" autoFocus />
        <PrimaryButton
          label="KAYDET"
          onPress={async () => {
            if (!name.trim() || !sheet) return;
            if (sheet.mode === 'rename') await renameShelf(db, sheet.shelf.id, name);
            else await addShelf(db, name);
            setSheet(null);
            await load();
          }}
        />
      </Sheet>
    </Screen>
  );
}
