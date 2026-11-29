// Tarayıcı güvenlik başlıkları. İçerik güvenlik politikası (CSP) her istekte yeni bir nonce ile
// middleware'de kurulur; Next.js istek başlığındaki nonce'u kendi betiklerine ekler. Diğer başlıklar
// sabittir ve next.config.ts içinden her yanıta eklenir.

/** Nonce: 16 rastgele bayt, base64. Web Crypto, middleware'in her çalışma zamanında vardır. */
export function createNonce(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

/**
 * İçerik güvenlik politikası. Betikler yalnız bu isteğin nonce'unu taşıyorsa çalışır ('strict-dynamic' ile
 * onların yüklediği parçalar da); dışarıdan betik, eklenti, çerçeveleme ve başka siteye form gönderimi kapalıdır.
 * Satır içi stil açıktır: bileşenler `style` özniteliği kullanır ve bu XSS için betik kadar tehlikeli değildir.
 * Geliştirmede React hata ayıklaması `eval`, sıcak yenileme WebSocket ister.
 */
export function contentSecurityPolicy(nonce: string, { dev = false }: { dev?: boolean } = {}): string {
  const directives: Array<[string, string[]]> = [
    ["default-src", ["'self'"]],
    ["script-src", ["'self'", `'nonce-${nonce}'`, "'strict-dynamic'", ...(dev ? ["'unsafe-eval'"] : [])]],
    ["style-src", ["'self'", "'unsafe-inline'"]],
    ["img-src", ["'self'", "data:", "blob:"]],
    ["font-src", ["'self'", "data:"]],
    ["connect-src", ["'self'", ...(dev ? ["ws:", "wss:"] : [])]],
    ["media-src", ["'self'"]],
    ["worker-src", ["'self'", "blob:"]],
    ["manifest-src", ["'self'"]],
    ["object-src", ["'none'"]],
    ["frame-src", ["'none'"]],
    ["frame-ancestors", ["'none'"]],
    ["base-uri", ["'self'"]],
    ["form-action", ["'self'"]],
  ];
  return directives.map(([name, values]) => `${name} ${values.join(" ")}`).join("; ");
}

/** Her yanıta eklenen sabit başlıklar (next.config.ts `headers()`). */
export const STATIC_SECURITY_HEADERS: ReadonlyArray<{ key: string; value: string }> = [
  // Site yalnız HTTPS ile açılır (Caddy sertifikayı yönetir). HTTP yanıtlarında tarayıcı bu başlığı yok sayar.
  // includeSubDomains bilerek yok: alan adının HTTPS'siz başka bir alt alanı varsa onu kilitlemesin.
  { key: "Strict-Transport-Security", value: "max-age=31536000" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  // Eski tarayıcılar için çerçeveleme yasağı (yenileri CSP frame-ancestors'a bakar).
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  { key: "X-DNS-Prefetch-Control", value: "off" },
];
