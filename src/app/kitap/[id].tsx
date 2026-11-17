import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { Pressable, View } from 'react-native';

import { Alert } from '@/components/notice';
import { Cover, OwnerTag, StatusPicker } from '@/components/book';
import { CoverSheet } from '@/components/cover-sheet';
import { DatePickerSheet, plusDays, plusMonths, todayNoon } from '@/components/date-picker';
import {
  BackBar,
  Chamfer,
  Chip,
  Display,
  Field,
  IconButton,
  IconCam,
  IconTrash,
  IconUsers,
  KeyboardScroll,
  PrimaryButton,
  Screen,
  SectionLabel,
  Segments,
  Sheet,
  T,
} from '@/components/ui';
import { deleteCover } from '@/lib/covers';
import {
  type BookPatch,
  addQuote,
  addShelf,
  deleteBook,
  deleteQuote,
  getBook,
  listShelves,
  quotesOfBook,
  returnBook,
  setPage,
  setStatus,
  shelvesOfBook,
  toggleShelf,
  updateBook,
} from '@/lib/db';
import { QuoteShareSheet, type StoryQuote } from '@/components/quote-story';
import { fmtDate, fmtShort, recNo, terminalName, upperTr } from '@/lib/format';
import { normalizeIsbn } from '@/lib/isbn';
import type { BookRow, Mood, Quote, Shelf } from '@/lib/types';
import { C, F } from '@/theme';

const MOODS: { key: Mood; label: string; emoji: string }[] = [
  { key: 'huzur', label: 'HUZUR', emoji: '😌' },
  { key: 'huzun', label: 'HÜZÜN', emoji: '😢' },
  { key: 'carpici', label: 'ÇARPICI', emoji: '🤩' },
  { key: 'gergin', label: 'GERGİN', emoji: '😰' },
  { key: 'ask', label: 'AŞK', emoji: '😍' },
];

type TextKey = 'title' | 'author' | 'publisher' | 'isbn' | 'page_count';
const FIELD_LABEL: Record<TextKey, string> = {
  title: 'Başlık',
  author: 'Yazar',
  publisher: 'Yayınevi',
  isbn: 'ISBN',
  page_count: 'Sayfa',
};

type Editor =
  | { kind: 'field'; key: TextKey }
  | { kind: 'date'; key: 'started_at' | 'finished_at' }
  | { kind: 'notes' }
  | { kind: 'quote' }
  | { kind: 'shelves' }
  | { kind: 'cover' };

