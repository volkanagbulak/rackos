import { router } from 'expo-router';
import { type ComponentRef, type ReactNode, useEffect, useRef, useState } from 'react';
import {
  type LayoutChangeEvent,
  Keyboard,
  Modal,
  Platform,
  Pressable,
  type PressableProps,
  ScrollView,
  type ScrollViewProps,
  StyleSheet,
  Text,
  TextInput,
  type TextInputProps,
  type TextProps,
  View,
  type ViewStyle,
  type StyleProp,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, Path, Polygon, RadialGradient, Rect, Stop } from 'react-native-svg';

import { C, F } from '@/theme';

// ---------- text ----------

export function T({ style, ...rest }: TextProps) {
  return <Text {...rest} style={[{ fontFamily: F.mono, color: C.text2, fontSize: 13 }, style]} />;
}

export function Display({ style, ...rest }: TextProps) {
  return <Text {...rest} style={[{ fontFamily: F.display, color: C.text, fontSize: 17 }, style]} />;
}

/** Big glitch title: white text with red/cyan offset copies. */
export function GlitchTitle({ children, size = 28 }: { children: string; size?: number }) {
  const base = { fontFamily: F.display, fontSize: size, letterSpacing: size * 0.04 };
  return (
    <View>
      <Text style={[base, { color: C.red, position: 'absolute', left: 2, top: 0 }]}>{children}</Text>
      <Text style={[base, { color: C.cyan, position: 'absolute', left: -2, top: 0 }]}>{children}</Text>
      <Text style={[base, { color: C.white }]}>{children}</Text>
    </View>
  );
}

export function SectionLabel({ children, color = C.cyan }: { children: string; color?: string }) {
  return <T style={{ fontFamily: F.monoBold, fontSize: 11, color }}>{`> ${children}`}</T>;
}

// ---------- chamfered box ----------

function chamferPoints(w: number, h: number, c: number, inset = 0) {
  const i = inset;
  return `${c + i},${i} ${w - i},${i} ${w - i},${h - c - i} ${w - c - i},${h - i} ${i},${h - i} ${i},${c + i}`;
}

interface ChamferProps {
  children?: ReactNode;
  border?: string;
  bg?: string;
  cut?: number;
  style?: StyleProp<ViewStyle>;
  glow?: boolean;
}

/** A box with cut top-left and bottom-right corners, like the design's clip-path cards. */
export function Chamfer({ children, border = C.line, bg = C.card, cut = 14, style }: ChamferProps) {
  const [size, setSize] = useState({ w: 0, h: 0 });
  const onLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    if (width !== size.w || height !== size.h) setSize({ w: width, h: height });
  };
  return (
    <View onLayout={onLayout} style={style}>
      {size.w > 0 && (
        <Svg width={size.w} height={size.h} style={StyleSheet.absoluteFill} pointerEvents="none">
          <Polygon points={chamferPoints(size.w, size.h, cut, 0.5)} fill={bg} stroke={border} strokeWidth={1} />
        </Svg>
      )}
      {children}
    </View>
  );
}

