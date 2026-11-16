import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useMemo, useState } from 'react';
import { FlatList, Pressable, View } from 'react-native';

import { BookCard } from '@/components/book';
import { LogLine } from '@/components/log';
import { CloudChip, RestoreOffer } from '@/components/cloud';
import { BottomNav, Hud, IconButton, IconSearch, IconX, Screen, SysHeader, T } from '@/components/ui';
import { listBooks, listBooksInShelf, listShelves, recentActivity } from '@/lib/db';
import { terminalName } from '@/lib/format';
import type { Activity, BookRow, Owner } from '@/lib/types';
import { C, F, OWNER, OWNER_ORDER } from '@/theme';

type Tab = 'tumu' | 'okunacak' | 'okundu' | 'odunc';
const TABS: { key: Tab; label: string }[] = [
  { key: 'tumu', label: 'TÜMÜ' },
  { key: 'okunacak', label: 'OKUNACAK' },
  { key: 'okundu', label: 'OKUNDU' },
  { key: 'odunc', label: 'ÖDÜNÇ' },
];

export default function Library() {
  const db = useSQLiteContext();
  const params = useLocalSearchParams<{ raf?: string }>();
  const shelfId = params.raf ? Number(params.raf) : null;
  const [books, setBooks] = useState<BookRow[]>([]);
  const [log, setLog] = useState<Activity[]>([]);
  const [shelfName, setShelfName] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>('tumu');
  const [owner, setOwner] = useState<Owner | null>(null);

  const load = useCallback(
    async (alive: () => boolean = () => true) => {
      const [b, a, shelves] = await Promise.all([
        shelfId ? listBooksInShelf(db, shelfId) : listBooks(db),
        recentActivity(db, 3),
        shelfId ? listShelves(db) : Promise.resolve([]),
      ]);
      if (!alive()) return;
      setBooks(b);
      setLog(a);
      setShelfName(shelfId ? (shelves.find((s) => s.id === shelfId)?.name ?? null) : null);
    },
    [db, shelfId],
  );

  useFocusEffect(
    useCallback(() => {
      let alive = true;
      load(() => alive);
      return () => {
        alive = false;
      };
    }, [load]),
  );

  const shown = useMemo(() => {
    const filtered = books.filter((b) => {
      if (owner && b.owner !== owner) return false;
      if (tab === 'okunacak') return b.status === 'okunacak';
      if (tab === 'okundu') return b.status === 'okundu';
      if (tab === 'odunc') return !!b.loan_person;
      return true;
    });
    // Books being read first, then newest.
    return [...filtered].sort((a, b) => Number(b.status === 'okunuyor') - Number(a.status === 'okunuyor'));
  }, [books, tab, owner]);

  const active = books.filter((b) => b.status === 'okunuyor').length;
  const out = books.filter((b) => b.loan_person).length;

  const header = (
    <View>
      <SysHeader
        sys="RACK//OS v1.0"
        title="KİTAPLIĞIM"
        sysRight={<CloudChip />}
        right={
          <IconButton label="Ara" onPress={() => router.push('/arama')}>
            <IconSearch />
          </IconButton>
        }
      />
      <T style={{ fontSize: 11, color: C.gray, paddingHorizontal: 20, marginTop: -4, marginBottom: 12 }}>
        {`${books.length} KAYIT · ${active} AKTİF · ${out} DIŞARIDA`}
      </T>
      <RestoreOffer onRestored={() => load()} />

      <Hud style={{ marginHorizontal: 16, marginBottom: 14 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 }}>
          <T style={{ fontFamily: F.monoBold, fontSize: 10, color: C.cyan }}>{'> SİSTEM_GÜNLÜĞÜ'}</T>
          <Pressable onPress={() => router.replace('/istatistik')} hitSlop={8}>
            <T style={{ fontSize: 10, color: C.muted }}>TÜMÜ ›</T>
          </Pressable>
        </View>
        {log.length ? (
          log.map((a) => <LogLine key={a.id} a={a} />)
        ) : (
          <T style={{ fontSize: 11, color: C.muted, paddingVertical: 4 }}>henüz kayıt yok</T>
        )}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingTop: 4 }}>
          <T style={{ fontSize: 11, color: C.cyan }}>{'>'}</T>
          <View style={{ width: 7, height: 12, backgroundColor: C.cyan }} />
        </View>
      </Hud>

      {shelfName ? (
        <Pressable
          onPress={() => router.setParams({ raf: undefined })}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginHorizontal: 20, marginBottom: 10 }}>
          <T style={{ fontFamily: F.monoBold, fontSize: 11, color: C.cyan }}>{`> RAF: ${terminalName(shelfName)}`}</T>
          <IconX size={14} color={C.muted} />
        </Pressable>
      ) : null}

      <View style={{ flexDirection: 'row', gap: 6, paddingHorizontal: 16, marginBottom: 10 }}>
        {[null, ...OWNER_ORDER].map((k) => {
          const on = k === owner;
          const color = k ? OWNER[k].color : C.text;
          const count = k ? books.filter((b) => b.owner === k).length : books.length;
          return (
            <Pressable
              key={k ?? 'all'}
              onPress={() => setOwner(k)}
              style={{ paddingHorizontal: 10, paddingVertical: 6, borderWidth: 1, borderColor: on ? color : C.line2, backgroundColor: on ? `${color}14` : 'transparent' }}>
              <T style={{ fontFamily: F.monoBold, fontSize: 11, color: on ? color : C.muted }}>{`${k ? OWNER[k].label : 'TÜMÜ'} ${count}`}</T>
            </Pressable>
          );
        })}
      </View>

      <View style={{ flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: C.line, marginBottom: 16 }}>
        {TABS.map((t) => {
          const on = t.key === tab;
          return (
            <Pressable
              key={t.key}
              onPress={() => setTab(t.key)}
              style={{ flex: 1, alignItems: 'center', paddingVertical: 12, borderBottomWidth: 2, borderBottomColor: on ? C.cyan : 'transparent' }}>
              <T style={{ fontFamily: F.monoBold, fontSize: 11, color: on ? C.text : C.muted }}>{on ? `[${t.label}]` : t.label}</T>
            </Pressable>
          );
        })}
      </View>
    </View>
  );

  return (
    <Screen>
      <FlatList
        data={shown}
        keyExtractor={(b) => String(b.id)}
        ListHeaderComponent={header}
        renderItem={({ item }) => (
          <View style={{ paddingHorizontal: 16 }}>
            <BookCard book={item} />
          </View>
        )}
        ItemSeparatorComponent={() => <View style={{ height: 12 }} />}
        ListEmptyComponent={
          <View style={{ padding: 32, alignItems: 'center', gap: 8 }}>
            <T style={{ color: C.muted, textAlign: 'center' }}>
              {books.length ? '> bu filtrede kayıt yok' : '> kitaplık boş.\n> aşağıdaki kırmızı butonla ilk kitabını tara.'}
            </T>
          </View>
        }
        contentContainerStyle={{ paddingBottom: 24 }}
      />
      <BottomNav active="lib" />
    </Screen>
  );
}
