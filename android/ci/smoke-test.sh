#!/usr/bin/env bash
# Emülatörde duman testi (GitHub Actions): APK kurulur, açılır, ProBuddy bağlantısı uygulamada açılır,
# geri tuşu denenir; ekran görüntüleri ve ekran ağacı kaydedilir. Uygulama çökerse ya da kapanırsa test düşer.
# Kullanım: bash android/ci/smoke-test.sh <apk> <çıktı klasörü>
set -u
APK="$1"
OUT="$2"
PKG="tr.com.projearkadasim"
mkdir -p "$OUT"

shot() {
  adb exec-out screencap -p > "$OUT/$1.png"
  adb shell uiautomator dump /sdcard/ui.xml > /dev/null 2>&1 && adb shell cat /sdcard/ui.xml > "$OUT/$1.xml"
}

alive() {
  if ! adb shell pidof "$PKG" > /dev/null; then
    echo "HATA: uygulama çalışmıyor ($1)"
    adb logcat -d -v brief > "$OUT/logcat.txt"
    exit 1
  fi
}

adb install -r "$APK" || { echo "HATA: APK kurulamadı"; exit 1; }
# Bildirim izni önceden verilir: izin penceresi ekran görüntüsünü kapatmasın.
adb shell pm grant "$PKG" android.permission.POST_NOTIFICATIONS || true
adb logcat -c

echo "== açılış"
adb shell am start -W -n "$PKG/.MainActivity"
sleep 30
alive "açılış"
shot "01-ana-sayfa"
if grep -q 'Bağlantı kurulamadı' "$OUT/01-ana-sayfa.xml" 2>/dev/null; then
  echo "Emülatörün bağlantısı geç açıldı, otomatik yeniden deneme kontrol ediliyor"
  sleep 15
  shot "01-yeniden"
  if [ ! -s "$OUT/01-yeniden.xml" ] || grep -q 'Bağlantı kurulamadı' "$OUT/01-yeniden.xml"; then
    echo "Ana sayfa bağlantı ekranında kaldı"
    exit 1
  fi
fi

echo "== ProBuddy bağlantısı uygulamada açılır"
adb shell am start -W -a android.intent.action.VIEW -d "https://projearkadasim.com.tr/projeler" "$PKG"
sleep 15
alive "bağlantı"
shot "02-projeler"

echo "== oturum gerektiren sayfa giriş sayfasına yönlenir"
adb shell am start -W -a android.intent.action.VIEW -d "https://projearkadasim.com.tr/dogrulama" "$PKG"
sleep 15
alive "giriş yönlendirmesi"
shot "03-giris"

echo "== geri tuşu bir önceki sayfaya döner"
adb shell input keyevent KEYCODE_BACK
sleep 6
alive "geri tuşu"
shot "04-geri"

echo "== uygulama bağlantıları (alan adı doğrulaması)"
adb shell pm verify-app-links --re-verify "$PKG" || true
sleep 20
adb shell pm get-app-links "$PKG" | tee "$OUT/app-links.txt"

echo "== önceden verilmiş bildirim izninin kapatılması"
if [ "$(adb shell getprop ro.build.version.sdk | tr -d '\r')" -ge 33 ]; then
  adb shell pm revoke "$PKG" android.permission.POST_NOTIFICATIONS || exit 1
  adb shell am force-stop "$PKG"
  adb shell am start -W -n "$PKG/.MainActivity" > "$OUT/izin.txt" || exit 1
  sleep 5
  adb shell dumpsys window | grep 'mCurrentFocus' >> "$OUT/izin.txt"
  if grep -q 'GrantPermissionsActivity' "$OUT/izin.txt"; then
    echo "Kapatılan izin yeniden soruldu"
    exit 1
  fi
  alive "izin kapalı"
  adb shell pm grant "$PKG" android.permission.POST_NOTIFICATIONS || exit 1
fi

adb logcat -d -v brief > "$OUT/logcat.txt"
if grep -E "FATAL EXCEPTION" -A 5 "$OUT/logcat.txt" | grep -q "$PKG"; then
  echo "HATA: uygulama çöktü"
  grep -E "FATAL EXCEPTION" -A 20 "$OUT/logcat.txt"
  exit 1
fi

for name in 01-ana-sayfa 02-projeler 03-giris; do
  if [ -s "$OUT/$name.xml" ]; then
    echo "$name ekran metni: $(grep -oE 'text="[^"]{3,60}"' "$OUT/$name.xml" | head -8 | tr '\n' ' ')"
  fi
done
echo "duman testi geçti"
