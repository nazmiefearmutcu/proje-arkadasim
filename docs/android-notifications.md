# ProBuddy Android bildirimleri

APK, API 24 ve üzerindeki cihazlara kurulabilir. Canlı sitenin sertifikası için standart Android 7.1.1 veya
daha yeni bir sürüm, arayüz için güncel Android System WebView veya Chrome gerekir.
Sertifika doğrulaması başarısız olursa uygulama bağlantıyı iptal eder ve ana sayfa için güncelleme bilgisi gösterir.
Android 13 ve üzerinde sistem izni açılışta bir defa sorulur.
Kullanıcı Bildirimler veya Ayarlar ekranından izinleri ve deneme bildirimini yönetir.
Android 8 ve üzerindeki mesaj, proje ve hesap kanalları ayrı ayrı kapatılabilir.

## Teslim yolları

- Firebase etkinse uygulama giriş ve bildirim izninden sonra HTTPS üzerinden Android istemci ayarlarını alır.
  Firebase Messaging 26 uygulama kurulum kimliğini (FID) kaydeder. Sunucu FCM HTTP v1 ile yalnızca yenileme sinyali yollar.
- Hızlı iletim yoksa kullanıcı canlı bağlantıyı kendisi açabilir. Durum çubuğundan durdurulabilir.
  Bağlantı fazladan pil ve veri tüketebilir. İşletim sistemi uygulamayı sonlandırdığında bağlantı da durur.
- WorkManager, ağ erişimi varsa dönemsel kontrol yapar. Android pil yönetimi nedeniyle kesin teslim süresi yoktur.
  Telefonun zorla durdurduğu uygulama tekrar açılana kadar bildirimler kesilebilir.

Her yolda aynı oturum denetlenir. Arka plan sorguları oturum süresini uzatmaz.
Mesaj gövdesi bildirim akışına girmez. Sunucu kişi için tercih edilen adı veya kullanıcı adını kullanır.
Kilit ekranı için ayrı gizli içerik sağlanır. Aynı sohbetin yeni mesajları aynı kartta toplanır.
Çıkış oturuma bağlı cihaz kaydını kaldırır. Uygulama iznin kaldırıldığını fark ederse kaydı iptal eder.

## Sunucu ayarları

Firebase kapalıyken canlı bağlantı ve dönemsel kontrol çalışır. FCM etkinleştirilecekse mevcut
Android paketini Firebase projesine kaydet. Gönderici hizmet hesabına yalnızca
`cloudmessaging.messages.create` yetkisi ver. Aşağıdaki değişkenleri yalnızca sunucuda tanımla.

| Değişken | İçerik |
| --- | --- |
| `FCM_PROJECT_ID` | Firebase proje kimliği |
| `FCM_ANDROID_APP_ID` | Android uygulama kimliği |
| `FCM_SENDER_ID` | Proje numarası |
| `FCM_ANDROID_API_KEY` | Android istemcisi için Firebase API anahtarı |
| `FCM_CREDENTIALS_BASE64` | Gönderici hizmet hesabının Base64 kodlanmış JSON dosyası. Gizlidir. |

Sunucu yeniden başlatıldığında açık oturumlar ilk denetimde yapılandırmayı alır. Yeni APK gerekmez.
Yayın anahtarı ve gönderici hizmet hesabı dosyaları kaynak koduna ve APK içine konmamalıdır.
Canlı bağlantı bekleyicileri aynı Node.js sürecindedir. Yatay ölçeklemede ortak olay iletim sistemi gerekir.

## Test

Web projesinde `npm test`, Android dizininde `./gradlew testReleaseUnitTest lintRelease` çalıştırılır.
Android 13 ve üzerindeki boş bir test emülatöründe debug ve androidTest APK'larını kur.
Debug paketi için bildirim iznini etkinleştir ve `PhoneDeliveryTest` sınıfını çalıştır.
Bu test sentetik veri ile Android bildirim yöneticisini, kart güncellemeyi, gizli içeriği ve iptali denetler.
FCM teslimini ayrıca doğrulamak için Google Play hizmetleri etkin iki kontrollü test hesabı ve
yapılandırılmış bir Firebase projesi gerekir.
