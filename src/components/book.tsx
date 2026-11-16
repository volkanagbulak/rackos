import { Image } from 'expo-image';
import { router } from 'expo-router';
import { Pressable, View } from 'react-native';

import { fmtDate, fmtShort, recNo, upperTr } from '@/lib/format';
import type { Book, BookRow, Owner, Status } from '@/lib/types';
import { C, F, LOAN_BADGE, OWNER, OWNER_ORDER, STATUS, STATUS_ORDER } from '@/theme';

import { Badge, Chamfer, Display, Segments, T } from './ui';

/** The cover image, or a colored block with title and author when there is none. */
export function Cover({
  book,
  width,
  height,
  dim,
  borderColor = C.line2,
}: {
  book: Pick<Book, 'title' | 'author' | 'cover_uri' | 'cover_color'>;
  width: number;
  height: number;
  dim?: boolean;
  borderColor?: string;
}) {
  const big = width >= 90;
  return (
    <View
      style={{
        width,
        height,
        backgroundColor: book.cover_color,
        borderWidth: 1,
        borderColor,
        opacity: dim ? 0.55 : 1,
        overflow: 'hidden',
      }}>
      {book.cover_uri ? (
        <Image source={{ uri: book.cover_uri }} style={{ width: '100%', height: '100%' }} contentFit="cover" transition={150} />
      ) : (
        <View style={{ flex: 1, padding: big ? 10 : 4, justifyContent: 'space-between' }}>
          {big && book.author ? <Display style={{ fontSize: 10, color: '#E9EEF5', fontFamily: F.displaySemi }}>{book.author}</Display> : <View />}
          <Display numberOfLines={big ? 4 : 3} style={{ fontSize: big ? 15 : 8, color: '#F4EDE2' }}>
            {book.title}
          </Display>
        </View>
      )}
    </View>
  );
}

export function StatusBadge({ status, size }: { status: Status; size?: number }) {
  const s = STATUS[status];
  return <Badge label={s.label} bg={s.bg} fg={s.fg} size={size} />;
}

/** Library list card: chamfered frame, red border while being read. */
export function BookCard({ book }: { book: BookRow }) {
  const reading = book.status === 'okunuyor';
  const onLoan = !!book.loan_person;
  const pct = book.page_count ? book.current_page / book.page_count : 0;
  let line = '';
  if (book.status === 'okundu' && book.finished_at) line = `> tamamlandı ${fmtDate(book.finished_at)}`;
  else if (book.status === 'yarim') line = `> s. ${book.current_page}'de bırakıldı`;
  else if (book.status === 'okunacak') line = `> eklendi ${fmtDate(book.created_at)}`;
  if (onLoan) line = `> konum: ${upperTr(book.loan_person ?? '')} · ${fmtShort(book.loan_lent_at)}`;

  return (
    <Pressable onPress={() => router.push(`/kitap/${book.id}`)} style={({ pressed }) => ({ opacity: pressed ? 0.75 : 1 })}>
      <Chamfer border={reading ? C.red : C.line} style={{ padding: 14, flexDirection: 'row', gap: 12 }}>
        <Cover book={book} width={52} height={78} dim={onLoan} />
        <View style={{ flex: 1, gap: 3, minWidth: 0 }}>
          <T style={{ fontSize: 10, color: C.muted }} numberOfLines={1}>
            {recNo(book.id)}
            {book.publisher ? ` · ${upperTr(book.publisher)}` : ''}
          </T>
          <Display numberOfLines={2} style={{ paddingRight: 80 }}>
            {book.title}
          </Display>
          {book.author ? (
            <T style={{ fontSize: 12, color: C.muted2 }} numberOfLines={1}>
              {book.author}
            </T>
          ) : null}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 }}>
            {reading ? (
              <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Segments total={10} filled={Math.round(pct * 10)} color={C.red} />
                <T style={{ fontSize: 11, fontFamily: F.monoBold, color: C.red }}>
                  {book.page_count ? `${book.current_page}/${book.page_count}` : `s. ${book.current_page}`}
                </T>
              </View>
            ) : (
              <T style={{ flex: 1, fontSize: 11, color: C.muted }} numberOfLines={1}>
                {line}
              </T>
            )}
            <OwnerTag owner={book.owner} />
          </View>
        </View>
        <View style={{ position: 'absolute', right: 14, top: 12, gap: 4, alignItems: 'flex-end' }}>
          <StatusBadge status={book.status} />
          {onLoan ? <Badge {...LOAN_BADGE} /> : null}
        </View>
      </Chamfer>
    </Pressable>
  );
}

/** Four-way status picker in badge colors. */
export function StatusPicker({ value, onChange }: { value: Status; onChange: (s: Status) => void }) {
  return (
    <View style={{ flexDirection: 'row', gap: 6 }}>
      {STATUS_ORDER.map((s) => {
        const on = s === value;
        const st = STATUS[s];
        return (
          <Pressable
            key={s}
            onPress={() => onChange(s)}
            style={{
              flex: 1,
              height: 40,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: on ? st.bg : C.card,
              borderWidth: on ? 0 : 1,
              borderColor: C.line2,
            }}>
            <T style={{ fontSize: 10, fontFamily: on ? F.monoX : F.monoBold, color: on ? st.fg : C.muted2 }}>
              {s === 'yarim' ? 'YARIM' : st.label}
            </T>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Small outlined name tag in the owner's color. */
export function OwnerTag({ owner, size = 10 }: { owner: Owner; size?: number }) {
  const o = OWNER[owner] ?? OWNER.volkan;
  return (
    <View style={{ borderWidth: 1, borderColor: o.color, paddingHorizontal: 6, paddingVertical: 1 }}>
      <T style={{ fontSize: size, fontFamily: F.monoBold, color: o.color }}>{o.label}</T>
    </View>
  );
}

/** Two-way owner picker: Volkan / Kübra. */
export function OwnerPicker({ value, onChange }: { value: Owner; onChange: (o: Owner) => void }) {
  return (
    <View style={{ flexDirection: 'row', gap: 6 }}>
      {OWNER_ORDER.map((k) => {
        const on = k === value;
        const o = OWNER[k];
        return (
          <Pressable
            key={k}
            onPress={() => onChange(k)}
            accessibilityRole="radio"
            accessibilityState={{ selected: on }}
            style={{
              flex: 1,
              height: 40,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: on ? `${o.color}14` : C.card,
              borderWidth: 1,
              borderColor: on ? o.color : C.line2,
            }}>
            <T style={{ fontSize: 11, fontFamily: on ? F.monoX : F.monoBold, color: on ? o.color : C.muted2 }}>
              {`${on ? '●' : '○'} ${o.label}`}
            </T>
          </Pressable>
        );
      })}
    </View>
  );
}
