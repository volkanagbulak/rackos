import { getContentUriAsync } from 'expo-file-system/legacy';
import * as IntentLauncher from 'expo-intent-launcher';
import * as Sharing from 'expo-sharing';
import { type ComponentRef, useRef, useState } from 'react';
import { Modal, Pressable, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, Line, RadialGradient, Rect, Stop } from 'react-native-svg';
import { captureRef } from 'react-native-view-shot';

import { GhostButton, PrimaryButton, T } from '@/components/ui';
import { upperTr } from '@/lib/format';
import { C, F } from '@/theme';

/** Meta app "RACK OS"; Instagram only opens its story composer for a registered app id. */
const FB_APP_ID = '1878120520023581';
const FLAG_GRANT_READ_URI_PERMISSION = 1;

export type StoryQuote = { id: number; text: string; page: number | null; title: string; author: string | null };

// The card is laid out on a 360x640 grid (1080x1920 / 3) and captured at 1080x1920.
const W = 360;
const H = 640;

function quoteSize(len: number) {
  if (len > 420) return 11.5;
  if (len > 280) return 13;
  if (len > 160) return 15;
  return 18;
}

function Glitch({ children, size, font, style }: { children: string; size: number; font: string; style?: object }) {
  const base = { fontFamily: font, fontSize: size, lineHeight: size * 1.1 };
  return (
    <View style={style}>
      <Text style={[base, { color: C.red, position: 'absolute', left: 1, top: 1 }]}>{children}</Text>
      <Text style={[base, { color: C.cyan, position: 'absolute', left: -1, top: -1 }]}>{children}</Text>
      <Text style={[base, { color: C.white }]}>{children}</Text>
    </View>
  );
}

function Corner({ pos }: { pos: 'tl' | 'tr' | 'bl' | 'br' }) {
  const s = { position: 'absolute' as const, width: 20, height: 20, borderColor: C.cyan };
  const v = pos[0] === 't' ? { borderTopWidth: 3 } : { borderBottomWidth: 3 };
  const h = pos[1] === 'l' ? { borderLeftWidth: 3 } : { borderRightWidth: 3 };
  return <View style={[s, v, h, pos[0] === 't' ? { top: 0 } : { bottom: 0 }, pos[1] === 'l' ? { left: 0 } : { right: 0 }]} />;
}

/** The story image itself: quote, glitch quote marks, then book title, author and page. */
export function QuoteStoryCard({ q }: { q: StoryQuote }) {
  const qs = quoteSize(q.text.length);
  return (
    <View style={{ width: W, height: H, backgroundColor: C.bg, overflow: 'hidden' }}>
      <Svg width={W} height={H} style={{ position: 'absolute' }}>
        <Defs>
          <RadialGradient id="glow" cx="0" cy="0" r={W * 1.1} gradientUnits="userSpaceOnUse">
            <Stop offset="0" stopColor="#3A0A18" />
            <Stop offset="0.55" stopColor={C.bg} />
          </RadialGradient>
        </Defs>
        <Rect width={W} height={H} fill="url(#glow)" />
        {Array.from({ length: 13 }, (_, i) => (
          <Line key={`v${i}`} x1={i * 30} y1={0} x2={i * 30} y2={H} stroke={C.cyan} strokeOpacity={0.05} />
        ))}
        {Array.from({ length: 22 }, (_, i) => (
          <Line key={`h${i}`} x1={0} y1={i * 30} x2={W} y2={i * 30} stroke={C.cyan} strokeOpacity={0.05} />
        ))}
      </Svg>

      <View style={{ position: 'absolute', top: 48, left: 27, right: 27, flexDirection: 'row', justifyContent: 'space-between' }}>
        <Text style={{ fontFamily: F.mono, fontSize: 11, color: C.cyan }}>{'// RACK//OS'}</Text>
        <Text style={{ fontFamily: F.mono, fontSize: 10, color: C.muted }}>{`QUOTE//${String(q.id).padStart(4, '0')}`}</Text>
      </View>

      <View style={{ position: 'absolute', top: 120, bottom: 86, left: 20, right: 20 }}>
        <Corner pos="tl" />
        <Corner pos="tr" />
        <Corner pos="bl" />
        <Corner pos="br" />
        <View style={{ flex: 1, paddingHorizontal: 20, paddingTop: 28, paddingBottom: 24, justifyContent: 'center' }}>
          <Text style={{ fontFamily: F.monoBold, fontSize: 13, color: C.cyan, marginBottom: 6 }}>{'> ALINTI'}</Text>
          <Glitch size={90} font={F.display} style={{ height: 62, overflow: 'hidden' }}>“</Glitch>
          <Text style={{ fontFamily: F.mono, fontSize: qs, lineHeight: qs * 1.55, color: C.white }}>{q.text}</Text>
          <Glitch size={90} font={F.display} style={{ alignSelf: 'flex-end', height: 62, overflow: 'hidden', marginTop: 4 }}>
            ”
          </Glitch>
          <View style={{ width: 86, height: 3, backgroundColor: C.cyan, marginBottom: 12 }} />
          <Glitch size={20} font={F.display}>{upperTr(q.title)}</Glitch>
          {q.author ? <Text style={{ fontFamily: F.mono, fontSize: 11, color: C.cyan, marginTop: 6 }}>{q.author}</Text> : null}
          {q.page ? <Text style={{ fontFamily: F.mono, fontSize: 10, color: C.muted, marginTop: 4 }}>{`s. ${q.page}`}</Text> : null}
        </View>
      </View>

      <View style={{ position: 'absolute', bottom: 34, right: 27, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: C.mint }} />
        <Text style={{ fontFamily: F.mono, fontSize: 9, color: C.mint }}>RACK//OS</Text>
      </View>
    </View>
  );
}

