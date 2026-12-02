#!/usr/bin/env bash
# ProBuddy — Oracle Cloud Always Free (Ubuntu 22.04/24.04) tek komutluk kurulum.
# Kullanım (VM'de):  curl -fsSL https://raw.githubusercontent.com/nazmiefearmutcu/proje-arkadasim/main/deploy/oracle-setup.sh -o setup.sh && bash setup.sh
# Tekrar çalıştırmak güvenlidir: kodu günceller, ayarları korur, yeniden derler.
set -euo pipefail

# Betiğin şu anki içeriği. Aşağıdaki git pull betiğin kendisini değiştirirse bash eski içeriği çalıştırmaya
# devam eder (git dosyayı yenisiyle değiştirir, bash eski dosyayı okur); o yüzden yeni sürüm baştan çalıştırılır.
SELF_SUM="$(sha256sum "$0" | cut -d' ' -f1)"

REPO="https://github.com/nazmiefearmutcu/proje-arkadasim.git"
DIR="$HOME/proje-arkadasim"

echo "==> Paketler (Docker, git)"
# Etkileşimsiz kurulum: iptables-persistent "kuralları kaydet?" sorusu betiği bekletmesin.
APT="sudo DEBIAN_FRONTEND=noninteractive apt-get"
$APT update -y
$APT install -y docker.io docker-compose-v2 git openssl sqlite3 iptables-persistent || \
  $APT install -y docker.io docker-compose-plugin git openssl sqlite3 iptables-persistent
sudo systemctl enable --now docker

echo "==> SSH: yalnız anahtarla giriş, root girişi kapalı"
# sshd her ayar için ilk okuduğu değeri kullanır; 10- öneki bu dosyayı bulut imajının ayarlarından önce okutur.
SSHD_DROPIN=/etc/ssh/sshd_config.d/10-proje-arkadasim.conf
if [ ! -f "$SSHD_DROPIN" ]; then
  printf 'PasswordAuthentication no\nKbdInteractiveAuthentication no\nPermitRootLogin no\n' | sudo tee "$SSHD_DROPIN" >/dev/null
  # Ayar dosyası geçersizse geri alınır; bağlantıyı kesecek bir ayar bırakılmaz.
  if sudo sshd -t; then sudo systemctl reload ssh 2>/dev/null || true; else sudo rm -f "$SSHD_DROPIN"; fi
fi

echo "==> Takas alanı (küçük VM'lerde derleme belleği için 2 GB)"
if ! swapon --show | grep -q /swapfile; then
  sudo fallocate -l 2G /swapfile && sudo chmod 600 /swapfile && sudo mkswap /swapfile && sudo swapon /swapfile
  echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab >/dev/null
fi

echo "==> Güvenlik duvarı: 80 ve 443 (Oracle Ubuntu imajları varsayılan olarak kapatır)"
for port in 80 443; do
  if ! sudo iptables -C INPUT -p tcp --dport "$port" -m state --state NEW -j ACCEPT 2>/dev/null; then
    # İzin, imajdaki "geri kalanı reddet" kuralının ÖNÜNE girmeli; arkasına giren kural hiç çalışmaz.
    REJECT_AT="$(sudo iptables -L INPUT --line-numbers -n | awk '$2 == "REJECT" {print $1; exit}')"
    if [ -n "$REJECT_AT" ]; then
      sudo iptables -I INPUT "$REJECT_AT" -p tcp --dport "$port" -m state --state NEW -j ACCEPT
    else
      sudo iptables -A INPUT -p tcp --dport "$port" -m state --state NEW -j ACCEPT
    fi
  fi
done
sudo netfilter-persistent save >/dev/null 2>&1 || true

echo "==> Kod"
if [ -d "$DIR/.git" ]; then git -C "$DIR" pull --ff-only; else git clone "$REPO" "$DIR"; fi
if [ "$(sha256sum "$DIR/deploy/oracle-setup.sh" | cut -d' ' -f1)" != "$SELF_SUM" ] && [ -z "${PROBUDDY_SETUP_REEXEC:-}" ]; then
  echo "==> Kurulum betiği güncellendi; yeni sürüm baştan çalıştırılıyor"
  PROBUDDY_SETUP_REEXEC=1 exec bash "$DIR/deploy/oracle-setup.sh"
fi
cd "$DIR"

ENV_FILE=".env.production"
if [ ! -f "$ENV_FILE" ]; then
  echo "==> İlk kurulum ayarları"
  PUBLIC_IP="$(curl -fsS https://api.ipify.org || true)"
  DEFAULT_SITE="${PUBLIC_IP//./-}.sslip.io"
  read -r -p "Alan adı (boş bırakırsan ${DEFAULT_SITE}): " SITE
  SITE="${SITE:-$DEFAULT_SITE}"
  read -r -s -p "OpenAI API anahtarı (boş bırakırsan belgeler manuel incelemeye düşer): " OPENAI_KEY; echo
  read -r -p "SMTP adresi (smtps://kullanici:sifre@sunucu:465, boş bırakılabilir): " SMTP
  umask 077
  cat > "$ENV_FILE" <<CONF
