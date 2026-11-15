import { router, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';

import { DateField, plusDays, plusMonths, todayNoon } from '@/components/date-picker';
import { BackBar, Chip, Display, Field, PrimaryButton, Screen, T } from '@/components/ui';
import { getBook, lendBook, recentBorrowers } from '@/lib/db';
import type { BookRow } from '@/lib/types';
import { C } from '@/theme';

export default function Lend() {
  const db = useSQLiteContext();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [book, setBook] = useState<BookRow | null>(null);
  const [people, setPeople] = useState<string[]>([]);
  const [person, setPerson] = useState('');
  const [due, setDue] = useState<Date | null>(null);
  const [note, setNote] = useState('');

  useEffect(() => {
    getBook(db, Number(id)).then(setBook);
    recentBorrowers(db).then(setPeople);
  }, [db, id]);

  const save = async () => {
    if (!book) return;
    if (!person.trim()) return Alert.alert('Kime verdin?', 'Kişinin adını yaz.');
    const dueIso = due ? due.toISOString() : null;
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
          <DateField
            label="İade tarihi (isteğe bağlı)"
            value={due}
            onChange={setDue}
            placeholder="seçilmedi"
            clearable
            max={null}
            min={todayNoon()}
            quick={[
              { label: '+1 HAFTA', date: plusDays(todayNoon(), 7) },
              { label: '+2 HAFTA', date: plusDays(todayNoon(), 14) },
              { label: '+1 AY', date: plusMonths(todayNoon(), 1) },
              { label: '+3 AY', date: plusMonths(todayNoon(), 3) },
            ]}
          />
          <Field label="Not" value={note} onChangeText={setNote} placeholder="örn. tatile götürecek" />
          <PrimaryButton label="KAYDET" onPress={save} style={{ marginTop: 6 }} />
          <T style={{ fontSize: 10, color: C.muted, textAlign: 'center' }}>{'> geri gelince detayda "GERİ ALDIM" de.'}</T>
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}
