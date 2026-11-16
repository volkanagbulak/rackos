// In-app notices in the app's own style, replacing Android's system alert boxes.
// - notify.ok / .info / .err: a short strip above the bottom nav that disappears by itself
// - Alert.alert(title, message, buttons): same call as React Native's; with buttons it opens
//   a dialog in the theme, without buttons it shows an error strip
import { useCallback, useEffect, useState } from 'react';
import { Animated, Modal, PanResponder, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Chamfer, GhostButton, GlitchTitle, PrimaryButton, T } from '@/components/ui';
import { C, F } from '@/theme';

type Kind = 'ok' | 'info' | 'err';
type ToastData = { id: number; kind: Kind; code: string; msg?: string; action?: { label: string; onPress: () => void } };
type Btn = { text: string; style?: 'cancel' | 'destructive' | 'default'; onPress?: () => void };
type DialogData = { id: number; title: string; message?: string; buttons: Btn[] };

let seq = 0;
let showToast: (t: ToastData) => void = () => {};
let showDialog: (d: DialogData) => void = () => {};

const codeOf = (s: string) => s.toLocaleUpperCase('tr-TR').replace(/[^A-ZÇĞİÖŞÜ0-9]+/g, '_').replace(/^_|_$/g, '');

export const notify = {
  ok: (code: string, msg?: string) => showToast({ id: ++seq, kind: 'ok', code, msg }),
  info: (code: string, msg?: string, action?: ToastData['action']) => showToast({ id: ++seq, kind: 'info', code, msg, action }),
  err: (code: string, msg?: string) => showToast({ id: ++seq, kind: 'err', code, msg }),
};

/** Drop-in for React Native's Alert. */
export const Alert = {
  alert(title: string, message?: string, buttons?: Btn[]) {
    if (buttons?.length) showDialog({ id: ++seq, title, message, buttons });
    else notify.err(codeOf(title), message);
  },
};

const COLORS: Record<Kind, string> = { ok: C.mint, info: C.cyan, err: C.redText };
const ICONS: Record<Kind, string> = { ok: '✓', info: '›', err: '✕' };

/** Mount once in the root layout. */
export function NoticeHost() {
  const [toast, setToast] = useState<ToastData | null>(null);
  const [dialog, setDialog] = useState<DialogData | null>(null);
  useEffect(() => {
    showToast = setToast;
    showDialog = setDialog;
    return () => {
      showToast = () => {};
      showDialog = () => {};
    };
  }, []);

  const dismiss = useCallback((id: number) => setToast((t) => (t?.id === id ? null : t)), []);

  const close = (b?: Btn) => {
    setDialog(null);
    if (b?.onPress) setTimeout(b.onPress, 0);
  };

  return (
    <>
      {toast ? <Strip key={toast.id} data={toast} onDone={dismiss} /> : null}
      <Modal visible={!!dialog} transparent animationType="fade" statusBarTranslucent onRequestClose={() => close(dialog?.buttons.find((b) => b.style === 'cancel'))}>
        {dialog ? <DialogBox data={dialog} onPick={close} /> : null}
      </Modal>
    </>
  );
}

function Strip({ data, onDone }: { data: ToastData; onDone: (id: number) => void }) {
  const insets = useSafeAreaInsets();
  const [y] = useState(() => new Animated.Value(40));
  const [x] = useState(() => new Animated.Value(0));
  const [opacity] = useState(() => new Animated.Value(0));
  const col = COLORS[data.kind];

  const hide = useCallback(() => {
    Animated.timing(opacity, { toValue: 0, duration: 180, useNativeDriver: true }).start(() => onDone(data.id));
  }, [opacity, onDone, data.id]);

  useEffect(() => {
    Animated.parallel([
      Animated.timing(y, { toValue: 0, duration: 200, useNativeDriver: true }),
      Animated.timing(opacity, { toValue: 1, duration: 200, useNativeDriver: true }),
    ]).start();
    const ms = data.action ? 4000 : data.kind === 'err' ? 3500 : 2000;
    const t = setTimeout(hide, ms);
    return () => clearTimeout(t);
  }, [data, y, opacity, hide]);

  const [pan] = useState(() =>
    PanResponder.create({
      onMoveShouldSetPanResponder: (_e, g) => Math.abs(g.dx) > 8 && Math.abs(g.dx) > Math.abs(g.dy),
      onPanResponderMove: (_e, g) => x.setValue(g.dx),
      onPanResponderRelease: (_e, g) => {
        if (Math.abs(g.dx) > 80) Animated.timing(x, { toValue: g.dx > 0 ? 500 : -500, duration: 150, useNativeDriver: true }).start(() => onDone(data.id));
        else Animated.spring(x, { toValue: 0, useNativeDriver: true }).start();
      },
    }),
  );

  return (
    <Animated.View
      {...pan.panHandlers}
      pointerEvents="box-none"
      style={{ position: 'absolute', left: 16, right: 16, bottom: insets.bottom + 84, opacity, transform: [{ translateY: y }, { translateX: x }] }}>
      <Pressable onPress={hide} accessibilityRole="alert" accessibilityLabel={`${data.code} ${data.msg ?? ''}`}>
        <Chamfer border={C.line2} bg="rgba(17,21,29,0.97)" cut={8} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12, paddingHorizontal: 14, paddingLeft: 17 }}>
          <View style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: 3, backgroundColor: col }} />
          <View style={{ width: 22, height: 22, borderWidth: 1, borderColor: col, alignItems: 'center', justifyContent: 'center' }}>
            <T style={{ fontFamily: F.monoX, fontSize: 12, color: col }}>{ICONS[data.kind]}</T>
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <T style={{ fontFamily: F.monoX, fontSize: 10, color: col }}>{`> ${data.code}`}</T>
            {data.msg ? <T style={{ fontSize: 12, color: C.text }}>{data.msg}</T> : null}
          </View>
          {data.action ? (
            <Pressable
              hitSlop={10}
              onPress={() => {
                data.action?.onPress();
                hide();
              }}>
              <T style={{ fontFamily: F.monoX, fontSize: 11, color: C.cyan }}>{data.action.label}</T>
            </Pressable>
          ) : null}
        </Chamfer>
      </Pressable>
    </Animated.View>
  );
}

