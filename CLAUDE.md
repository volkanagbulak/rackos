# RACK//OS — Claude için çalışma notları

Uygulama: **RACK//OS** · klasör: `Projeler\mobil\rackos` · paket: `com.kitapligim.app`
Expo SDK 58 · React Native 0.88 · Android

## Kurallar
- Kod değişikliklerini **doğrudan bu proje klasöründeki dosyalara** yaz; kullanıcıya yapıştırılacak kod verme.
- **Asla `C:\b\...` build klasöründe kod düzenleme.** Orası her build'de projeden kopyalanır ve build sonunda silinir.
- **Commit atma.** Commit'leri kullanıcı kendisi atar; Claude commit geçmişinde görünmemeli.
- Değişiklik bittikten sonra aşağıdaki iki yoldan **uygun olanın** komutunu ver.

## Paket yöneticisi: pnpm
Bu proje **npm değil pnpm** kullanır (`pnpm-lock.yaml`, `.npmrc` içinde `node-linker=hoisted`).
- Paket kurmak: `pnpm install` · paket eklemek: `pnpm add <paket>` · Expo paketi eklemek: `npx expo install <paket>`
- `npm install` çalıştırma, `package-lock.json` oluşturma.

## Hangisi: Update mi, Build mi?
- **Sadece JS/TS, stil, metin, görsel (assets) değiştiyse → UPDATE** (OTA, telefona anında gelir).
- **Native taraf değiştiyse → BUILD**: yeni bir `expo-*` / native paket eklendi ya da sürümü değişti,
  `app.json`'da plugin, izin, ikon, splash, paket adı veya sürüm değişti, `plugins/` klasörü değişti.
  Build sonrası yeni özellikleri OTA ile göndermek için de önce bu build telefonda olmalı.
- Emin değilsen BUILD öner ve nedenini bir cümleyle söyle.

## UPDATE (OTA)
Proje klasöründe (PowerShell):
```powershell
npx eas-cli@latest update --channel production --environment production --platform android --message "<değişikliğin kısa Türkçe özeti>"
```
`--message` her seferinde yapılan değişikliğe göre doldurulur.

## BUILD (yerel, telefona kur)
Windows'ta uzun klasör yolu Gradle'ı bozduğu için proje önce kısa bir yola (`C:\b\r`) kopyalanır,
orada derlenir, APK telefona kurulur ve projenin `dist\` klasörüne kopyalanır, **sonra build klasörü silinir.**
Proje klasöründe PowerShell aç ve çalıştır:
```powershell
$P = (Get-Location).Path
$B = "C:\b\r"
if (Test-Path "$B\android") { Push-Location "$B\android"; .\gradlew --stop; Pop-Location }
if (Test-Path "$P\app.json") { robocopy $P $B /MIR /XD node_modules android dist .git .expo /NFL /NDL /NJH /NJS /NP; cd $B } else { Write-Host "DUR: proje klasöründe değilsin -> $P" -ForegroundColor Red }
pnpm install --frozen-lockfile
npx expo prebuild -p android --clean
cd android
Add-Content gradle.properties "`norg.gradle.jvmargs=-Xmx4096m -XX:MaxMetaspaceSize=1536m"
.\gradlew assembleRelease
adb install -r app\build\outputs\apk\release\app-release.apk
New-Item -ItemType Directory -Force "$P\dist" | Out-Null
Copy-Item app\build\outputs\apk\release\app-release.apk "$P\dist\rackos.apk" -Force
.\gradlew --stop
adb kill-server
cd $P
Get-Process java -ErrorAction SilentlyContinue | Stop-Process -Force
Remove-Item $B -Recurse -Force
```
- `robocopy` her build'de projenin **güncel** halini kopyalar (eski kodla build alınmaz); `node_modules` kopyalanmaz.
- `pnpm install` paketleri ortak pnpm deposundan bağlar (aynı diskte olduğu için saniyeler sürer, ek yer kaplamaz).
- Son satır build klasörünü siler; Gradle'ın genel önbelleği (`%USERPROFILE%\.gradle`) durduğu için sonraki build yine hızlıdır.
- robocopy satırındaki kontrol, komutlar yanlışlıkla ana klasörde (`~`) çalıştırılırsa robocopy'nin bütün kullanıcı profilini kopyalamasını engeller.
- `adb kill-server` ve java'yı kapatma: adb ve Gradle build klasörünü açık tuttuğu için onlar kapanmadan `C:\b\r` silinemiyor.
- `adb` bulunamazsa: `Projeler\araclar\platform-tools\adb.exe` kullan.
