import { useSQLiteContext } from 'expo-sqlite';
import { useState } from 'react';
import { ActivityIndicator, View } from 'react-native';

import { Alert, notify } from '@/components/notice';
import { Chamfer, Display, GhostButton, PrimaryButton, SectionLabel, Sheet, T } from '@/components/ui';
import { exportLibrary, importShelves, pickExport, planShelfImport, type ExportFile, type ImportPlan } from '@/lib/transfer';
import { C, F } from '@/theme';

/** DIŞA / İÇE AKTAR section for the backup screen. */
export function TransferPanel() {
  const db = useSQLiteContext();
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState<{ data: ExportFile; plan: ImportPlan } | null>(null);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      Alert.alert('Olmadı', e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <SectionLabel>DIŞA / İÇE AKTAR</SectionLabel>
      <Chamfer style={{ padding: 12, gap: 10 }}>
        <T style={{ fontSize: 10, color: C.muted }}>{'> dışa aktar: tüm kitaplık tek JSON dosyası olur, paylaş menüsü açılır'}</T>
        <T style={{ fontSize: 10, color: C.muted }}>{'> içe aktar: sadece raflar (seri / koleksiyon) güncellenir, kitaplar ve ilerleme olduğu gibi kalır'}</T>
        {busy ? (
          <ActivityIndicator color={C.cyan} />
        ) : (
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <GhostButton label="DIŞA AKTAR" style={{ flex: 1 }} onPress={() => run(() => exportLibrary(db))} />
            <GhostButton
              label="İÇE AKTAR"
              style={{ flex: 1 }}
              onPress={() =>
                run(async () => {
                  const data = await pickExport();
                  if (!data) return;
                  setPending({ data, plan: await planShelfImport(db, data) });
                })
              }
            />
          </View>
        )}
      </Chamfer>

      <Sheet visible={!!pending} onClose={() => setPending(null)}>
        {pending ? (
          <>
            <T style={{ fontFamily: F.monoBold, fontSize: 11, color: C.cyan }}>{'> RAFLARI İÇE AKTAR'}</T>
            <Display style={{ fontSize: 22, color: C.white }}>{`${pending.plan.shelves} RAF · ${pending.plan.links} KİTAP`}</Display>
            <Chamfer style={{ padding: 12, gap: 6 }}>
              <T style={{ fontSize: 11, color: C.text }}>{`> ${pending.plan.links} kitap raflara yerleşecek`}</T>
              {pending.plan.missing ? (
                <T style={{ fontSize: 11, color: C.yellow }}>{`> ${pending.plan.missing} eşleşme atlanacak (kitap telefonda yok)`}</T>
              ) : null}
              <T style={{ fontSize: 11, color: C.muted }}>{'> mevcut raflar bu dosyadakilerle değişir'}</T>
              <T style={{ fontSize: 11, color: C.muted }}>{'> önce şimdiki hâlin uygulama klasörüne kopyalanır'}</T>
            </Chamfer>
            {busy ? (
              <ActivityIndicator color={C.cyan} />
            ) : (
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <GhostButton label="İPTAL" style={{ flex: 1 }} onPress={() => setPending(null)} />
                <PrimaryButton
                  label="İÇE AKTAR"
                  style={{ flex: 1.6 }}
                  onPress={() =>
                    run(async () => {
                      await importShelves(db, pending.data);
                      setPending(null);
                      notify.ok('İÇE_AKTARILDI', 'Raflar güncellendi');
                    })
                  }
                />
              </View>
            )}
          </>
        ) : null}
      </Sheet>
    </>
  );
}
