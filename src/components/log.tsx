import { View } from 'react-native';

import { fmtShort } from '@/lib/format';
import type { Activity, Status } from '@/lib/types';
import { C, F, STATUS } from '@/theme';

import { T } from './ui';

function describe(a: Activity): { tag: string; bg: string; fg: string; text: string } {
  const title = a.book_title ?? '—';
  switch (a.kind) {
    case 'page':
      return { tag: `+${a.value} S`, bg: C.red, fg: C.white, text: title };
    case 'status': {
      const s = STATUS[(a.value as Status) ?? 'okunacak'] ?? STATUS.okunacak;
      const tag = a.value === 'okunuyor' ? 'BAŞLADI' : a.value === 'yarim' ? 'YARIM' : s.label;
      return { tag, bg: s.bg, fg: s.fg, text: title };
    }
    case 'loan':
      return { tag: 'ÖDÜNÇ', bg: C.mint, fg: C.dark, text: `${title} → ${a.value ?? ''}` };
    case 'return':
      return { tag: 'İADE', bg: C.mint, fg: C.dark, text: `${title} ← ${a.value ?? ''}` };
    default:
      return { tag: 'EKLENDİ', bg: C.cyan, fg: C.dark, text: title };
  }
}

export function LogLine({ a }: { a: Activity }) {
  const d = describe(a);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 4 }}>
      <T style={{ fontSize: 11, color: C.muted }}>{fmtShort(a.created_at)}</T>
      <View style={{ backgroundColor: d.bg, paddingHorizontal: 5, paddingVertical: 1 }}>
        <T style={{ fontFamily: F.monoX, fontSize: 9, color: d.fg }}>{d.tag}</T>
      </View>
      <T style={{ fontSize: 11, color: C.text, flex: 1 }} numberOfLines={1}>
        {d.text}
      </T>
    </View>
  );
}
