import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { FlatList, Pressable, View } from 'react-native';

import { BottomNav, Chamfer, Screen, SysHeader, T } from '@/components/ui';
import { allQuotes } from '@/lib/db';
import { fmtShort } from '@/lib/format';
import type { Quote } from '@/lib/types';
import { C, F } from '@/theme';

type Row = Quote & { title: string; author: string | null };

export default function Quotes() {
  const db = useSQLiteContext();
  const [rows, setRows] = useState<Row[]>([]);

  useFocusEffect(
    useCallback(() => {
      allQuotes(db).then(setRows);
    }, [db]),
  );

  return (
    <Screen>
      <FlatList
        data={rows}
        keyExtractor={(r) => String(r.id)}
        ListHeaderComponent={
          <View style={{ marginBottom: 6 }}>
            <SysHeader sys={`ALINTI_ARŞİVİ · ${rows.length}`} title="ALINTILAR" />
          </View>
        }
        ItemSeparatorComponent={() => <View style={{ height: 12 }} />}
        contentContainerStyle={{ paddingBottom: 24 }}
        renderItem={({ item }) => (
          <Pressable onPress={() => router.push(`/kitap/${item.book_id}`)} style={{ paddingHorizontal: 16 }}>
            <Chamfer style={{ padding: 14, gap: 10 }}>
              <View style={{ borderLeftWidth: 2, borderLeftColor: C.red, paddingLeft: 10 }}>
                <T style={{ fontSize: 14, lineHeight: 21, color: C.text }}>{item.text}</T>
              </View>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
                <T style={{ fontFamily: F.monoBold, fontSize: 11, color: C.cyan, flexShrink: 1 }} numberOfLines={1}>
                  {`> ${item.title}${item.page ? ` · s. ${item.page}` : ''}`}
                </T>
                <T style={{ fontSize: 10, color: C.muted }}>{fmtShort(item.created_at)}</T>
              </View>
            </Chamfer>
          </Pressable>
        )}
        ListEmptyComponent={
          <T style={{ color: C.muted, padding: 24, textAlign: 'center' }}>
            {'> henüz alıntı yok.\n> kitap detayındaki "ALINTILAR · + EKLE" ile başla.'}
          </T>
        }
      />
      <BottomNav active="alinti" />
    </Screen>
  );
}
