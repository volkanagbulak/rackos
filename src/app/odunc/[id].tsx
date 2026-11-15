import { router, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';

import { BackBar, Chip, Display, Field, PrimaryButton, Screen, T } from '@/components/ui';
import { getBook, lendBook, recentBorrowers } from '@/lib/db';
import { parseTrDate } from '@/lib/format';
import type { BookRow } from '@/lib/types';
import { C } from '@/theme';

export default function Lend() {
  const db = useSQLiteContext();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [book, setBook] = useState<BookRow | null>(null);
  const [people, setPeople] = useState<string[]>([]);
  const [person, setPerson] = useState('');
  const [due, setDue] = useState('');
  const [note, setNote] = useState('');

  useEffect(() => {
    getBook(db, Number(id)).then(setBook);
    recentBorrowers(db).then(setPeople);
  }, [db, id]);

  const save = async () => {
    if (!book) return;
    if (!person.trim()) return Alert.alert('Kime verdin?', 'Kişinin adını yaz.');
    const dueIso = due.trim() ? parseTrDate(due) : null;
    if (due.trim() && !dueIso) return Alert.alert('Tarih hatalı', 'gg.aa.yyyy şeklinde yaz ya da boş bırak.');
    await lendBook(db, book, person, dueIso, note);
    router.back();
  };

  return (
    <Screen glow={false}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <BackBar />
        <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 40, gap: 14 }} keyboardShouldPersistTaps="handled">
          <View style={{ gap: 4 }}>
            <T style={{ fontSize: 11, color: C.mint }}>{'// ÖDÜNÇ_KAYDI'}</T>
            <Display style={{ fontSize: 22, color: C.white }}>{book?.title ?? ''}</Display>
          </View>
          <Field label="Kime verdin? *" value={person} onChangeText={setPerson} autoFocus />
          {people.length ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
              <T style={{ fontSize: 11, color: C.muted }}>son:</T>
              {people.map((p) => (
                <Chip key={p} label={p} active={p === person} color={C.mint} onPress={() => setPerson(p)} />
              ))}
            </View>
          ) : null}
          <Field label="İade tarihi (isteğe bağlı)" value={due} onChangeText={setDue} placeholder="gg.aa.yyyy" keyboardType="numbers-and-punctuation" />
          <Field label="Not" value={note} onChangeText={setNote} placeholder="örn. tatile götürecek" />
          <PrimaryButton label="KAYDET" onPress={save} style={{ marginTop: 6 }} />
          <T style={{ fontSize: 10, color: C.muted, textAlign: 'center' }}>{'> geri gelince detayda "GERİ ALDIM" de.'}</T>
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}
