import { describe, expect, it } from "vitest";
import { PREFERRED_NAME_MAX } from "@/lib/settings/limits";
import {
  forgotPasswordSchema,
  loginSchema,
  normalizeName,
  registerAccountSchema,
  registerSchema,
  resetPasswordSchema,
  usernameSchema,
  verificationNameSchema,
} from "./schemas";

const ACCOUNT = {
  preferredName: "Ayşe",
  email: "ayse@ornek.com",
  username: "ayse.nur",
  password: "Guvenli2026pw",
  passwordRepeat: "Guvenli2026pw",
};

const CONSENTS = { privacyNotice: true, terms: true, crossBorderAi: false };

// Alan başına ilk mesajı alır; uygulamadaki zodFieldErrors ile aynı davranış.
function issuesOf(result: { success: boolean; error?: { issues: Array<{ path: PropertyKey[]; message: string }> } }) {
  const out: Record<string, string> = {};
  if (result.success) return out;
  for (const issue of result.error?.issues ?? []) {
    const key = issue.path.map(String).join(".") || "_form";
    if (out[key] === undefined) out[key] = issue.message;
  }
  return out;
}

describe("belge doğrulamasında ad ve soyad", () => {
  it("Türkçe harfleri kabul eder", () => {
    const result = verificationNameSchema.safeParse({ firstName: "Ğülşen", lastName: "Işıktürk" });
    expect(result.success).toBe(true);
  });

  it("kesme işareti ve tire içeren adları kabul eder", () => {
    const result = verificationNameSchema.safeParse({ firstName: "D'Arc", lastName: "Kaya-Demir" });
    expect(result.success).toBe(true);
  });

  it("rakam içeren adı reddeder", () => {
    const result = verificationNameSchema.safeParse({ firstName: "Ayşe1", lastName: "Öztürk" });
    expect(issuesOf(result)).toHaveProperty("firstName");
  });

  it("boş soyadı 'gerekli' hatasıyla reddeder", () => {
    const result = verificationNameSchema.safeParse({ firstName: "Ayşe", lastName: "   " });
    expect(issuesOf(result).lastName).toBe("Soyad gerekli.");
  });

  it("tercih edilen isim tek başına kimlik doğrulamasına yetmez", () => {
    expect(issuesOf(verificationNameSchema.safeParse(ACCOUNT))).toEqual({
      firstName: "Ad gerekli.",
      lastName: "Soyad gerekli.",
    });
  });

  it("baş-son ve ardışık boşlukları temizler", () => {
    expect(normalizeName("  Ayşe    Nur  ")).toBe("Ayşe Nur");
  });
});

describe("kullanıcı adı", () => {
  it("büyük harfi küçültür ve geçerli adı kabul eder", () => {
    expect(usernameSchema.parse("Ali_Veli.99")).toBe("ali_veli.99");
  });

  it("üç karakterden kısa adı reddeder", () => {
    expect(usernameSchema.safeParse("ab").success).toBe(false);
  });

  it("nokta ile başlayan ya da biten adı reddeder", () => {
    expect(usernameSchema.safeParse(".ali").success).toBe(false);
    expect(usernameSchema.safeParse("ali.").success).toBe(false);
  });

  it("boşluk ve Türkçe harf içeren adı reddeder", () => {
    expect(usernameSchema.safeParse("ali veli").success).toBe(false);
    expect(usernameSchema.safeParse("şükrü").success).toBe(false);
  });

  it("ayrılmış adları reddeder", () => {
    for (const reserved of ["admin", "yonetim", "api", "giris", "kayit", "ayarlar", "destek", "proje", "projeler", "u"]) {
      expect(usernameSchema.safeParse(reserved).success, reserved).toBe(false);
    }
  });
});

describe("kayıt şemaları", () => {
  it("kimlik bilgisi almadan takma adı normalleştirir", () => {
    const account = registerAccountSchema.parse({ ...ACCOUNT, preferredName: "  Işık    42  " });
    expect(account.preferredName).toBe("Işık 42");
    expect(account).not.toHaveProperty("firstName");
    expect(account).not.toHaveProperty("lastName");
  });

  it.each(["   ", "\u200b", "Mavi\u202e", "a".repeat(PREFERRED_NAME_MAX + 1)])(
    "geçersiz tercih edilen ismi reddeder (%s)",
    (preferredName) => {
      const result = registerAccountSchema.safeParse({ ...ACCOUNT, preferredName });
      expect(issuesOf(result)).toHaveProperty("preferredName");
    },
  );

  it("şifre tekrarı eşleşmezse hata verir", () => {
    const result = registerAccountSchema.safeParse({ ...ACCOUNT, passwordRepeat: "Baska2026pw" });
    expect(issuesOf(result).passwordRepeat).toBe("Şifreler eşleşmiyor.");
  });

  it("zayıf şifreyi kuralın Türkçe mesajıyla reddeder", () => {
    const result = registerAccountSchema.safeParse({ ...ACCOUNT, password: "kisa1", passwordRepeat: "kisa1" });
    expect(issuesOf(result).password).toBe("Şifre en az 10 karakter olmalı.");
  });

  it("aydınlatma ve kullanım koşulu onayı olmadan tam kaydı reddeder", () => {
    const result = registerSchema.safeParse({ ...ACCOUNT, ...CONSENTS, privacyNotice: false });
    expect(issuesOf(result)).toHaveProperty("privacyNotice");
  });

  it("açık rıza isteğe bağlıdır: işaretlenmese de tam kayıt geçerlidir", () => {
    const result = registerSchema.safeParse({ ...ACCOUNT, ...CONSENTS });
    expect(result.success).toBe(true);
  });

  it("e-postayı küçük harfe çevirir", () => {
    const result = registerAccountSchema.safeParse({ ...ACCOUNT, email: " Ayse@Ornek.COM " });
    expect(result.success && result.data.email).toBe("ayse@ornek.com");
  });
});

describe("giriş ve şifre sıfırlama şemaları", () => {
  it("giriş için e-posta ve şifre zorunludur", () => {
    expect(loginSchema.safeParse({ email: "", password: "" }).success).toBe(false);
    expect(loginSchema.safeParse({ email: "ayse@ornek.com", password: "x" }).success).toBe(true);
  });

  it("sıfırlama e-postası geçerli adres olmalıdır", () => {
    expect(forgotPasswordSchema.safeParse({ email: "gecersiz" }).success).toBe(false);
  });

  it("yeni şifre tekrarı eşleşmelidir", () => {
    const result = resetPasswordSchema.safeParse({ password: "Yeni2026sifre", passwordRepeat: "Yeni2026sifrx" });
    expect(issuesOf(result).passwordRepeat).toBe("Şifreler eşleşmiyor.");
  });
});
