import { useState } from 'react';
import { Pressable, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { Chamfer, GhostButton, GlitchTitle, PrimaryButton, SectionLabel, Sheet, T } from '@/components/ui';
import { C, F } from '@/theme';

// Shared date picker (RACK//OS · LOOP//OS · MASS//OS). Dates are handled at local noon.

const MONTHS = ['OCAK', 'ŞUBAT', 'MART', 'NİSAN', 'MAYIS', 'HAZİRAN', 'TEMMUZ', 'AĞUSTOS', 'EYLÜL', 'EKİM', 'KASIM', 'ARALIK'];
const DAYS_LONG = ['PAZARTESİ', 'SALI', 'ÇARŞAMBA', 'PERŞEMBE', 'CUMA', 'CUMARTESİ', 'PAZAR'];
const DAYS_SHORT = ['PZT', 'SAL', 'ÇAR', 'PER', 'CUM', 'CMT', 'PAZ'];

const pad = (n: number) => String(n).padStart(2, '0');
export const noon = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12);
export const todayNoon = () => noon(new Date());
export const plusDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, 12);
export const plusMonths = (d: Date, n: number) => {
  const last = new Date(d.getFullYear(), d.getMonth() + n + 1, 0).getDate();
  return new Date(d.getFullYear(), d.getMonth() + n, Math.min(d.getDate(), last), 12);
};
/** "2026-11-15" — used for marks */
export const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
/** "15.11.2026" */
export const fmtTr = (d: Date | null) => (d ? `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()}` : '');
const weekday = (d: Date) => (d.getDay() + 6) % 7; // Monday = 0
const sameDay = (a: Date | null, b: Date | null) => !!a && !!b && ymd(a) === ymd(b);
const dayDiff = (a: Date, b: Date) => Math.round((noon(a).getTime() - noon(b).getTime()) / 86400000);

function relative(d: Date): string {
  const n = dayDiff(d, todayNoon());
  if (n === 0) return 'bugün';
  if (n === -1) return 'dün';
  if (n === 1) return 'yarın';
  return n < 0 ? `${-n} gün önce` : `${n} gün sonra`;
}

export type QuickPick = { label: string; date: Date };

type PickerProps = {
  visible: boolean;
  onClose: () => void;
  value: Date | null;
  onPick: (d: Date | null) => void;
  /** Days after this are disabled. Default: today. Pass null for no limit. */
  max?: Date | null;
  min?: Date | null;
  /** Shows TEMİZLE (sets null) instead of İPTAL. */
  clearable?: boolean;
  quick?: QuickPick[];
  /** Days that have a record, as ymd() keys; shown with a dot. */
  marks?: Set<string>;
};

export function DatePickerSheet(props: PickerProps) {
  return (
    <Sheet visible={props.visible} onClose={props.onClose}>
      {props.visible ? <PickerBody key={props.value ? ymd(props.value) : 'none'} {...props} /> : null}
    </Sheet>
  );
}