/** Panel with HUD corner brackets. */
export function Hud({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const b = { position: 'absolute' as const, width: 11, height: 11, borderColor: C.cyan };
  return (
    <View style={[{ padding: 14, backgroundColor: 'rgba(17,21,29,0.85)' }, style]}>
      <View style={[b, { left: 0, top: 0, borderLeftWidth: 2, borderTopWidth: 2 }]} />
      <View style={[b, { right: 0, top: 0, borderRightWidth: 2, borderTopWidth: 2 }]} />
      <View style={[b, { left: 0, bottom: 0, borderLeftWidth: 2, borderBottomWidth: 2 }]} />
      <View style={[b, { right: 0, bottom: 0, borderRightWidth: 2, borderBottomWidth: 2 }]} />
      {children}
    </View>
  );
}

// ---------- small pieces ----------

export function Badge({ label, bg, fg, size = 10 }: { label: string; bg: string; fg: string; size?: number }) {
  return (
    <View style={{ backgroundColor: bg, paddingHorizontal: 6, paddingVertical: 2, alignSelf: 'flex-start' }}>
      <T style={{ fontFamily: F.monoX, fontSize: size, color: fg }}>{label}</T>
    </View>
  );
}

/** Segmented progress bar. */
export function Segments({
  total,
  filled,
  color,
  height = 6,
}: {
  total: number;
  filled: number;
  color: string;
  height?: number;
}) {
  return (
    <View style={{ flexDirection: 'row', gap: 2, height, flex: 1 }}>
      {Array.from({ length: total }, (_, i) => (
        <View key={i} style={{ flex: 1, backgroundColor: i < filled ? color : C.line }} />
      ))}
    </View>
  );
}

export function Divider() {
  return <View style={{ height: 1, backgroundColor: C.line }} />;
}

// ---------- buttons ----------

interface BtnProps extends Omit<PressableProps, 'children' | 'style'> {
  label: string;
  style?: StyleProp<ViewStyle>;
  icon?: ReactNode;
}

export function PrimaryButton({ label, style, icon, disabled, ...rest }: BtnProps) {
  return (
    <Pressable {...rest} disabled={disabled} style={({ pressed }) => [{ opacity: disabled ? 0.4 : pressed ? 0.8 : 1 }, style]}>
      <Chamfer border={C.red} bg={C.red} cut={12} style={styles.primary}>
        {icon}
        <Text style={{ fontFamily: F.display, fontSize: 16, color: C.white, letterSpacing: 1 }}>{label}</Text>
      </Chamfer>
    </Pressable>
  );
}

export function GhostButton({ label, style, icon, danger, ...rest }: BtnProps & { danger?: boolean }) {
  return (
    <Pressable {...rest} style={({ pressed }) => [{ opacity: pressed ? 0.7 : 1 }, style]}>
      <Chamfer
        border={danger ? C.red : C.line2}
        bg={danger ? 'rgba(169,4,50,0.12)' : C.card}
        cut={8}
        style={styles.ghost}>
        {icon}
        <T style={{ fontFamily: F.monoBold, fontSize: 12, color: danger ? C.redText : C.text2 }}>{label}</T>
      </Chamfer>
    </Pressable>
  );
}

export function IconButton({
  onPress,
  label,
  children,
}: {
  onPress?: () => void;
  label: string;
  children: ReactNode;
}) {
  return (
    <Pressable onPress={onPress} accessibilityLabel={label} hitSlop={6}>
      <Chamfer border={C.red} bg="rgba(169,4,50,0.15)" cut={8} style={styles.iconBtn}>
        {children}
      </Chamfer>
    </Pressable>
  );
}

export function Chip({
  label,
  active,
  onPress,
  color = C.cyan,
}: {
  label: string;
  active?: boolean;
  onPress?: () => void;
  color?: string;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={{
        height: 34,
        paddingHorizontal: 12,
        justifyContent: 'center',
        backgroundColor: active ? color : C.card,
        borderWidth: active ? 0 : 1,
        borderColor: C.line2,
      }}>
      <T style={{ fontFamily: active ? F.monoX : F.monoBold, fontSize: 11, color: active ? C.dark : C.muted2 }}>{label}</T>
    </Pressable>
  );
}

// ---------- inputs ----------

export function Field({
  label,
  style,
  active,
  ...rest
}: TextInputProps & { label?: string; active?: boolean }) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={{ gap: 4, flex: 1 }}>
      {label ? <T style={{ fontSize: 11, color: C.muted }}>{label}</T> : null}
      <Chamfer border={focused || active ? C.cyan : C.line2} bg={C.bg} cut={8}>
        <TextInput
          placeholderTextColor={C.muted}
          {...rest}
          onFocus={(e) => {
            setFocused(true);
            setTimeout(() => focusListeners.forEach((f) => f()), 0);
            rest.onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            rest.onBlur?.(e);
          }}
          style={[{ height: 46, paddingHorizontal: 12, color: C.text, fontFamily: F.mono, fontSize: 15 }, style]}
        />
      </Chamfer>
    </View>
  );
}

// ---------- layout ----------

/** Dark background with the red glow in the top-left corner. */
export function Backdrop() {
  return (
    <Svg width={300} height={300} style={{ position: 'absolute', left: -90, top: -70 }} pointerEvents="none">
      <Defs>
        <RadialGradient id="g" cx="50%" cy="50%" r="50%">
          <Stop offset="0" stopColor={C.red} stopOpacity={0.3} />
          <Stop offset="1" stopColor={C.red} stopOpacity={0} />
        </RadialGradient>
      </Defs>
      <Rect width={300} height={300} fill="url(#g)" />
    </Svg>
  );
}

export function Screen({ children, glow = true }: { children: ReactNode; glow?: boolean }) {
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['top']}>
      {glow ? <Backdrop /> : null}
      {children}
    </SafeAreaView>
  );
}

