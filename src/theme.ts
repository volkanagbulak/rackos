import type { Owner, Status } from './lib/types';

export const C = {
  bg: '#0B0D12',
  card: '#11151D',
  rail: '#0E1219',
  nav: '#0B0E15',
  line: '#232B38',
  line2: '#2E3848',
  text: '#F1F4F8',
  text2: '#DCE3EC',
  muted: '#7C8899',
  muted2: '#9AA6B6',
  navOff: '#5D6F88',
  cyan: '#22E5FF',
  red: '#A90432',
  redText: '#FF5A7A',
  yellow: '#FDB912',
  mint: '#3DDC97',
  orange: '#FF8A5B',
  gray: '#8FA3BF',
  dark: '#07080D',
  idle: '#3A4556',
  white: '#FFFFFF',
} as const;

export const F = {
  mono: 'JetBrainsMono_400Regular',
  monoMed: 'JetBrainsMono_500Medium',
  monoBold: 'JetBrainsMono_700Bold',
  monoX: 'JetBrainsMono_800ExtraBold',
  display: 'ChakraPetch_700Bold',
  displaySemi: 'ChakraPetch_600SemiBold',
} as const;

export const STATUS: Record<Status, { label: string; bg: string; fg: string }> = {
  okunacak: { label: 'OKUNACAK', bg: C.gray, fg: C.dark },
  okunuyor: { label: 'OKUNUYOR', bg: C.red, fg: C.white },
  okundu: { label: 'OKUNDU', bg: C.yellow, fg: C.dark },
  yarim: { label: 'YARIM KALDI', bg: C.orange, fg: C.dark },
};

export const LOAN_BADGE = { label: 'ÖDÜNÇTE', bg: C.mint, fg: C.dark };

export const STATUS_ORDER: Status[] = ['okunacak', 'okunuyor', 'okundu', 'yarim'];

export const OWNER: Record<Owner, { label: string; color: string }> = {
  volkan: { label: 'VOLKAN', color: C.cyan },
  kubra: { label: 'KÜBRA', color: C.orange },
};

export const OWNER_ORDER: Owner[] = ['volkan', 'kubra'];
