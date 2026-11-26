import { ChakraPetch_600SemiBold, ChakraPetch_700Bold, useFonts as useChakra } from '@expo-google-fonts/chakra-petch';
import {
  JetBrainsMono_400Regular,
  JetBrainsMono_500Medium,
  JetBrainsMono_700Bold,
  JetBrainsMono_800ExtraBold,
  useFonts as useMono,
} from '@expo-google-fonts/jetbrains-mono';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { SQLiteProvider, type SQLiteDatabase } from 'expo-sqlite';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { localizeCovers } from '@/lib/cloud-app';
import { migrate } from '@/lib/db';
import { seedShelves } from '@/lib/seed-shelves';
import { CloudAgent } from '@/components/cloud';
import { NoticeHost } from '@/components/notice';
import { C } from '@/theme';

SplashScreen.preventAutoHideAsync();

async function init(db: SQLiteDatabase) {
  await migrate(db);
  // one-time shelf setup (series, collections, authors) and record fixes; never adds books
  await seedShelves(db).catch(() => {});
  // finishes downloading covers after a restore; does nothing otherwise
  localizeCovers(db);
}

export default function RootLayout() {
  const [monoLoaded] = useMono({
    JetBrainsMono_400Regular,
    JetBrainsMono_500Medium,
    JetBrainsMono_700Bold,
    JetBrainsMono_800ExtraBold,
  });
  const [chakraLoaded] = useChakra({ ChakraPetch_600SemiBold, ChakraPetch_700Bold });
  const ready = monoLoaded && chakraLoaded;

  useEffect(() => {
    if (ready) SplashScreen.hideAsync();
  }, [ready]);

  if (!ready) return null;

  return (
    <SafeAreaProvider>
      <SQLiteProvider databaseName="kitapligim.db" onInit={init}>
        <StatusBar style="light" />
        <CloudAgent />
        <Stack
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: C.bg },
            animation: 'fade',
          }}
        />
        <NoticeHost />
      </SQLiteProvider>
    </SafeAreaProvider>
  );
}
