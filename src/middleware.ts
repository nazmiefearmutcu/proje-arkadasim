import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, sessionCookieOptions } from "@/lib/auth/cookie";
import { renewSessionByToken } from "@/lib/auth/renew";
import { contentSecurityPolicy, createNonce } from "@/lib/security-headers";

// Kayan oturum yenilemesi veritabanı erişir; bu yüzden Node çalışma zamanında çalışır. Çerez
// yalnızca middleware (ve Server Action / Route Handler) yanıtında yazılabildiği için sayfa
// gezintisi de süreyi uzatır.
export const runtime = "nodejs";

export const config = {
  // Statik dosyalar, uygulama simgeleri, paylaşım görseli, manifest, robots/sitemap ve iki rota hariç her istek:
  // - /api/verification: Node middleware'i gövdeyi kopyalar ve varsayılan 10 MB sınırında keser; bu,
  //   MAX_DOCUMENT_BYTES'a eşit olduğu için sınıra yakın belgeler bozuk multipart'a dönüşürdü.
  // - /api/avatar, /api/project-images: herkese açık, önbelleğe alınan yanıtlara Set-Cookie eklenmemeli.
  // Mobil arka plan istekleri oturumu doğrular, kullanıcı yokken giriş süresini uzatmaz.
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|icon.svg|icon.png|apple-icon.png|opengraph-image|manifest.webmanifest|robots.txt|sitemap.xml|api/avatar|api/project-images|api/verification|api/me/mobile).*)",
  ],
};

export async function middleware(req: NextRequest): Promise<NextResponse> {
  // İçerik güvenlik politikası: her istekte yeni nonce. Next.js nonce'u istek başlığındaki CSP'den okuyup
  // kendi betiklerine ekler; tarayıcı yanıt başlığındaki CSP'yi uygular.
  const csp = contentSecurityPolicy(createNonce(), { dev: process.env.NODE_ENV !== "production" });
  const requestHeaders = new Headers(req.headers);
  requestHeaders.set("Content-Security-Policy", csp);
  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set("Content-Security-Policy", csp);

  const token = req.cookies.get(SESSION_COOKIE)?.value;
  if (!token) return response;

  try {
    const outcome = await renewSessionByToken(token);
    if (outcome.kind === "renewed") {
      response.cookies.set(SESSION_COOKIE, token, sessionCookieOptions(outcome.expiresAt));
    } else if (outcome.kind === "expired" || outcome.kind === "none") {
      response.cookies.delete(SESSION_COOKIE);
    }
  } catch {
    // Veritabanı geçici olarak erişilemezse çerze dokunma; oturum okuması kendi hatasını yönetir.
  }
  return response;
}