export function SysHeader({ sys, title, right, sysRight }: { sys: string; title: string; right?: ReactNode; sysRight?: ReactNode }) {
  return (
    <View style={{ paddingHorizontal: 20, paddingTop: 16, paddingBottom: 10, gap: 6 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <T style={{ fontSize: 11, color: C.cyan }}>{`// ${sys}`}</T>
        {sysRight}
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
        <GlitchTitle>{title}</GlitchTitle>
        {right}
      </View>
    </View>
  );
}

/** Top bar with a back button for inner screens. */
export function BackBar({ title, right }: { title?: string; right?: ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingTop: 12, paddingBottom: 8 }}>
      <IconButton label="Geri" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}>
        <IconBack />
      </IconButton>
      {title ? <T style={{ fontSize: 11, color: C.muted }}>{title}</T> : <View />}
      {right ?? <View style={{ width: 44 }} />}
    </View>
  );
}

export type NavKey = 'lib' | 'raf' | 'stat' | 'alinti';

export function BottomNav({ active }: { active: NavKey }) {
  const insets = useSafeAreaInsets();
  const item = (key: NavKey, label: string, href: '/' | '/raflar' | '/istatistik' | '/alintilar') => {
    const on = key === active;
    return (
      <Pressable
        style={{ flex: 1, alignItems: 'center', paddingVertical: 14 }}
        onPress={() => {
          if (!on) router.replace(href);
        }}>
        <T style={{ fontFamily: F.monoBold, fontSize: 10, color: on ? C.cyan : C.navOff }}>{on ? `[${label}]` : label}</T>
      </Pressable>
    );
  };
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: C.nav,
        borderTopWidth: 1,
        borderTopColor: C.cyan,
        paddingBottom: insets.bottom + 6,
        paddingTop: 6,
      }}>
      {item('lib', 'KİTAPLIK', '/')}
      {item('raf', 'RAFLAR', '/raflar')}
      <Pressable
        accessibilityLabel="Kitap ekle"
        onPress={() => router.push('/tara')}
        style={({ pressed }) => ({ flex: 1, alignItems: 'center', opacity: pressed ? 0.8 : 1 })}>
        <Chamfer border={C.red} bg={C.red} cut={10} style={styles.fab}>
          <IconScan color={C.white} />
        </Chamfer>
      </Pressable>
      {item('stat', 'STAT', '/istatistik')}
      {item('alinti', 'ALINTI', '/alintilar')}
    </View>
  );
}

/** Bottom sheet in the theme: dark panel with a cyan top line. Moves up above the keyboard. */
export function Sheet({
  visible,
  onClose,
  children,
}: {
  visible: boolean;
  onClose: () => void;
  children: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  const kb = useKeyboard().height;
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <View style={{ flex: 1, paddingBottom: kb }}>
        <Pressable style={{ flex: 1, backgroundColor: 'rgba(4,5,8,0.7)' }} onPress={onClose} />
        <View style={{ backgroundColor: C.bg, borderTopWidth: 1, borderTopColor: C.cyan, maxHeight: '88%' }}>
          <KeyboardScroll padForKeyboard={false} contentContainerStyle={{ padding: 20, paddingTop: 12, paddingBottom: kb ? 20 : insets.bottom + 24, gap: 14 }}>
            <View style={{ alignSelf: 'center', width: 44, height: 4, backgroundColor: C.line2 }} />
            {children}
          </KeyboardScroll>
        </View>
      </View>
    </Modal>
  );
}

// ---------- keyboard ----------
// Android draws edge-to-edge, so the window is not resized when the keyboard opens:
// screens and sheets move their content up themselves.

const focusListeners = new Set<() => void>();

