# RACK//OS

Kişisel kitap kütüphanesi: barkodla ISBN tarama, okuma durumları, raflar, ödünç takibi, alıntılar ve istatistik.
Veriler sadece telefonda (SQLite) tutulur, sunucu yok.

## Gerekenler

- Node.js 20 veya üstü
- APK için ücretsiz bir Expo hesabı (https://expo.dev/signup)

Editör açmana gerek yok, her şey terminalden.

## 1. Kurulum

```bash
cd kitapligim
pnpm install
```

## 2a. APK al (önerilen, Android Studio gerekmez)

```bash
npx eas-cli@latest login
npx eas-cli@latest build -p android --profile apk
```

- İlk çalıştırmada "Create a new EAS project?" → **Y**, "Generate a new Android Keystore?" → **Y**.
- Derleme Expo'nun sunucusunda yapılır (10–15 dk). Bitince terminalde bir link ve QR çıkar.
- Linki telefonda aç, APK'yı indir, kur. Android "bilinmeyen kaynaklardan yükleme" izni isteyebilir.

Sonraki güncellemelerde sadece ikinci komutu tekrar çalıştırman yeterli.

## 2b. Hızlı deneme (APK'sız)

Telefona Play Store'dan **Expo Go** kur, sonra:

```bash
npx expo start
```

Çıkan QR'ı Expo Go ile okut. Kamera, galeri ve veritabanı Expo Go'da da çalışır.

## 2c. Android Studio kuruluysa (USB ile telefona)

```bash
npx expo run:android --variant release
```

## Kontroller

```bash
npx tsc --noEmit   # tip kontrolü
npx expo lint      # lint
```

## Yapı

```
src/app/            ekranlar (expo-router)
  index.tsx         kitaplık + sistem günlüğü
  arama.tsx         arama ve sıralama
  tara.tsx          barkod tarama, elle ISBN, "zaten var" uyarısı
  elle-ekle.tsx     bulunamayan kitabı elle ekleme
  kitap/[id].tsx    kitap detayı (durum, sayfa, ödünç, kapak, raflar, his, alıntı, not)
  odunc/[id].tsx    ödünç verme
  raflar.tsx        rack görünümü
  istatistik.tsx    HUD istatistik ekranı
  alintilar.tsx     tüm alıntılar
src/components/     tema bileşenleri (kesik köşeli kutular, rozetler, sheet'ler)
src/lib/            veritabanı, ISBN arama (Google Books + Open Library), kapak dosyaları
src/theme.ts        renkler ve rozet paleti
```