/** Preview + share actions. Instagram opens straight in the story composer; anything else uses the share sheet. */
export function QuoteShareSheet({ quote, onClose }: { quote: StoryQuote | null; onClose: () => void }) {
  const ref = useRef<ComponentRef<typeof View>>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const scale = Math.min((width - 48) / W, (height - insets.top - insets.bottom - 190) / H);

  async function render() {
    return captureRef(ref, { format: 'png', quality: 1, width: 1080, height: 1920, result: 'tmpfile' });
  }

  async function toInstagram() {
    setBusy(true);
    setErr(null);
    try {
      const file = await render();
      const uri = await getContentUriAsync(file);
      await IntentLauncher.startActivityAsync('com.instagram.share.ADD_TO_STORY', {
        data: uri,
        type: 'image/png',
        flags: FLAG_GRANT_READ_URI_PERMISSION,
        packageName: 'com.instagram.android',
        extra: { source_application: FB_APP_ID },
      });
    } catch {
      setErr('Instagram açılamadı. DİĞER ile paylaş menüsünü dene.');
    } finally {
      setBusy(false);
    }
  }

  async function toOthers() {
    setBusy(true);
    setErr(null);
    try {
      const file = await render();
      await Sharing.shareAsync(file, { mimeType: 'image/png', dialogTitle: 'Alıntıyı paylaş' });
    } catch {
      setErr('Paylaşım açılamadı.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal visible={!!quote} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <View style={{ flex: 1, backgroundColor: 'rgba(4,5,8,0.92)', paddingTop: insets.top + 16, paddingBottom: insets.bottom + 16, alignItems: 'center', gap: 16 }}>
        <View style={{ width: W * scale, height: H * scale, borderWidth: 1, borderColor: C.line2 }}>
          {quote ? (
            <View style={{ transform: [{ scale }], transformOrigin: 'top left' }}>
              <View ref={ref} collapsable={false}>
                <QuoteStoryCard q={quote} />
              </View>
            </View>
          ) : null}
        </View>
        {err ? <T style={{ fontSize: 11, color: C.redText, paddingHorizontal: 24, textAlign: 'center' }}>{err}</T> : null}
        <View style={{ flexDirection: 'row', gap: 10, paddingHorizontal: 24, alignSelf: 'stretch' }}>
          <PrimaryButton label={busy ? '...' : 'INSTAGRAM HİKAYE'} disabled={busy} onPress={toInstagram} style={{ flex: 1 }} />
          <GhostButton label="DİĞER" disabled={busy} onPress={toOthers} style={{ flex: 0.6 }} />
        </View>
        <Pressable onPress={onClose} hitSlop={10}>
          <T style={{ fontFamily: F.monoBold, fontSize: 12, color: C.muted }}>KAPAT</T>
        </Pressable>
      </View>
    </Modal>
  );
}