/** Keyboard height and the screen y of its top edge (height 0 when hidden). */
export function useKeyboard() {
  const [kb, setKb] = useState({ height: 0, top: 0 });
  useEffect(() => {
    const ios = Platform.OS === 'ios';
    const show = Keyboard.addListener(ios ? 'keyboardWillShow' : 'keyboardDidShow', (e) => setKb({ height: e.endCoordinates.height, top: e.endCoordinates.screenY }));
    const hide = Keyboard.addListener(ios ? 'keyboardWillHide' : 'keyboardDidHide', () => setKb({ height: 0, top: 0 }));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  return kb;
}

/** ScrollView that scrolls the focused input above the keyboard and leaves room to do so. */
export function KeyboardScroll({
  children,
  contentContainerStyle,
  padForKeyboard = true,
  onScroll,
  ...rest
}: ScrollViewProps & { padForKeyboard?: boolean }) {
  const ref = useRef<ComponentRef<typeof ScrollView>>(null);
  const offset = useRef(0);
  const kb = useKeyboard();

  useEffect(() => {
    const reveal = () => {
      const { height, top } = kb;
      if (!height) return;
      const input = TextInput.State.currentlyFocusedInput();
      input?.measure((_x, _y, _w, h, _px, pageY) => {
        const overlap = pageY + h + 24 - top;
        if (overlap > 0) ref.current?.scrollTo({ y: offset.current + overlap, animated: true });
      });
    };
    focusListeners.add(reveal);
    const t = setTimeout(reveal, 80);
    return () => {
      focusListeners.delete(reveal);
      clearTimeout(t);
    };
  }, [kb]);

  return (
    <ScrollView
      ref={ref}
      keyboardShouldPersistTaps="handled"
      scrollEventThrottle={16}
      {...rest}
      onScroll={(e) => {
        offset.current = e.nativeEvent.contentOffset.y;
        onScroll?.(e);
      }}
      contentContainerStyle={[contentContainerStyle, padForKeyboard && kb.height ? { paddingBottom: kb.height + 40 } : null]}>
      {children}
    </ScrollView>
  );
}

// ---------- icons ----------

type IconProps = { color?: string; size?: number };
const stroke = (color: string) => ({ stroke: color, strokeWidth: 2, fill: 'none', strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const });

export const IconBack = ({ color = C.redText, size = 20 }: IconProps) => (
  <Svg width={size} height={size} viewBox="0 0 24 24"><Path d="M15 6l-6 6 6 6" {...stroke(color)} /></Svg>
);
export const IconX = ({ color = C.redText, size = 20 }: IconProps) => (
  <Svg width={size} height={size} viewBox="0 0 24 24"><Path d="M6 6l12 12M18 6L6 18" {...stroke(color)} /></Svg>
);
export const IconSearch = ({ color = C.redText, size = 20 }: IconProps) => (
  <Svg width={size} height={size} viewBox="0 0 24 24"><Path d="M11 4a7 7 0 1 1 0 14 7 7 0 0 1 0-14zM20 20l-3.5-3.5" {...stroke(color)} /></Svg>
);
export const IconTrash = ({ color = C.redText, size = 20 }: IconProps) => (
  <Svg width={size} height={size} viewBox="0 0 24 24"><Path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" {...stroke(color)} /></Svg>
);
export const IconCam = ({ color = C.white, size = 20 }: IconProps) => (
  <Svg width={size} height={size} viewBox="0 0 24 24"><Path d="M4 8h3l2-3h6l2 3h3v11H4zM12 9.5a3.5 3.5 0 1 1 0 7 3.5 3.5 0 0 1 0-7z" {...stroke(color)} /></Svg>
);
export const IconImage = ({ color = C.text2, size = 20 }: IconProps) => (
  <Svg width={size} height={size} viewBox="0 0 24 24"><Path d="M3 4h18v16H3zM9 8a2 2 0 1 1 0 4 2 2 0 0 1 0-4zM21 16l-5-5-9 9" {...stroke(color)} /></Svg>
);
export const IconRefresh = ({ color = C.text2, size = 20 }: IconProps) => (
  <Svg width={size} height={size} viewBox="0 0 24 24"><Path d="M3 12a9 9 0 0 1 15.5-6.2L21 8M21 3v5h-5M21 12a9 9 0 0 1-15.5 6.2L3 16M3 21v-5h5" {...stroke(color)} /></Svg>
);
export const IconBolt = ({ color = C.redText, size = 20 }: IconProps) => (
  <Svg width={size} height={size} viewBox="0 0 24 24"><Path d="M13 2L4 14h7l-1 8 9-12h-7z" {...stroke(color)} /></Svg>
);
export const IconScan = ({ color = C.white, size = 24 }: IconProps) => (
  <Svg width={size} height={size} viewBox="0 0 24 24"><Path d="M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4M7 12h10" {...stroke(color)} strokeWidth={2.4} strokeLinecap="square" /></Svg>
);
export const IconUsers = ({ color = C.mint, size = 18 }: IconProps) => (
  <Svg width={size} height={size} viewBox="0 0 24 24"><Path d="M9 4.5a3.5 3.5 0 1 1 0 7 3.5 3.5 0 0 1 0-7zM3 20c0-3.3 2.7-6 6-6s6 2.7 6 6M16 4.5a3.5 3.5 0 0 1 0 7M18 14c2 .7 3 2.8 3 6" {...stroke(color)} /></Svg>
);
export const IconAlert = ({ color = C.yellow, size = 18 }: IconProps) => (
  <Svg width={size} height={size} viewBox="0 0 24 24"><Path d="M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18zM12 8v5M12 16h.01" {...stroke(color)} /></Svg>
);

const styles = StyleSheet.create({
  primary: { height: 54, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
  ghost: { height: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, paddingHorizontal: 12 },
  iconBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  fab: { width: 56, height: 56, alignItems: 'center', justifyContent: 'center', marginTop: -18 },
});
