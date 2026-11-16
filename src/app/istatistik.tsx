import { useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import Svg, { Circle, Line, Path, Polygon, Text as SvgText } from 'react-native-svg';

import { Alert } from '@/components/notice';
import { LogLine } from '@/components/log';
import { BottomNav, Chamfer, Display, Field, Hud, PrimaryButton, Screen, SectionLabel, Sheet, SysHeader, T } from '@/components/ui';
import {
  getSetting,
  listBooks,
  listBooksInShelf,
  listShelves,
  pagesPerDay,
  recentActivity,
  setSetting,
} from '@/lib/db';
import { daysBetween, fmtInt, upperTr } from '@/lib/format';
import type { Activity } from '@/lib/types';
import { C, F } from '@/theme';

const WEEKS = 15;
const HEAT = [C.line, '#4A0A1F', '#6E0628', C.red, C.redText];

interface Stats {
  goal: number;
  done: number;
  pages: number;
  avgDays: number | null;
  queue: number;
  heat: number[][]; // [week][day] level 0..4
  heatMonths: string[];
  radar: { label: string; value: number }[];
  authors: { name: string; count: number }[];
  log: Activity[];
}

const MONTHS = ['OCA', 'ŞUB', 'MAR', 'NİS', 'MAY', 'HAZ', 'TEM', 'AĞU', 'EYL', 'EKİ', 'KAS', 'ARA'];

function level(p: number) {
  if (p <= 0) return 0;
  if (p <= 10) return 1;
  if (p <= 30) return 2;
  if (p <= 60) return 3;
  return 4;
}

const localDay = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

// ---------- charts ----------

function Ring({ done, goal }: { done: number; goal: number }) {
  const n = 20;
  const filled = goal > 0 ? Math.min(n, Math.round((done / goal) * n)) : 0;
  const cx = 70;
  const r = 58;
  const segs = Array.from({ length: n }, (_, i) => {
    const a0 = ((-90 + (i * 360) / n + 2) * Math.PI) / 180;
    const a1 = ((-90 + ((i + 1) * 360) / n - 2) * Math.PI) / 180;
    const d = `M${cx + r * Math.cos(a0)} ${cx + r * Math.sin(a0)} A${r} ${r} 0 0 1 ${cx + r * Math.cos(a1)} ${cx + r * Math.sin(a1)}`;
    return <Path key={i} d={d} stroke={i < filled ? C.red : C.line2} strokeWidth={10} fill="none" />;
  });
  const pct = goal > 0 ? Math.round((done / goal) * 100) : 0;
  return (
    <Svg width={140} height={140} accessibilityLabel={`Yıllık hedef: ${goal} kitaptan ${done} okundu`}>
      {segs}
      <Circle cx={cx} cy={cx} r={44} stroke={C.cyan} strokeWidth={1} strokeDasharray="2 4" fill="none" opacity={0.6} />
      <SvgText x={cx} y={74} textAnchor="middle" fontFamily={F.display} fontSize={30} fill={C.white}>{`%${pct}`}</SvgText>
      <SvgText x={cx} y={92} textAnchor="middle" fontFamily={F.mono} fontSize={10} fill={C.muted2}>{`${done} / ${goal}`}</SvgText>
    </Svg>
  );
}

function Radar({ data }: { data: { label: string; value: number }[] }) {
  const cx = 80;
  const cy = 76;
  const R = 50;
  const n = data.length;
  const pt = (i: number, f: number) => {
    const a = ((-90 + (i * 360) / n) * Math.PI) / 180;
    return [cx + R * f * Math.cos(a), cy + R * f * Math.sin(a)] as const;
  };
  const poly = (f: (i: number) => number) =>
    Array.from({ length: n }, (_, i) => pt(i, f(i)).join(',')).join(' ');
  return (
    <Svg width={160} height={152} accessibilityLabel="Raflara göre kitap dağılımı">
      {[0.33, 0.66, 1].map((f) => (
        <Polygon key={f} points={poly(() => f)} fill="none" stroke={C.line2} strokeWidth={1} />
      ))}
      {data.map((_, i) => {
        const [x, y] = pt(i, 1);
        return <Line key={i} x1={cx} y1={cy} x2={x} y2={y} stroke={C.line2} strokeWidth={1} />;
      })}
      <Polygon points={poly((i) => Math.max(0.08, data[i].value))} fill="rgba(34,229,255,0.18)" stroke={C.cyan} strokeWidth={1.5} />
      {data.map((d, i) => {
        const [x, y] = pt(i, Math.max(0.08, d.value));
        return <Circle key={i} cx={x} cy={y} r={3} fill={C.cyan} />;
      })}
      {data.map((d, i) => {
        const [x, y] = pt(i, 1.3);
        const anchor = Math.abs(x - cx) < 4 ? 'middle' : x > cx ? 'start' : 'end';
        return (
          <SvgText key={i} x={x} y={y + 3} textAnchor={anchor} fontFamily={F.mono} fontSize={8} fill={C.muted2}>
            {d.label.slice(0, 11)}
          </SvgText>
        );
      })}
    </Svg>
  );
}

function Readout({ k, v, color = C.text }: { k: string; v: string; color?: string }) {
  return (
    <View style={{ paddingVertical: 6, borderBottomWidth: 1, borderStyle: 'dashed', borderBottomColor: C.line2, gap: 2 }}>
      <T style={{ fontSize: 9, color: C.muted }}>{k}</T>
      <Display style={{ fontSize: 18, color }}>{v}</Display>
    </View>
  );
}

// ---------- screen ----------

export default function StatsScreen() {
  const db = useSQLiteContext();
  const [s, setS] = useState<Stats | null>(null);
  const [goalSheet, setGoalSheet] = useState(false);
  const [goalDraft, setGoalDraft] = useState('');

  const load = useCallback(async () => {
    const year = new Date().getFullYear();
    const yearStart = new Date(year, 0, 1).toISOString();
    const books = await listBooks(db);
    const goal = Number((await getSetting(db, `goal_${year}`)) ?? 20) || 20;

    const finished = books.filter((b) => b.status === 'okundu' && b.finished_at && new Date(b.finished_at).getFullYear() === year);
    const timed = books.filter((b) => b.status === 'okundu' && b.started_at && b.finished_at);
    const avgDays = timed.length
      ? Math.round(timed.reduce((acc, b) => acc + daysBetween(b.started_at!, b.finished_at!), 0) / timed.length)
      : null;

    // Heatmap: WEEKS columns ending this week, Monday-first rows.
    const today = new Date();
    const monday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - ((today.getDay() + 6) % 7));
    const start = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() - (WEEKS - 1) * 7);
    const perDay = await pagesPerDay(db, start.toISOString());
    const pagesYear = (await pagesPerDay(db, yearStart)).reduce((a, r) => a + (r.pages || 0), 0);
    const byDay = new Map(perDay.map((r) => [r.day, r.pages]));
    const heat: number[][] = [];
    const heatMonths: string[] = [];
    for (let w = 0; w < WEEKS; w++) {
      const col: number[] = [];
      for (let d = 0; d < 7; d++) {
        const day = new Date(start.getFullYear(), start.getMonth(), start.getDate() + w * 7 + d);
        col.push(day > today ? -1 : level(byDay.get(localDay(day)) ?? 0));
      }
      heat.push(col);
      const first = new Date(start.getFullYear(), start.getMonth(), start.getDate() + w * 7);
      heatMonths.push(MONTHS[first.getMonth()]);
    }

    // Radar: biggest shelves.
    const shelves = await listShelves(db);
    const counts = await Promise.all(shelves.map(async (sh) => ({ label: upperTr(sh.name), n: (await listBooksInShelf(db, sh.id)).length })));
    const top = counts.sort((a, b) => b.n - a.n).slice(0, 5);
    const max = Math.max(1, ...top.map((t) => t.n));
    const radar = top.map((t) => ({ label: t.label, value: t.n / max }));

    const authorCount = new Map<string, number>();
    books
      .filter((b) => b.status === 'okundu' && b.author)
      .forEach((b) => authorCount.set(b.author!, (authorCount.get(b.author!) ?? 0) + 1));
    const authors = [...authorCount.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([name, count]) => ({ name, count }));

    setS({
      goal,
      done: finished.length,
      pages: pagesYear,
      avgDays,
      queue: books.filter((b) => b.status === 'okunacak').length,
      heat,
      heatMonths,
      radar,
      authors,
      log: await recentActivity(db, 12),
    });
  }, [db]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const year = new Date().getFullYear();
  const monthLabels = s ? s.heatMonths.map((m, i) => (i === 0 || m !== s.heatMonths[i - 1] ? m : '')) : [];
  const topAuthor = s?.authors[0]?.count ?? 1;

  return (
    <Screen>
      <ScrollView contentContainerStyle={{ paddingBottom: 24 }}>
        <SysHeader sys="STAT_TERMINAL" title="İSTATİSTİK" sysRight={<T style={{ fontSize: 11, color: C.yellow }}>{String(year)}</T>} />
        {s ? (
          <View style={{ paddingHorizontal: 16, gap: 12 }}>
            <Hud>
              <View style={{ flexDirection: 'row', gap: 14, alignItems: 'center' }}>
                <Pressable
                  onPress={() => {
                    setGoalDraft(String(s.goal));
                    setGoalSheet(true);
                  }}
                  accessibilityLabel="Yıllık hedefi değiştir">
                  <Ring done={s.done} goal={s.goal} />
                </Pressable>
                <View style={{ flex: 1 }}>
                  <T style={{ fontFamily: F.monoBold, fontSize: 10, color: C.cyan, marginBottom: 2 }}>{'> YILLIK_HEDEF'}</T>
                  <Readout k="SAYFA (BU YIL)" v={fmtInt(s.pages)} />
                  <Readout k="ORT. BİTİRME" v={s.avgDays === null ? '—' : `${s.avgDays} GÜN`} />
                  <Readout k="SIRADA" v={`${s.queue} KİTAP`} color={C.yellow} />
                </View>
              </View>
              <T style={{ fontSize: 9, color: C.muted, marginTop: 8 }}>{'> hedefi değiştirmek için halkaya dokun'}</T>
            </Hud>

            <Chamfer style={{ padding: 14 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 10 }}>
                <SectionLabel>OKUMA_AKTİVİTESİ</SectionLabel>
                <T style={{ fontSize: 10, color: C.muted }}>{`son ${WEEKS} hafta`}</T>
              </View>
              <View style={{ flexDirection: 'row', gap: 3 }}>
                {s.heat.map((col, w) => (
                  <View key={w} style={{ flex: 1, gap: 3 }}>
                    {col.map((lv, d) => (
                      <View key={d} style={{ height: 14, backgroundColor: lv < 0 ? 'transparent' : HEAT[lv] }} />
                    ))}
                  </View>
                ))}
              </View>
              <View style={{ flexDirection: 'row', gap: 3, marginTop: 6 }}>
                {monthLabels.map((m, i) => (
                  <T key={i} style={{ flex: 1, fontSize: 8, color: C.muted }} numberOfLines={1}>
                    {m}
                  </T>
                ))}
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3, alignSelf: 'flex-end', marginTop: 6 }}>
                <T style={{ fontSize: 9, color: C.muted }}>az</T>
                {HEAT.map((c) => (
                  <View key={c} style={{ width: 10, height: 10, backgroundColor: c }} />
                ))}
                <T style={{ fontSize: 9, color: C.muted }}>çok</T>
              </View>
            </Chamfer>

            <View style={{ flexDirection: 'row', gap: 12 }}>
              <Chamfer style={{ flex: 1, padding: 10 }}>
                <SectionLabel>RAF_DAĞILIMI</SectionLabel>
                {s.radar.length >= 3 ? (
                  <View style={{ alignItems: 'center', marginTop: 4, marginLeft: -8 }}>
                    <Radar data={s.radar} />
                  </View>
                ) : (
                  <T style={{ fontSize: 10, color: C.muted, marginTop: 10, lineHeight: 16 }}>{'> grafik için en az 3 raf gerekli'}</T>
                )}
              </Chamfer>
              <Chamfer style={{ flex: 1, padding: 10, gap: 8 }}>
                <SectionLabel>TOP_YAZAR</SectionLabel>
                {s.authors.length === 0 ? <T style={{ fontSize: 10, color: C.muted }}>{'> henüz okunan kitap yok'}</T> : null}
                {s.authors.map((a) => (
                  <View key={a.name} style={{ gap: 3 }}>
                    <T style={{ fontSize: 11, color: C.text }} numberOfLines={1}>
                      {a.name}
                    </T>
                    <View style={{ height: 6, backgroundColor: C.line }}>
                      <View style={{ height: 6, width: `${(a.count / topAuthor) * 100}%`, backgroundColor: C.red }} />
                    </View>
                  </View>
                ))}
                {s.authors.length ? <T style={{ fontSize: 9, color: C.muted, marginTop: 2 }}>okunan kitap sayısına göre</T> : null}
              </Chamfer>
            </View>

            <Chamfer style={{ padding: 12 }}>
              <SectionLabel>SİSTEM_GÜNLÜĞÜ</SectionLabel>
              <View style={{ marginTop: 4 }}>
                {s.log.length ? s.log.map((a) => <LogLine key={a.id} a={a} />) : <T style={{ fontSize: 11, color: C.muted }}>henüz kayıt yok</T>}
              </View>
            </Chamfer>
          </View>
        ) : null}
      </ScrollView>
      <BottomNav active="stat" />

      <Sheet visible={goalSheet} onClose={() => setGoalSheet(false)}>
        <SectionLabel>{`${year} OKUMA HEDEFİ`}</SectionLabel>
        <Field value={goalDraft} onChangeText={(t) => setGoalDraft(t.replace(/\D/g, ''))} keyboardType="number-pad" placeholder="kitap sayısı" autoFocus />
        <PrimaryButton
          label="KAYDET"
          onPress={async () => {
            const n = Number(goalDraft);
            if (!n) return Alert.alert('Hedef en az 1 kitap olmalı');
            await setSetting(db, `goal_${year}`, String(n));
            setGoalSheet(false);
            await load();
          }}
        />
      </Sheet>
    </Screen>
  );
}
