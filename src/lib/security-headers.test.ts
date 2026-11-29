import { describe, expect, it } from "vitest";
import { STATIC_SECURITY_HEADERS, contentSecurityPolicy, createNonce } from "./security-headers";

function directive(csp: string, name: string): string[] | undefined {
  const part = csp.split("; ").find((item) => item.startsWith(`${name} `));
  return part?.split(" ").slice(1);
}

describe("createNonce", () => {
  it("her çağrıda farklı, 16 baytlık base64 değer üretir", () => {
    const first = createNonce();
    const second = createNonce();
    expect(first).not.toBe(second);
    expect(first).toMatch(/^[A-Za-z0-9+/]{22}==$/);
  });
});

describe("contentSecurityPolicy", () => {
  it("betikleri yalnız nonce ile çalıştırır; satır içi betik ve eval üretimde kapalıdır", () => {
    const script = directive(contentSecurityPolicy("abc123"), "script-src");
    expect(script).toContain("'nonce-abc123'");
    expect(script).toContain("'strict-dynamic'");
    expect(script).not.toContain("'unsafe-inline'");
    expect(script).not.toContain("'unsafe-eval'");
  });

  it("çerçeveleme, eklenti, başka siteye form ve base etiketi kaçırmayı engeller", () => {
    const csp = contentSecurityPolicy("abc123");
    expect(directive(csp, "frame-ancestors")).toEqual(["'none'"]);
    expect(directive(csp, "object-src")).toEqual(["'none'"]);
    expect(directive(csp, "form-action")).toEqual(["'self'"]);
    expect(directive(csp, "base-uri")).toEqual(["'self'"]);
    expect(directive(csp, "connect-src")).toEqual(["'self'"]);
  });

  it("geliştirmede yalnız eval ve sıcak yenileme bağlantısı eklenir", () => {
    const csp = contentSecurityPolicy("abc123", { dev: true });
    expect(directive(csp, "script-src")).toContain("'unsafe-eval'");
    expect(directive(csp, "connect-src")).toEqual(["'self'", "ws:", "wss:"]);
  });
});

describe("STATIC_SECURITY_HEADERS", () => {
  it("HSTS, nosniff, çerçeveleme yasağı ve referrer politikası içerir", () => {
    const byKey = new Map(STATIC_SECURITY_HEADERS.map((header) => [header.key, header.value]));
    expect(byKey.get("Strict-Transport-Security")).toMatch(/max-age=\d{8,}/);
    expect(byKey.get("X-Content-Type-Options")).toBe("nosniff");
    expect(byKey.get("X-Frame-Options")).toBe("DENY");
    expect(byKey.get("Referrer-Policy")).toBe("strict-origin-when-cross-origin");
  });
});