function PickerBody({ onClose, value, onPick, max: maxProp, min = null, clearable, quick, marks }: PickerProps) {
  const today = todayNoon();
  const max = maxProp === undefined ? today : maxProp;
  const [sel, setSel] = useState<Date | null>(value ? noon(value) : null);
  const [month, setMonth] = useState(() => {
    const base = value ?? (max && today > max ? max : today);
    return new Date(base.getFullYear(), base.getMonth(), 1, 12);
  });

  const disabled = (d: Date) => (max !== null && d > max) || (min !== null && d < noon(min));
  const first = weekday(month);
  const daysIn = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const cells: (Date | null)[] = [...Array(first).fill(null)];
  for (let i = 1; i <= daysIn; i++) cells.push(new Date(month.getFullYear(), month.getMonth(), i, 12));
  while (cells.length % 7) cells.push(null);
  const rows = Array.from({ length: cells.length / 7 }, (_, r) => cells.slice(r * 7, r * 7 + 7));

  const go = (n: number) => setMonth(new Date(month.getFullYear(), month.getMonth() + n, 1, 12));
  const nextOff = max !== null && new Date(month.getFullYear(), month.getMonth() + 1, 1, 12) > max;
  const prevOff = min !== null && new Date(month.getFullYear(), month.getMonth(), 0, 12) < noon(min);
  const pick = (d: Date) => {
    setSel(d);
    if (d.getMonth() !== month.getMonth() || d.getFullYear() !== month.getFullYear()) setMonth(new Date(d.getFullYear(), d.getMonth(), 1, 12));
  };

  const arrow = (label: string, n: number, off: boolean) => (
    <Pressable onPress={() => go(n)} disabled={off} accessibilityLabel={n < 0 ? 'Önceki ay' : 'Sonraki ay'} style={{ opacity: off ? 0.3 : 1 }}>
      <Chamfer border={C.line2} bg={C.card} cut={6} style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center' }}>
        <T style={{ fontSize: 18, color: C.cyan }}>{label}</T>
      </Chamfer>
    </Pressable>
  );

  return (
    <>
      <View style={{ gap: 4 }}>
        <SectionLabel>TARİH SEÇ</SectionLabel>
        <GlitchTitle size={24}>{sel ? `${sel.getDate()} ${MONTHS[sel.getMonth()]} ${sel.getFullYear()}` : 'TARİH YOK'}</GlitchTitle>
        <T style={{ fontSize: 11, color: C.muted }}>{sel ? `${DAYS_LONG[weekday(sel)]} · ${relative(sel)}` : 'bir gün seç'}</T>
      </View>

      {quick?.length ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {quick.map((q) => {
            const on = sameDay(sel, q.date);
            const off = disabled(q.date);
            return (
              <Pressable
                key={q.label}
                disabled={off}
                onPress={() => pick(noon(q.date))}
                style={{ height: 34, paddingHorizontal: 12, justifyContent: 'center', borderWidth: 1, borderColor: on ? C.cyan : C.line2, backgroundColor: on ? 'rgba(34,229,255,0.1)' : C.card, opacity: off ? 0.35 : 1 }}>
                <T style={{ fontFamily: F.monoBold, fontSize: 11, color: on ? C.cyan : C.muted2 }}>{q.label}</T>
              </Pressable>
            );
          })}
        </View>
      ) : null}

      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        {arrow('‹', -1, prevOff)}
        <T style={{ fontFamily: F.monoX, fontSize: 14, color: C.text, letterSpacing: 1 }}>{`${MONTHS[month.getMonth()]} ${month.getFullYear()}`}</T>
        {arrow('›', 1, nextOff)}
      </View>

      <View style={{ gap: 4 }}>
        <View style={{ flexDirection: 'row', gap: 4 }}>
          {DAYS_SHORT.map((d) => (
            <T key={d} style={{ flex: 1, textAlign: 'center', fontFamily: F.monoBold, fontSize: 10, color: C.muted }}>
              {d}
            </T>
          ))}
        </View>
        {rows.map((row, r) => (
          <View key={r} style={{ flexDirection: 'row', gap: 4 }}>
            {row.map((d, i) => {
              if (!d) return <View key={i} style={{ flex: 1, height: 40 }} />;
              const isSel = sameDay(d, sel);
              const isToday = sameDay(d, today);
              const off = disabled(d);
              const marked = marks?.has(ymd(d));
              return (
                <Pressable
                  key={i}
                  disabled={off}
                  onPress={() => pick(d)}
                  accessibilityLabel={`${d.getDate()} ${MONTHS[d.getMonth()]}`}
                  style={{
                    flex: 1,
                    height: 40,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: isSel ? C.red : 'transparent',
                    borderWidth: 1,
                    borderColor: isToday && !isSel ? C.cyan : 'transparent',
                  }}>
                  <T style={{ fontFamily: isSel || isToday ? F.monoX : F.monoMed, fontSize: 14, color: isSel ? C.white : off ? C.idle : C.text2 }}>{d.getDate()}</T>
                  {marked ? <View style={{ position: 'absolute', bottom: 5, width: 4, height: 4, backgroundColor: isSel ? C.white : C.cyan }} /> : null}
                </Pressable>
              );
            })}
          </View>
        ))}
      </View>

      <View style={{ flexDirection: 'row', gap: 10 }}>
        <GhostButton
          label={clearable ? 'TEMİZLE' : 'İPTAL'}
          style={{ flex: 1 }}
          onPress={() => {
            if (clearable) onPick(null);
            onClose();
          }}
        />
        <PrimaryButton
          label="SEÇ"
          style={{ flex: 1.6 }}
          disabled={!sel}
          onPress={() => {
            onPick(sel);
            onClose();
          }}
        />
      </View>
    </>
  );
}

/** Field-looking button that opens the picker. */
export function DateField({
  label,
  value,
  onChange,
  placeholder = 'tarih seç',
  ...picker
}: { label?: string; value: Date | null; onChange: (d: Date | null) => void; placeholder?: string } & Omit<PickerProps, 'visible' | 'onClose' | 'value' | 'onPick'>) {
  const [open, setOpen] = useState(false);
  return (
    <View style={{ gap: 4, flex: 1 }}>
      {label ? <T style={{ fontSize: 11, color: C.muted }}>{label}</T> : null}
      <Pressable onPress={() => setOpen(true)} accessibilityRole="button" accessibilityLabel={label ?? 'Tarih seç'}>
        <Chamfer border={open ? C.cyan : C.line2} bg={C.bg} cut={8} style={{ height: 46, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <T style={{ fontSize: 15, color: value ? C.text : C.muted }}>{value ? fmtTr(value) : placeholder}</T>
          <IconCalendar color={open ? C.cyan : C.muted} />
        </Chamfer>
      </Pressable>
      <DatePickerSheet visible={open} onClose={() => setOpen(false)} value={value} onPick={onChange} {...picker} />
    </View>
  );
}

export function IconCalendar({ color = C.muted, size = 18 }: { color?: string; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d="M4 6h16v14H4zM4 10h16M8 3v4M16 3v4" stroke={color} strokeWidth={2} fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}
