# RACK//OS

Kişisel kitap kütüphanesi uygulaması. Android, Expo + React Native + TypeScript.

<p>
  <img src="docs/screenshots/kitaplik.png" width="200" alt="Kitaplık">
  <img src="docs/screenshots/raflar.png" width="200" alt="Raflar">
  <img src="docs/screenshots/seri.png" width="200" alt="Seri rafı">
  <img src="docs/screenshots/kitap.png" width="200" alt="Kitap detayı">
</p>

<sub>Ekran görüntüleri uygulamanın web derlemesinden, gerçek kitaplık verisiyle alındı; internet kapakları bu derlemede yüklenmediği için kapaklar renkli yer tutucu olarak görünüyor.</sub>

## Özellikler

- **Barkodla ekleme:** kamerayla ISBN okut, kitap bilgisi ve kapak Google Books / Open Library'den gelir; bulunamazsa elle ekle
- **Okuma takibi:** okunacak, okunuyor, okundu, yarım kaldı; sayfa ilerlemesi ve sistem günlüğü
- **Kitaplık listesi:** durum sekmeleri ve sayaçları, sahip filtresi (iki kişinin kitapları ayrı tutulur), sayfalama
- **Raflar:** seri, yayınevi koleksiyonu ve yazar rafları
- **Ödünç takibi:** kime, ne zaman, ne zaman dönecek
- **Alıntılar:** sayfa numarasıyla kaydet, tek dokunuşla Instagram hikâyesi olarak paylaş
- **İstatistik:** okunan sayfa, raf dağılımı, yıllık hedef
- **Kapak:** fotoğraf çek, galeriden seç ya da kitap rengi belirle

## Veri

- Tüm veri telefonda, **SQLite**'ta tutulur.
- İsteğe bağlı **bulut yedek** (Firebase Auth + Firestore): açılışta ve çıkışta otomatik, son 7 günün yedeği saklanır, geri yükleme öncesi mevcut hâl ayrıca yedeklenir.
- **Dışa / içe aktarma:** tüm kitaplık tek JSON dosyası olarak paylaşılabilir; içe aktarma yalnızca rafları günceller.

## Teknoloji

- Expo SDK 58, React Native 0.88, expo-router
- TypeScript
- expo-sqlite, expo-camera, expo-image-picker, expo-file-system
- Firebase (Auth, Firestore)
- pnpm

## Kurulum

```bash
pnpm install
npx expo start          # geliştirme
npx tsc --noEmit        # tip kontrolü
npx expo lint           # lint
```

## Derleme

APK yerelde derlenir (bulut derleme kullanılmıyor):

```bash
npx expo prebuild -p android --clean
cd android && ./gradlew assembleRelease
adb install -r app/build/outputs/apk/release/app-release.apk
```

Windows'ta uzun klasör yolu Gradle'ı bozabilir; projeyi kısa bir yola (ör. `C:\b\r`) kopyalayıp orada derlemek gerekir. Ayrıntılı adımlar `CLAUDE.md`'de.

Sadece JS/TS değişikliklerinde yeni APK gerekmez, OTA güncelleme yeterli:

```bash
npx eas-cli@latest update --channel production --environment production --platform android --message "<değişiklik>"
```

## Yapı

```
src/app/            ekranlar (expo-router)
  index.tsx         kitaplık, sekmeler, sayfalama, sistem günlüğü
  arama.tsx         arama ve sıralama
  tara.tsx          barkod tarama, elle ISBN, "zaten var" uyarısı
  elle-ekle.tsx     bulunamayan kitabı elle ekleme
  kitap/[id].tsx    kitap detayı (durum, sayfa, ödünç, kapak, raflar, his, alıntı, not)
  odunc/[id].tsx    ödünç verme
  raflar.tsx        raf görünümü
  istatistik.tsx    istatistik ekranı
  alintilar.tsx     tüm alıntılar
  yedek.tsx         bulut yedek, dışa / içe aktarma
src/components/     tema bileşenleri (kesik köşeli kartlar, rozetler, sheet'ler, alıntı hikâyesi)
src/lib/            veritabanı, ISBN arama, kapaklar, bulut yedek, dışa / içe aktarma
src/theme.ts        renkler ve rozet paleti
```

## Lisans

MIT
