import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useMemo, useState } from 'react';
import { FlatList, Pressable, TextInput, View } from 'react-native';

import { Cover, StatusBadge } from '@/components/book';
import { Badge, Chamfer, Chip, Display, IconSearch, Screen, SectionLabel, T } from '@/components/ui';
import { listBooks } from '@/lib/db';
import { lowerTr, matches } from '@/lib/format';
import type { BookRow } from '@/lib/types';
import { C, F, LOAN_BADGE } from '@/theme';

type Sort = 'yeni' | 'baslik' | 'yazar';

export default function Search() {
  const db = useSQLiteContext();
  const [books, setBooks] = useState<BookRow[]>([]);
  const [q, setQ] = useState('');
  const [sort, setSort] = useState<Sort>('yeni');

  useFocusEffect(
    useCallback(() => {
      listBooks(db).then(setBooks);
    }, [db]),
  );

  const results = useMemo(() => {
    const term = q.trim();
    const digits = term.replace(/[^0-9Xx]/g, '');
    const list = term
      ? books.filter(
          (b) =>
            matches(b.title, term) ||
            matches(b.author, term) ||
            matches(b.publisher, term) ||
            (digits.length >= 4 && !!b.isbn?.includes(digits)),
        )
      : books;
    const cmp = (a?: string | null, b?: string | null) => lowerTr(a ?? '').localeCompare(lowerTr(b ?? ''), 'tr');
    if (sort === 'baslik') return [...list].sort((a, b) => cmp(a.title, b.title));
    if (sort === 'yazar') return [...list].sort((a, b) => cmp(a.author, b.author));
    return list;
  }, [books, q, sort]);

  return (
    <Screen>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 20, paddingTop: 16, paddingBottom: 8 }}>
        <Chamfer border={C.cyan} bg="rgba(34,229,255,0.05)" cut={8} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, height: 48 }}>
          <IconSearch color={C.cyan} />
          <TextInput
            autoFocus
            value={q}
            onChangeText={setQ}
            placeholder="başlık, yazar, yayınevi, ISBN"
            placeholderTextColor={C.muted}
            style={{ flex: 1, color: C.text, fontFamily: F.mono, fontSize: 15 }}
            accessibilityLabel="Kitap ara"
          />
        </Chamfer>
        <Pressable onPress={() => router.back()} hitSlop={8}>
          <T style={{ fontFamily: F.monoBold, fontSize: 12, color: C.muted2 }}>İPTAL</T>
        </Pressable>
      </View>

      <View style={{ paddingHorizontal: 20, gap: 10, marginBottom: 6 }}>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Chip label="SON EKLENEN" active={sort === 'yeni'} onPress={() => setSort('yeni')} />
          <Chip label="BAŞLIK A–Z" active={sort === 'baslik'} onPress={() => setSort('baslik')} />
          <Chip label="YAZAR" active={sort === 'yazar'} onPress={() => setSort('yazar')} />
        </View>
        <SectionLabel color={C.muted}>{`${results.length} SONUÇ`}</SectionLabel>
      </View>

      <FlatList
        data={results}
        keyExtractor={(b) => String(b.id)}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 40 }}
        renderItem={({ item }) => (
          <Pressable
            onPress={() => router.push(`/kitap/${item.id}`)}
            style={{ flexDirection: 'row', gap: 12, alignItems: 'center', paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: C.line }}>
            <Cover book={item} width={40} height={60} />
            <View style={{ flex: 1, gap: 3 }}>
              <Display style={{ fontSize: 16 }} numberOfLines={1}>
                {item.title}
              </Display>
              <T style={{ fontSize: 11, color: C.muted2 }} numberOfLines={1}>
                {[item.author, item.publisher].filter(Boolean).join(' · ')}
              </T>
            </View>
            <View style={{ gap: 4, alignItems: 'flex-end' }}>
              <StatusBadge status={item.status} />
              {item.loan_person ? <Badge {...LOAN_BADGE} /> : null}
            </View>
          </Pressable>
        )}
      />
    </Screen>
  );
}
