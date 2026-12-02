#!/usr/bin/env bash
# ProBuddy — yedek: SQLite veritabanının tutarlı bir kopyası ve yüklenen dosyalar (profil fotoğrafları,
# proje görselleri). oracle-setup.sh bunu her gece cron ile ve her güncellemeden önce çalıştırır.
# Elle:  sudo bash ~/proje-arkadasim/deploy/backup.sh
# Geri yükleme adımları deploy/ORACLE.md içinde.
set -euo pipefail

DEST="${BACKUP_DIR:-/var/backups/proje-arkadasim}"
KEEP_DAYS="${BACKUP_KEEP_DAYS:-14}"
PROJECT="${COMPOSE_PROJECT:-proje-arkadasim}"

volume_path() { docker volume inspect "${PROJECT}_$1" --format '{{.Mountpoint}}'; }

DATA="$(volume_path app-data)"
STORAGE="$(volume_path app-storage)"
if [ ! -f "$DATA/prod.db" ]; then
  echo "$(date -Is) Veritabanı henüz yok; yedek atlandı."
  exit 0
fi

# Yedekler kişisel veri içerir: klasör ve dosyalar yalnız root tarafından okunabilir.
umask 077
mkdir -p "$DEST"
chmod 700 "$DEST"
STAMP="$(date +%F-%H%M)"

# .backup, uygulama yazarken bile tutarlı bir kopya alır (düz dosya kopyası yarım yazılmış bir sayfa
# yakalayabilir). Kaynak salt okunur açılır; böylece canlı veritabanının yanına root'a ait dosya düşmez.
sqlite3 -readonly "$DATA/prod.db" ".backup '$DEST/prod-$STAMP.db'"
if [ "$(sqlite3 "$DEST/prod-$STAMP.db" 'PRAGMA integrity_check;')" != "ok" ]; then
  echo "$(date -Is) Yedek bütünlük denetiminden geçmedi: $DEST/prod-$STAMP.db" >&2
  exit 1
fi
gzip -f "$DEST/prod-$STAMP.db"

# OCR dil dosyaları (tessdata) gerektiğinde yeniden indirilir; yedeğe alınmaz.
tar -czf "$DEST/storage-$STAMP.tar.gz" -C "$STORAGE" --exclude=./tessdata .

# Ayar dosyası: veritabanı tek başına yetmez. DOC_HASH_PEPPER ve TWO_FACTOR_KEY kaybolursa belge özetleri
# eşleşmez ve iki adımlı doğrulama sırları çözülemez. Gizli anahtarlar içerir; yalnız root okur.
ENV_SRC="$(cd "$(dirname "$0")/.." && pwd)/.env.production"
if [ -f "$ENV_SRC" ]; then
  cp "$ENV_SRC" "$DEST/env-$STAMP"
  chmod 600 "$DEST/env-$STAMP"
fi

find "$DEST" -maxdepth 1 -type f \( -name 'prod-*.db.gz' -o -name 'storage-*.tar.gz' -o -name 'env-*' \) \
  -mtime +"$KEEP_DAYS" -delete
echo "$(date -Is) Yedek alındı: $DEST/prod-$STAMP.db.gz, $DEST/storage-$STAMP.tar.gz, $DEST/env-$STAMP"
