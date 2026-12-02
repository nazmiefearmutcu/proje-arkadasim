# Oracle Cloud Always Free üzerinde yayınlama

Always Free kaynakları süresizdir: VM 7/24 açık kalır, disk kalıcıdır. Oracle yine de bir çalışma süresi
garantisi (SLA) vermez ve uzun süre boşta kalan Always Free VM'leri geri alabileceğini belirtir; site trafik
aldıkça bu olmaz.

## 1. Hesap ve VM (senin yapman gereken adımlar)

1. <https://www.oracle.com/cloud/free/> adresinden hesap aç. Kart doğrulaması istenir, ücret alınmaz.
   Ana bölge (home region) sonradan değişmez; kapasitesi bol bir bölge seç (ör. Frankfurt).
2. **Compute → Instances → Create instance**
   - Image: **Ubuntu 24.04** (ya da 22.04)
   - Shape: **VM.Standard.A1.Flex** (Ampere, Always Free) — 2 OCPU, 12 GB bellek yeterli.
     "Out of capacity" hatası alırsan başka bir Availability Domain dene ya da birkaç saat sonra tekrar dene.
   - SSH anahtarını indir ya da kendi açık anahtarını ekle.
   - Public IPv4 adresi atanmış olsun.
3. **Networking → Virtual cloud networks → (VCN) → Security Lists → Default** içine iki **Ingress** kuralı ekle:
   kaynak `0.0.0.0/0`, TCP, hedef port **80** ve **443**.

## 2. Kurulum (tek komut)

VM'e bağlan (`ssh ubuntu@<IP>`) ve çalıştır:

```bash
curl -fsSL https://raw.githubusercontent.com/nazmiefearmutcu/proje-arkadasim/main/deploy/oracle-setup.sh -o setup.sh && bash setup.sh
```

Betik Docker'ı kurar, 80/443 portlarını açar, kodu indirir ve sana üç şey sorar:

- **Alan adı:** Boş bırakırsan `<ip>.sslip.io` kullanılır (ücretsiz, HTTPS çalışır).
- **OpenAI API anahtarı:** Boş bırakırsan bütün belgeler manuel incelemeye düşer.
- **SMTP adresi:** Boş bırakırsan şifre sıfırlama e-postası gönderilemez.

Ayarlar `~/proje-arkadasim/.env.production` dosyasında durur; anahtarlar git'e girmez.

## 3. Editör hesabı

Sistemde tek bir editör hesabı olur; öğrenci hesabından ayrıdır ve kendi paneli (`/editor`) vardır.
VM'de:

```bash
cd ~/proje-arkadasim && sudo docker compose --env-file .env.production exec app npm run editor -- <e-posta>
```

Komut 30 dakika geçerli, tek kullanımlık bir parola belirleme bağlantısı yazdırır. Bağlantıyı açıp
parolanı belirle, sonra `/giris` ile gir. Editörü değiştirmek için komutun sonuna `--replace` ekle (eski
editör hesabı silinir). Parolayı unutursan aynı komutu aynı e-postayla yeniden çalıştır.

Bir kullanıcı (editör dahil) iki adımlı doğrulama telefonunu ve kurtarma kodlarını kaybederse, isteğin hesap
sahibinden geldiğini doğruladıktan sonra:

```bash
cd ~/proje-arkadasim && sudo docker compose --env-file .env.production exec app npm run reset-2fa -- <e-posta>
```

## Güncelleme, yedek, kayıtlar

- Güncelleme: `bash ~/proje-arkadasim/deploy/oracle-setup.sh` (önce yedek alır, sonra derler; eski imajları
  ve 3 GB'ı aşan derleme önbelleğini temizler).
- Kayıtlar: `cd ~/proje-arkadasim && sudo docker compose --env-file .env.production logs -f app`
- Uygulama kapsayıcıda root değil, ayrıcalıksız `node` kullanıcısıyla (uid 1000) çalışır.

### Yedekler

Kurulum betiği her gece 03:30'da (Türkiye saati) ve her güncellemeden önce `deploy/backup.sh` çalıştırır:

- `prod-<tarih>.db.gz`: veritabanının tutarlı kopyası (SQLite `.backup`, bütünlük denetimiyle).
- `storage-<tarih>.tar.gz`: profil fotoğrafları ve proje görselleri.
- `env-<tarih>`: ayar dosyası (`.env.production`). `DOC_HASH_PEPPER` ve `TWO_FACTOR_KEY` kaybolursa belge özetleri
  eşleşmez ve iki adımlı doğrulama sırları çözülemez; veritabanı yedeği tek başına yetmez.

Yedekler `/var/backups/proje-arkadasim` içinde, yalnız root'un okuyabileceği şekilde durur. 14 günden eskileri
silinir. Elle yedek: `sudo bash ~/proje-arkadasim/deploy/backup.sh`. Kayıt: `/var/log/proje-arkadasim-backup.log`.

Bu yedekler aynı VM üzerindedir: yanlış silme ya da bozuk güncellemeye karşı korur, VM'in kaybına karşı
korumaz. Ara sıra bir kopyayı kendi bilgisayarına al:

```bash
# VM'de: yedeği ubuntu kullanıcısının okuyabileceği yere kopyala
sudo cp /var/backups/proje-arkadasim/prod-<tarih>.db.gz ~ && sudo chown ubuntu ~/prod-<tarih>.db.gz
# Kendi bilgisayarında
scp ubuntu@<IP>:prod-<tarih>.db.gz .
```

Geri yükleme (örnek: veritabanı):

```bash
cd ~/proje-arkadasim
sudo docker compose --env-file .env.production stop app
D=$(sudo docker volume inspect proje-arkadasim_app-data -f '{{.Mountpoint}}')
sudo sh -c "gunzip -c /var/backups/proje-arkadasim/prod-<tarih>.db.gz > $D/prod.db && chown 1000:1000 $D/prod.db"
sudo docker compose --env-file .env.production start app
```

Yüklenen dosyalar için: `S=$(sudo docker volume inspect proje-arkadasim_app-storage -f '{{.Mountpoint}}')`,
sonra `sudo tar -xzf /var/backups/proje-arkadasim/storage-<tarih>.tar.gz -C $S && sudo chown -R 1000:1000 $S`.

Canlıya çıkmadan önce README'deki KVKK kontrol listesini tamamla (veri sorumlusu bilgileri, avukat görüşü,
OpenAI ile standart sözleşme, sunucunun bulunduğu ülkeye aktarımın dayanağı).
