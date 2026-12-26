// Android uygulamasının WebView'a eklediği köprü (window.ProBuddyAndroid). Yalnız uygulamanın içinde
// vardır; tarayıcıda null döner ve site her zamanki web yolunu kullanır.

export interface ProBuddyAndroidBridge {
  /** Metni telefondaki İndirilenler klasörüne dosya olarak kaydeder (WebView blob indirmesini desteklemez). */
  saveText(fileName: string, content: string): void;
  /** Metni panoya kopyalar. */
  copyText(content: string): void;
  notificationStatus?(): string;
  notificationSettings?(): void;
  testNotification?(): void;
  refreshSession?(): void;
  sharePage?(): void;
}

export function androidBridge(): ProBuddyAndroidBridge | null {
  if (typeof window === "undefined") return null;
  const bridge = (window as unknown as { ProBuddyAndroid?: Partial<ProBuddyAndroidBridge> }).ProBuddyAndroid;
  return bridge && typeof bridge.saveText === "function" && typeof bridge.copyText === "function"
    ? (bridge as ProBuddyAndroidBridge)
    : null;
}