function DialogBox({ data, onPick }: { data: DialogData; onPick: (b?: Btn) => void }) {
  const danger = data.buttons.some((b) => b.style === 'destructive');
  const accent = danger ? C.red : C.cyan;
  const cancel = data.buttons.filter((b) => b.style === 'cancel');
  const actions = data.buttons.filter((b) => b.style !== 'cancel');
  const stacked = data.buttons.length > 2;

  const actionBtn = (b: Btn, i: number) =>
    b.style === 'destructive' ? (
      <PrimaryButton key={i} label={b.text.toLocaleUpperCase('tr-TR')} style={stacked ? undefined : { flex: 1.4 }} onPress={() => onPick(b)} />
    ) : danger || stacked ? (
      <GhostButton key={i} label={b.text.toLocaleUpperCase('tr-TR')} style={stacked ? undefined : { flex: 1.4 }} onPress={() => onPick(b)} />
    ) : (
      <Pressable key={i} onPress={() => onPick(b)} style={({ pressed }) => [{ opacity: pressed ? 0.8 : 1 }, stacked ? null : { flex: 1.4 }]}>
        <Chamfer border={C.cyan} bg={C.cyan} cut={8} style={{ height: 48, alignItems: 'center', justifyContent: 'center' }}>
          <T style={{ fontFamily: F.display, fontSize: 15, color: C.dark, letterSpacing: 1 }}>{b.text.toLocaleUpperCase('tr-TR')}</T>
        </Chamfer>
      </Pressable>
    );

  return (
    <View style={{ flex: 1, justifyContent: 'center', padding: 24 }}>
      <Pressable style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(4,5,8,0.78)' }} onPress={() => cancel[0] && onPick(cancel[0])} />
      <Chamfer border={accent} bg={C.bg} cut={14} style={{ padding: 20, gap: 14 }}>
        <T style={{ fontFamily: F.monoX, fontSize: 11, color: danger ? C.redText : C.cyan }}>{`> ${codeOf(actions.find((b) => b.style === 'destructive')?.text ?? data.title)}`}</T>
        <GlitchTitle size={21}>{data.title.toLocaleUpperCase('tr-TR')}</GlitchTitle>
        {data.message ? <T style={{ fontSize: 12, color: C.muted2, lineHeight: 19 }}>{data.message}</T> : null}
        {data.buttons.some((b) => b.style === 'destructive' && /^sil/i.test(b.text)) ? (
          <View style={{ borderLeftWidth: 2, borderLeftColor: C.red, paddingLeft: 10 }}>
            <T style={{ fontSize: 11, color: C.redText }}>⚠ bu işlem geri alınamaz</T>
          </View>
        ) : null}
        {stacked ? (
          <View style={{ gap: 10, marginTop: 4 }}>
            {actions.map(actionBtn)}
            {cancel.map((b, i) => (
              <GhostButton key={`c${i}`} label={b.text.toLocaleUpperCase('tr-TR')} onPress={() => onPick(b)} />
            ))}
          </View>
        ) : (
          <View style={{ flexDirection: 'row', gap: 10, marginTop: 4 }}>
            {cancel.map((b, i) => (
              <GhostButton key={`c${i}`} label={b.text.toLocaleUpperCase('tr-TR')} style={{ flex: 1 }} onPress={() => onPick(b)} />
            ))}
            {actions.map(actionBtn)}
          </View>
        )}
      </Chamfer>
    </View>
  );
}