export default function BookDetail() {
  const db = useSQLiteContext();
  const { id } = useLocalSearchParams<{ id: string }>();
  const bookId = Number(id);
  const [book, setBook] = useState<BookRow | null>(null);
  const [shelves, setShelves] = useState<Shelf[]>([]);
  const [allShelves, setAllShelves] = useState<Shelf[]>([]);
  const [quotes, setQuotes] = useState<Quote[]>([]);
  const [share, setShare] = useState<StoryQuote | null>(null);
  const [page, setPageInput] = useState('');
  const [editor, setEditor] = useState<Editor | null>(null);
  const [draft, setDraft] = useState('');
  const [draft2, setDraft2] = useState('');

  const load = useCallback(async () => {
    const [b, s, all, q] = await Promise.all([
      getBook(db, bookId),
      shelvesOfBook(db, bookId),
      listShelves(db),
      quotesOfBook(db, bookId),
    ]);
    setBook(b);
    setShelves(s);
    setAllShelves(all);
    setQuotes(q);
  }, [db, bookId]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  if (!book) return <Screen>{null}</Screen>;

  const patch = async (p: BookPatch) => {
    await updateBook(db, book.id, p);
    await load();
  };

  const open = (e: Editor) => {
    setDraft('');
    setDraft2('');
    if (e.kind === 'field') setDraft(String(book[e.key] ?? ''));
    if (e.kind === 'date') setDraft(fmtDate(book[e.key]));
    if (e.kind === 'notes') setDraft(book.notes ?? '');
    setEditor(e);
  };

  const saveField = async (key: TextKey) => {
    const v = draft.trim();
    if (key === 'title' && !v) return Alert.alert('Başlık boş olamaz');
    if (key === 'page_count') await patch({ page_count: v ? Number(v.replace(/\D/g, '')) || null : null });
    else if (key === 'isbn') {
      const n = v ? normalizeIsbn(v) : null;
      if (v && !n) return Alert.alert('Geçersiz ISBN');
      await patch({ isbn: n });
    } else await patch({ [key]: v || null });
    setEditor(null);
  };

  const confirmDelete = () =>
    Alert.alert('Kitabı sil', `"${book.title}" ve alıntıları silinsin mi?`, [
      { text: 'Vazgeç', style: 'cancel' },
      {
        text: 'Sil',
        style: 'destructive',
        onPress: async () => {
          deleteCover(book.cover_uri);
          await deleteBook(db, book.id);
          router.back();
        },
      },
    ]);

  const pct = book.page_count ? book.current_page / book.page_count : 0;
  const showProgress = book.status !== 'okundu';

  return (
    <Screen>
      <BackBar
        title={recNo(book.id)}
        right={
          <IconButton label="Kitabı sil" onPress={confirmDelete}>
            <IconTrash />
          </IconButton>
        }
      />
      <KeyboardScroll contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 48, gap: 16 }} keyboardShouldPersistTaps="handled">
        {/* cover + title */}
        <View style={{ alignItems: 'center', gap: 6 }}>
          <Pressable onPress={() => setEditor({ kind: 'cover' })} accessibilityLabel="Kapağı değiştir">
            <Cover book={book} width={140} height={208} borderColor={C.red} />
            <Chamfer border={C.red} bg={C.red} cut={8} style={{ position: 'absolute', right: -10, bottom: -10, width: 40, height: 40, alignItems: 'center', justifyContent: 'center' }}>
              <IconCam />
            </Chamfer>
          </Pressable>
          <Display style={{ fontSize: 24, color: C.white, textAlign: 'center', marginTop: 14 }}>{book.title}</Display>
          <T style={{ fontSize: 12, color: C.muted2, textAlign: 'center' }}>{[book.author, book.publisher].filter(Boolean).join(' · ')}</T>
          <Pressable
            onPress={() => patch({ owner: book.owner === 'kubra' ? 'volkan' : 'kubra' })}
            accessibilityLabel="Kitabın sahibini değiştir"
            hitSlop={8}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 }}>
            <T style={{ fontSize: 10, color: C.muted }}>SAHİP</T>
            <OwnerTag owner={book.owner} size={11} />
            <T style={{ fontSize: 11, color: C.muted }}>⇄</T>
          </Pressable>
        </View>

        <View style={{ gap: 8 }}>
          <SectionLabel>DURUM</SectionLabel>
          <StatusPicker
            value={book.status}
            onChange={async (s) => {
              await setStatus(db, book, s);
              await load();
            }}
          />
        </View>

        {showProgress ? (
          <Chamfer border={book.status === 'okunuyor' ? C.red : C.line} style={{ padding: 14, gap: 10 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
              <Display style={{ fontSize: 15 }}>Kaçıncı sayfadasın?</Display>
              <T style={{ fontFamily: F.monoBold, fontSize: 12, color: C.red }}>
                {book.page_count ? `${book.current_page}/${book.page_count}` : `s. ${book.current_page}`}
              </T>
            </View>
            {book.page_count ? (
              <View style={{ height: 6 }}>
                <Segments total={10} filled={Math.round(pct * 10)} color={C.red} />
              </View>
            ) : (
              <T style={{ fontSize: 10, color: C.muted }}>{'> toplam sayfa girilirse ilerleme çubuğu çıkar'}</T>
            )}
            <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-end' }}>
              <Field value={page} onChangeText={(t) => setPageInput(t.replace(/\D/g, ''))} keyboardType="number-pad" placeholder="sayfa no" />
              <Pressable
                onPress={async () => {
                  if (!page) return;
                  await setPage(db, book, Number(page));
                  setPageInput('');
                  await load();
                }}>
                <Chamfer border={C.red} bg={C.red} cut={8} style={{ height: 46, paddingHorizontal: 16, justifyContent: 'center' }}>
                  <T style={{ fontFamily: F.monoX, fontSize: 12, color: C.white }}>KAYDET</T>
                </Chamfer>
              </Pressable>
            </View>
          </Chamfer>
        ) : null}

        {book.loan_person ? (
          <Chamfer border={C.mint} style={{ padding: 12, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View style={{ width: 36, height: 36, borderWidth: 1, borderColor: C.mint, alignItems: 'center', justifyContent: 'center' }}>
              <IconUsers />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <T style={{ fontFamily: F.monoBold, fontSize: 12, color: C.mint }}>{`ÖDÜNÇTE: ${upperTr(book.loan_person)}`}</T>
              <T style={{ fontSize: 11, color: C.muted2 }}>{`> ${fmtShort(book.loan_lent_at)} tarihinden beri`}</T>
            </View>
            <Pressable
              onPress={async () => {
                await returnBook(db, book);
                await load();
              }}
              style={{ borderWidth: 1, borderColor: C.mint, paddingHorizontal: 10, paddingVertical: 8 }}>
              <T style={{ fontFamily: F.monoX, fontSize: 10, color: C.mint }}>GERİ ALDIM</T>
            </Pressable>
          </Chamfer>
        ) : (
          <Pressable onPress={() => router.push(`/odunc/${book.id}`)}>
            <Chamfer style={{ padding: 12, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <View style={{ width: 36, height: 36, borderWidth: 1, borderColor: C.mint, alignItems: 'center', justifyContent: 'center' }}>
                <IconUsers />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <Display style={{ fontSize: 15 }}>Ödünç ver</Display>
                <T style={{ fontSize: 11, color: C.muted2 }}>Kitabı birine verdiysen kaydet</T>
              </View>
              <T style={{ color: C.muted }}>›</T>
            </Chamfer>
          </Pressable>
        )}

        {/* info */}
        <View style={{ gap: 8 }}>
          <SectionLabel>KİTAP BİLGİLERİ</SectionLabel>
          <Chamfer>
            {(Object.keys(FIELD_LABEL) as TextKey[]).map((k, i, arr) => (
              <Pressable
                key={k}
                onPress={() => open({ kind: 'field', key: k })}
                style={{
                  flexDirection: 'row',
                  justifyContent: 'space-between',
                  gap: 12,
                  paddingHorizontal: 14,
                  paddingVertical: 13,
                  borderBottomWidth: i < arr.length - 1 ? 1 : 0,
                  borderBottomColor: C.line,
                }}>
                <T style={{ fontSize: 12, color: C.muted }}>{FIELD_LABEL[k]}</T>
                <T style={{ fontSize: 13, color: book[k] ? C.text : C.muted, flexShrink: 1, textAlign: 'right' }} numberOfLines={1}>
                  {book[k] ? String(book[k]) : '-- ekle --'}
                </T>
              </Pressable>
            ))}
          </Chamfer>
        </View>

        <View style={{ gap: 8 }}>
          <SectionLabel>TARİHLER</SectionLabel>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            {(['started_at', 'finished_at'] as const).map((k) => (
              <Pressable key={k} style={{ flex: 1 }} onPress={() => open({ kind: 'date', key: k })}>
                <Chamfer style={{ padding: 12, gap: 4 }}>
                  <T style={{ fontSize: 10, color: C.muted }}>{k === 'started_at' ? 'BAŞLADIM' : 'BİTİRDİM'}</T>
                  <T style={{ fontSize: 14, fontFamily: book[k] ? F.monoBold : F.mono, color: book[k] ? C.text : C.muted }}>
                    {book[k] ? fmtDate(book[k]) : '-- seç --'}
                  </T>
                </Chamfer>
              </Pressable>
            ))}
          </View>
        </View>

        <View style={{ gap: 8 }}>
          <SectionLabel>RAFLAR</SectionLabel>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {shelves.map((s) => (
              <Pressable
                key={s.id}
                onPress={() => router.replace({ pathname: '/', params: { raf: String(s.id) } })}
                style={{ height: 32, paddingHorizontal: 10, borderWidth: 1, borderColor: C.cyan, justifyContent: 'center' }}>
                <T style={{ fontFamily: F.monoBold, fontSize: 11, color: C.cyan }}>{`#${terminalName(s.name).toLocaleLowerCase('tr-TR')}`}</T>
              </Pressable>
            ))}
            <Pressable
              onPress={() => open({ kind: 'shelves' })}
              style={{ height: 32, paddingHorizontal: 10, borderWidth: 1, borderStyle: 'dashed', borderColor: C.line2, justifyContent: 'center' }}>
              <T style={{ fontSize: 11, color: C.muted2 }}>+ RAFA EKLE</T>
            </Pressable>
          </View>
        </View>

        <View style={{ gap: 8 }}>
          <SectionLabel>NASIL HİSSETTİRDİ?</SectionLabel>
          <View style={{ flexDirection: 'row', gap: 6 }}>
            {MOODS.map((m) => {
              const on = book.mood === m.key;
              return (
                <Pressable
                  key={m.key}
                  onPress={() => patch({ mood: on ? null : m.key })}
                  style={{
                    flex: 1,
                    height: 64,
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 4,
                    borderWidth: 1,
                    borderColor: on ? C.cyan : C.line2,
                    backgroundColor: on ? 'rgba(34,229,255,0.08)' : C.card,
                  }}>
                  <T style={{ fontSize: 20 }}>{m.emoji}</T>
                  <T style={{ fontSize: 9, fontFamily: on ? F.monoX : F.monoBold, color: on ? C.cyan : C.muted2 }}>{m.label}</T>
                </Pressable>
              );
            })}
          </View>
        </View>

        <View style={{ gap: 8 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <SectionLabel>{`ALINTILAR · ${quotes.length}`}</SectionLabel>
            <Pressable onPress={() => open({ kind: 'quote' })} hitSlop={8}>
              <T style={{ fontFamily: F.monoX, fontSize: 12, color: C.redText }}>+ EKLE</T>
            </Pressable>
          </View>
          {quotes.length === 0 ? (
            <T style={{ fontSize: 11, color: C.muted }}>{'> henüz alıntı yok'}</T>
          ) : (
            quotes.map((q) => (
              <Pressable
                key={q.id}
                onLongPress={() =>
                  Alert.alert('Alıntıyı sil', undefined, [
                    { text: 'Vazgeç', style: 'cancel' },
                    {
                      text: 'Sil',
                      style: 'destructive',
                      onPress: async () => {
                        await deleteQuote(db, q.id);
                        await load();
                      },
                    },
                  ])
                }>
                <Chamfer style={{ padding: 14 }}>
                  <View style={{ borderLeftWidth: 2, borderLeftColor: C.red, paddingLeft: 10, gap: 6 }}>
                    <T style={{ fontSize: 13, lineHeight: 20, color: C.text }}>{q.text}</T>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                      <T style={{ fontSize: 10, color: C.muted }}>{q.page ? `s. ${q.page}` : ''}</T>
                      <Pressable onPress={() => setShare({ ...q, title: book.title, author: book.author })} hitSlop={10}>
                        <T style={{ fontFamily: F.monoX, fontSize: 11, color: C.redText }}>PAYLAŞ</T>
                      </Pressable>
                    </View>
                  </View>
                </Chamfer>
              </Pressable>
            ))
          )}
        </View>

        <View style={{ gap: 8 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <SectionLabel>NOTLAR</SectionLabel>
            <Pressable onPress={() => open({ kind: 'notes' })} hitSlop={8}>
              <T style={{ fontFamily: F.monoX, fontSize: 12, color: C.redText }}>DÜZENLE</T>
            </Pressable>
          </View>
          <Pressable onPress={() => open({ kind: 'notes' })}>
            <Chamfer style={{ padding: 14 }}>
              <T style={{ fontSize: 13, lineHeight: 20, color: book.notes ? C.muted2 : C.muted }}>
                {book.notes || 'Bu kitap için henüz not yok. Dokun ve ekle.'}
              </T>
            </Chamfer>
          </Pressable>
        </View>
      </KeyboardScroll>

      {/* ---------- editors ---------- */}
      <CoverSheet
        visible={editor?.kind === 'cover'}
        onClose={() => setEditor(null)}
        isbn={book.isbn}
        hasCover={!!book.cover_uri}
        color={book.cover_color}
        onCover={async (uri, source) => {
          deleteCover(book.cover_uri);
          await patch({ cover_uri: uri, cover_source: source });
        }}
        onColor={(c) => patch({ cover_color: c })}
      />

      <Sheet visible={editor?.kind === 'field'} onClose={() => setEditor(null)}>
        {editor?.kind === 'field' ? (
          <>
            <SectionLabel>{upperTr(FIELD_LABEL[editor.key])}</SectionLabel>
            <Field
              value={draft}
              onChangeText={setDraft}
              autoFocus
              keyboardType={editor.key === 'isbn' || editor.key === 'page_count' ? 'number-pad' : 'default'}
            />
            <PrimaryButton label="KAYDET" onPress={() => saveField(editor.key)} />
          </>
        ) : null}
      </Sheet>

      <DatePickerSheet
        visible={editor?.kind === 'date'}
        onClose={() => setEditor(null)}
        value={editor?.kind === 'date' && book[editor.key] ? new Date(book[editor.key] as string) : null}
        clearable
        min={editor?.kind === 'date' && editor.key === 'finished_at' && book.started_at ? new Date(book.started_at) : null}
        quick={[
          { label: 'BUGÜN', date: todayNoon() },
          { label: 'DÜN', date: plusDays(todayNoon(), -1) },
          { label: '1 HAFTA ÖNCE', date: plusDays(todayNoon(), -7) },
          { label: '1 AY ÖNCE', date: plusMonths(todayNoon(), -1) },
        ]}
        onPick={(d) => {
          if (editor?.kind === 'date') patch({ [editor.key]: d ? d.toISOString() : null });
        }}
      />

      <Sheet visible={editor?.kind === 'notes'} onClose={() => setEditor(null)}>
        <SectionLabel>NOTLAR</SectionLabel>
        <Field value={draft} onChangeText={setDraft} multiline autoFocus style={{ height: 160, textAlignVertical: 'top', paddingTop: 12 }} />
        <PrimaryButton
          label="KAYDET"
          onPress={async () => {
            await patch({ notes: draft.trim() || null });
            setEditor(null);
          }}
        />
      </Sheet>

      <Sheet visible={editor?.kind === 'quote'} onClose={() => setEditor(null)}>
        <SectionLabel>YENİ ALINTI</SectionLabel>
        <Field value={draft} onChangeText={setDraft} multiline autoFocus placeholder="beğendiğin cümle" style={{ height: 130, textAlignVertical: 'top', paddingTop: 12 }} />
        <Field label="Sayfa (isteğe bağlı)" value={draft2} onChangeText={(t) => setDraft2(t.replace(/\D/g, ''))} keyboardType="number-pad" />
        <PrimaryButton
          label="EKLE"
          onPress={async () => {
            if (!draft.trim()) return;
            await addQuote(db, book.id, draft, draft2 ? Number(draft2) : null);
            setEditor(null);
            await load();
          }}
        />
      </Sheet>

      <Sheet visible={editor?.kind === 'shelves'} onClose={() => setEditor(null)}>
        <SectionLabel>RAFLAR</SectionLabel>
        {allShelves.length === 0 ? <T style={{ fontSize: 11, color: C.muted }}>{'> henüz raf yok, aşağıdan oluştur'}</T> : null}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {allShelves.map((s) => {
            const on = shelves.some((x) => x.id === s.id);
            return (
              <Chip
                key={s.id}
                label={terminalName(s.name)}
                active={on}
                onPress={async () => {
                  await toggleShelf(db, book.id, s.id, !on);
                  await load();
                }}
              />
            );
          })}
        </View>
        <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-end' }}>
          <Field label="Yeni raf" value={draft} onChangeText={setDraft} placeholder="örn. Bilimkurgu" />
          <Pressable
            onPress={async () => {
              if (!draft.trim()) return;
              const sid = await addShelf(db, draft);
              await toggleShelf(db, book.id, sid, true);
              setDraft('');
              await load();
            }}>
            <Chamfer border={C.red} bg={C.red} cut={8} style={{ height: 46, paddingHorizontal: 16, justifyContent: 'center' }}>
              <T style={{ fontFamily: F.monoX, fontSize: 12, color: C.white }}>+ EKLE</T>
            </Chamfer>
          </Pressable>
        </View>
      </Sheet>
      <QuoteShareSheet quote={share} onClose={() => setShare(null)} />
    </Screen>
  );
}