SITE_ADDRESS=${SITE}
APP_URL=https://${SITE}
NODE_ENV=production
VERIFICATION_MODE=editor
VERIFIER_PROVIDER=openai
OPENAI_API_KEY=${OPENAI_KEY}
OPENAI_MODEL=gpt-5.6-luna
OPENAI_REASONING_EFFORT=low
DOC_HASH_PEPPER=$(openssl rand -hex 32)
SMTP_URL=${SMTP}
LOGIN_LOG_RETENTION_DAYS=365
CONF
  echo "Ayarlar $DIR/$ENV_FILE dosyasına yazıldı (yalnız sen okuyabilirsin)."
fi

# Sonradan eklenen zorunlu anahtarlar: eski kurulumların ayar dosyasında yoksa bir kez üretilir.
# TWO_FACTOR_KEY iki adımlı doğrulama sırlarını şifreler; değişirse açık iki adımlı doğrulamalar çözülemez.
if ! grep -q '^TWO_FACTOR_KEY=.' "$ENV_FILE"; then
  echo "==> İki adımlı doğrulama anahtarı üretiliyor"
  sed -i '/^TWO_FACTOR_KEY=/d' "$ENV_FILE"
  echo "TWO_FACTOR_KEY=$(openssl rand -hex 32)" >> "$ENV_FILE"
fi

echo "==> Güncelleme öncesi yedek"
# Yeni sürüm açılışta veritabanı göçü uygulayabilir; önce mevcut veri yedeklenir.
if sudo docker volume inspect proje-arkadasim_app-data >/dev/null 2>&1; then
  sudo bash "$DIR/deploy/backup.sh"
fi

echo "==> Derleme (ilk seferde birkaç dakika sürer)"
# Derleme, yazı tiplerini Google Fonts'tan indirir; ara sıra gelen bozuk bir yanıt derlemeyi düşürür.
# Böyle geçici hatalar için üç kez denenir. Derleme başarısız olursa çalışan sürüm olduğu gibi kalır.
for attempt in 1 2 3; do
  if sudo docker compose --env-file "$ENV_FILE" build; then break; fi
  if [ "$attempt" = 3 ]; then echo "Derleme üç denemede de başarısız oldu; çalışan sürüm değişmedi." >&2; exit 1; fi
  echo "Derleme başarısız (deneme $attempt/3); 20 saniye sonra yeniden denenecek."
  sleep 20
done

echo "==> Veri klasörlerinin sahipliği"
# Uygulama root değil, imajdaki "node" kullanıcısıyla çalışır. Eski kurulumlarda root'a ait kalan
# veritabanı ve yükleme birimleri ona devredilir (her seferinde çalışır, zararsızdır).
sudo docker compose --env-file "$ENV_FILE" run --rm --no-deps --user root app \
  chown -R node:node /data /app/storage

echo "==> Başlatma"
sudo docker compose --env-file "$ENV_FILE" up -d

echo "==> Günlük yedek (her gece 03:30 Türkiye saati, son 14 gün)"
# Sunucu saati UTC'dir (Oracle imajları); 00:30 UTC = 03:30 Türkiye.
sudo tee /etc/cron.d/proje-arkadasim-backup >/dev/null <<CRON
SHELL=/bin/bash
PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
30 0 * * * root bash $DIR/deploy/backup.sh >> /var/log/proje-arkadasim-backup.log 2>&1
CRON

echo "==> Eski imajlar ve derleme önbelleği temizleniyor"
# Her derleme yeni bir imaj ve önbellek bırakır; temizlenmezse disk birkaç güncellemede dolar.
sudo docker image prune -f >/dev/null
sudo docker builder prune -f --keep-storage 3GB >/dev/null

SITE_NOW="$(grep '^SITE_ADDRESS=' "$ENV_FILE" | cut -d= -f2-)"
echo
echo "Hazır: https://${SITE_NOW}  (HTTPS sertifikası ilk istekte birkaç saniyede alınır)"
echo "Editör hesabı (tek hesap, parola belirleme bağlantısı yazdırır):"
echo "  cd $DIR && sudo docker compose --env-file $ENV_FILE exec app npm run editor -- <e-posta>"
echo "Güncelleme: bash $DIR/deploy/oracle-setup.sh"
echo "Yedekler: /var/backups/proje-arkadasim (geri yükleme: deploy/ORACLE.md)"
