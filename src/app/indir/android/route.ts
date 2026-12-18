import { androidApkUrl } from "@/config/mobile-app";

export const dynamic = "force-dynamic";

/** Android uygulamasının güncel APK'sına yönlendirir (sabit, paylaşılabilir indirme adresi). */
export function GET(): Response {
  return new Response(null, {
    status: 302,
    headers: { Location: androidApkUrl(), "Cache-Control": "no-store" },
  });
}
