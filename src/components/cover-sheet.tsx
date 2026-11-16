import { useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';

import { Alert } from '@/components/notice';
import { pickCover, saveRemoteCover } from '@/lib/covers';
import { COVER_COLORS } from '@/lib/format';
import { lookupIsbn } from '@/lib/isbn';
import { C, F } from '@/theme';

import { Divider, Display, GhostButton, IconCam, IconImage, IconRefresh, IconTrash, SectionLabel, Sheet, T } from './ui';

interface Props {
  visible: boolean;
  onClose: () => void;
  isbn: string | null;
  hasCover: boolean;
  color: string;
  /** New stored cover uri. The caller deletes the old file if it owned one. */
  /** source: the internet address for downloaded covers, null for photos and removal */
  onCover: (uri: string | null, source: string | null) => void;
  onColor: (color: string) => void;
}

export function CoverSheet({ visible, onClose, isbn, hasCover, color, onCover, onColor }: Props) {
  const [busy, setBusy] = useState(false);

  const pick = async (source: 'camera' | 'gallery') => {
    const uri = await pickCover(source);
    if (uri) {
      onCover(uri, null);
      onClose();
    }
  };

  const refetch = async () => {
    if (!isbn) return;
    setBusy(true);
    try {
      const r = await lookupIsbn(isbn);
      if (!r?.coverUrl) {
        Alert.alert('Kapak bulunamadı', 'Bu ISBN için internette kapak yok. Fotoğrafını çekebilirsin.');
        return;
      }
      onCover(await saveRemoteCover(r.coverUrl), r.coverUrl);
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet visible={visible} onClose={onClose}>
      <Display style={{ fontSize: 20, textAlign: 'center', color: C.white }}>KAPAĞI DEĞİŞTİR</Display>
      <GhostButton label="FOTOĞRAF ÇEK" icon={<IconCam color={C.text2} />} onPress={() => pick('camera')} />
      <GhostButton label="GALERİDEN SEÇ" icon={<IconImage />} onPress={() => pick('gallery')} />
      {isbn ? (
        <GhostButton
          label={busy ? 'ARANIYOR…' : 'İNTERNETTEN TEKRAR BUL'}
          icon={busy ? <ActivityIndicator color={C.cyan} size="small" /> : <IconRefresh />}
          onPress={refetch}
          disabled={busy}
        />
      ) : null}
      {hasCover ? (
        <GhostButton
          danger
          label="KAPAĞI KALDIR"
          icon={<IconTrash />}
          onPress={() => {
            onCover(null, null);
            onClose();
          }}
        />
      ) : null}
      <Divider />
      <SectionLabel>KAPAK YOKKEN RENK</SectionLabel>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {COVER_COLORS.map((c) => (
          <Pressable
            key={c}
            accessibilityLabel={`Renk ${c}`}
            onPress={() => onColor(c)}
            style={{ flex: 1, height: 34, backgroundColor: c, borderWidth: c === color ? 2 : 0, borderColor: C.cyan }}
          />
        ))}
      </View>
      <T style={{ fontSize: 10, color: C.muted, textAlign: 'center' }}>başlık + yazar bu renkte kapağa yazılır</T>
      <Pressable onPress={onClose} style={{ alignItems: 'center', paddingVertical: 10 }}>
        <T style={{ fontFamily: F.monoBold, fontSize: 12, color: C.muted2 }}>VAZGEÇ</T>
      </Pressable>
    </Sheet>
  );
}
