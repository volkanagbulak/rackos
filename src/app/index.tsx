import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useMemo, useRef, useState } from 'react';
import { FlatList, Pressable, ScrollView, View } from 'react-native';

import { BookCard } from '@/components/book';
import { LogLine } from '@/components/log';
import { CloudChip, RestoreOffer } from '@/components/cloud';
import { BottomNav, Hud, IconButton, IconSearch, IconX, Screen, SysHeader, T } from '@/components/ui';
import { listBooks, listBooksInShelf, listShelves, recentActivity } from '@/lib/db';
import { terminalName } from '@/lib/format';
import type { Activity, BookRow, Owner } from '@/lib/types';
import { C, F, OWNER, OWNER_ORDER } from '@/theme';

type Tab = 'tumu' | 'okunacak' | 'yarim' | 'okundu' | 'odunc';
const TABS: { key: Tab; label: string }[] = [
  { key: 'tumu', label: 'TÜMÜ' },
  { key: 'okunacak', label: 'OKUNACAK' },
  { key: 'yarim', label: 'YARIM' },
  { key: 'okundu', label: 'OKUNDU' },
  { key: 'odunc', label: 'ÖDÜNÇ' },
];

const PAGE_SIZE = 20;

function inTab(b: BookRow, tab: Tab): boolean {
  if (tab === 'okunacak') return b.status === 'okunacak';
  if (tab === 'yarim') return b.status === 'yarim';
  if (tab === 'okundu') return b.status === 'okundu';
  if (tab === 'odunc') return !!b.loan_person;
  return true;
}

export default function Library() {
  const db = useSQLiteContext();
  const params = useLocalSearchParams<{ raf?: string }>();
  const shelfId = params.raf ? Number(params.raf) : null;
  const [books, setBooks] = useState<BookRow[]>([]);
  const [log, setLog] = useState<Activity[]>([]);
  const [shelfName, setShelfName] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>('tumu');
  const [owner, setOwner] = useState<Owner | null>(null);
  // Page belongs to a filter; a different tab, owner or shelf starts from page 1.
  const [paging, setPaging] = useState({ key: '', page: 0 });
  const listRef = useRef<FlatList<BookRow>>(null);
  const tabsY = useRef(0);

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

  const ownerBooks = useMemo(() => (owner ? books.filter((b) => b.owner === owner) : books), [books, owner]);

  const counts = useMemo(() => {
    const c = {} as Record<Tab, number>;
    for (const t of TABS) c[t.key] = ownerBooks.filter((b) => inTab(b, t.key)).length;
    return c;
  }, [ownerBooks]);

  const shown = useMemo(() => {
    const filtered = ownerBooks.filter((b) => inTab(b, tab));
    // Books being read first, then newest.
    return [...filtered].sort((a, b) => Number(b.status === 'okunuyor') - Number(a.status === 'okunuyor'));
  }, [ownerBooks, tab]);

  const pages = Math.max(1, Math.ceil(shown.length / PAGE_SIZE));
  const filterKey = `${tab}|${owner ?? ''}|${shelfId ?? ''}`;
  const current = paging.key === filterKey ? Math.min(paging.page, pages - 1) : 0;
  const pageItems = shown.slice(current * PAGE_SIZE, (current + 1) * PAGE_SIZE);

  const goTo = (p: number) => {
    setPaging({ key: filterKey, page: Math.max(0, Math.min(p, pages - 1)) });
    // Land on the tabs, so the first book of the new page is right below them.
    listRef.current?.scrollToOffset({ offset: tabsY.current, animated: false });
  };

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

      <View
        onLayout={(e) => (tabsY.current = e.nativeEvent.layout.y)}
        style={{ borderBottomWidth: 1, borderBottomColor: C.line, marginBottom: 16 }}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 8 }}>
          {TABS.map((t) => {
            const on = t.key === tab;
            return (
              <Pressable
                key={t.key}
                onPress={() => setTab(t.key)}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 12, borderBottomWidth: 2, borderBottomColor: on ? C.cyan : 'transparent' }}>
                <T style={{ fontFamily: F.monoBold, fontSize: 11, color: on ? C.text : C.muted }}>{on ? `[${t.label}]` : t.label}</T>
                <T style={{ fontFamily: F.monoBold, fontSize: 11, color: on ? C.cyan : C.muted }}>{`[${counts[t.key]}]`}</T>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>
    </View>
  );

  const footer =
    pages > 1 ? (
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingTop: 20 }}>
        <PagerButton label="‹ ÖNCEKİ" disabled={current === 0} onPress={() => goTo(current - 1)} />
        <T style={{ fontFamily: F.monoBold, fontSize: 12, color: C.text }}>
          {`SAYFA ${current + 1}`}
          <T style={{ fontSize: 12, color: C.muted }}>{` / ${pages}`}</T>
        </T>
        <PagerButton label="SONRAKİ ›" disabled={current >= pages - 1} onPress={() => goTo(current + 1)} />
      </View>
    ) : undefined;

  return (
    <Screen>
      <FlatList
        ref={listRef}
        data={pageItems}
        keyExtractor={(b) => String(b.id)}
        ListHeaderComponent={header}
        ListFooterComponent={footer}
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

function PagerButton({ label, disabled, onPress }: { label: string; disabled: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      hitSlop={8}
      style={{ paddingHorizontal: 12, paddingVertical: 8, borderWidth: 1, borderColor: disabled ? C.line : C.cyan, opacity: disabled ? 0.4 : 1 }}>
      <T style={{ fontFamily: F.monoBold, fontSize: 11, color: disabled ? C.muted : C.cyan }}>{label}</T>
    </Pressable>
  );
}
