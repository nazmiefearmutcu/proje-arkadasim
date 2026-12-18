import { PDFDocument, StandardFonts } from "pdf-lib";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { EDEVLET_UPLOAD_MESSAGES } from "@/lib/verification/edevlet/upload";
import type { DocumentReadResult } from "@/lib/verification/edevlet/document-reader";

// Oturum ve e-Devlet sorgusu taklit edilir; belge okuma (PDF metni) gerçektir. Fotoğraf (OCR) yolu
// testte yavaş olduğu için okuyucu o testlerde değiştirilir.
const session = vi.hoisted(() => ({ user: null as null | { id: string; verificationStatus?: string } }));
const verify = vi.hoisted(() => vi.fn());
const reader = vi.hoisted(() => ({ override: null as null | ((bytes: Uint8Array) => Promise<DocumentReadResult>) }));

vi.mock("@/lib/auth/guards", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/auth/guards")>();
  return { ...actual, getCurrentUser: async () => session.user };
});

vi.mock("@/lib/verification/edevlet/service", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/verification/edevlet/service")>();
  return { ...actual, verifyBarcode: verify };
});

vi.mock("@/lib/verification/edevlet/document-reader", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/verification/edevlet/document-reader")>();
  return {
    ...actual,
    readIdentifiersFromDocument: (bytes: Uint8Array) =>
      reader.override ? reader.override(bytes) : actual.readIdentifiersFromDocument(bytes),
  };
});

import { POST } from "@/app/api/verification/edevlet/route";

const TCKN = "10000000146";
const BARCODE = "YOKOB1234ABCD5678";

async function pdfWith(lines: string[]): Promise<File> {
  const doc = await PDFDocument.create();
  const page = doc.addPage([595, 842]);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  lines.forEach((line, index) => page.drawText(line, { x: 50, y: 780 - index * 22, size: 11, font }));
  const bytes = await doc.save();
  return new File([new Uint8Array(bytes)], "ogrenci-belgesi.pdf", { type: "application/pdf" });
}

const CERTIFICATE = [
  "YUKSEKOGRETIM KURULU BASKANLIGI",
  "OGRENCI BELGESI",
  `T.C. Kimlik No: ${TCKN}`,
  "Adi Soyadi: AYSE NUR YILMAZ",
  "Ogrenci No: 2021123456",
  "Belgenin dogrulugunu https://www.turkiye.gov.tr/belge-dogrulama adresinden kontrol edebilirsiniz.",
  `Barkod Numarasi: ${BARCODE}`,
];

function request(file: File | null, options: { origin?: string | null; omitName?: boolean } = {}): Request {
  const form = new FormData();
  if (!options.omitName) {
    form.append("firstName", "Ayşe Nur");
    form.append("lastName", "Yılmaz");
  }
  if (file) form.append("belge", file);
  const headers: Record<string, string> = { host: "proje.test" };
  if (options.origin !== null) headers.origin = options.origin ?? "http://proje.test";
  return new Request("http://proje.test/api/verification/edevlet", { method: "POST", headers, body: form });
}

beforeEach(() => {
  session.user = { id: "user-1", verificationStatus: "UNVERIFIED" };
  reader.override = null;
  verify.mockReset();
  verify.mockResolvedValue({ status: "APPROVED", message: "Belgen e-Devlet üzerinden doğrulandı." });
  (globalThis as unknown as { __rateLimitEntries?: Map<string, unknown> }).__rateLimitEntries?.clear();
});

describe("POST /api/verification/edevlet", () => {
  it("PDF'ten barkodu ve T.C. kimlik noyu okuyup e-Devlet'e sorar; kullanıcı bir şey yazmaz", async () => {
    const response = await POST(request(await pdfWith(CERTIFICATE)));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      status: "APPROVED",
      message: "Belgen e-Devlet üzerinden doğrulandı.",
      read: { barcode: BARCODE, tckn: TCKN },
    });
    expect(verify).toHaveBeenCalledWith({
      userId: "user-1",
      barcode: BARCODE,
      tckn: TCKN,
      name: { firstName: "Ayşe Nur", lastName: "Yılmaz" },
    });
  });

  it("barkod okunamazsa sorgu yapmaz, elle girişe yönlendirir", async () => {
    const response = await POST(request(await pdfWith(["TRANSKRIPT", "Not ortalamasi 3.42"])));
    expect(await response.json()).toEqual({
      status: "NEEDS_INPUT",
      message: EDEVLET_UPLOAD_MESSAGES.NOTHING_READ,
      read: { barcode: null, tckn: null },
    });
    expect(verify).not.toHaveBeenCalled();
  });

  it("yalnız barkod okunduysa T.C. kimlik no ister ve barkodu formda doldurur", async () => {
    const response = await POST(request(await pdfWith(["OGRENCI BELGESI", `Barkod: ${BARCODE}`])));
    expect(await response.json()).toEqual({
      status: "NEEDS_INPUT",
      message: EDEVLET_UPLOAD_MESSAGES.ONLY_BARCODE,
      read: { barcode: BARCODE, tckn: null },
    });
    expect(verify).not.toHaveBeenCalled();
  });

  it("fotoğraftan (OCR) okunanları sormadan önce kullanıcıya onaylatır", async () => {
    reader.override = async () => ({ kind: "READ", source: "photo", identifiers: { barcode: BARCODE, tckn: TCKN } });
    const photo = new File([new Uint8Array([0xff, 0xd8, 0xff, 0xe0])], "belge.jpg", { type: "image/jpeg" });
    const response = await POST(request(photo));
    expect(await response.json()).toEqual({
      status: "NEEDS_INPUT",
      message: EDEVLET_UPLOAD_MESSAGES.PHOTO_CONFIRM,
      read: { barcode: BARCODE, tckn: TCKN },
    });
    expect(verify).not.toHaveBeenCalled();
  });

  it("OCR başarısız olursa elle girişe düşer", async () => {
    reader.override = async () => {
      throw new Error("tessdata yok");
    };
    const photo = new File([new Uint8Array([0xff, 0xd8, 0xff, 0xe0])], "belge.jpg", { type: "image/jpeg" });
    const body = await (await POST(request(photo))).json();
    expect(body.status).toBe("NEEDS_INPUT");
    expect(body.message).toBe(EDEVLET_UPLOAD_MESSAGES.OCR_FAILED);
  });

  it("PDF ya da görsel olmayan dosyayı reddeder", async () => {
    const response = await POST(request(new File(["merhaba"], "not.txt", { type: "text/plain" })));
    expect(response.status).toBe(400);
    expect((await response.json()).message).toBe(EDEVLET_UPLOAD_MESSAGES.UNSUPPORTED);
  });

  it("oturum yoksa 401, başka siteden istekse 403, inceleme bekleyen hesapta 409 döner", async () => {
    const file = await pdfWith(CERTIFICATE);
    expect((await POST(request(file, { origin: "https://evil.example" }))).status).toBe(403);
    session.user = null;
    expect((await POST(request(file))).status).toBe(401);
    session.user = { id: "user-1", verificationStatus: "MANUAL_REVIEW" };
    expect((await POST(request(file))).status).toBe(409);
    expect(verify).not.toHaveBeenCalled();
  });

  it("kimlik adı eksikse belgeyi okumadan reddeder", async () => {
    const response = await POST(request(await pdfWith(CERTIFICATE), { omitName: true }));
    expect(response.status).toBe(400);
    expect(verify).not.toHaveBeenCalled();
  });

  it("kullanıcı başına saatte 10 belge okur, sonra durur", async () => {
    const file = await pdfWith(["OGRENCI BELGESI"]);
    for (let i = 0; i < 10; i += 1) expect((await POST(request(file))).status).toBe(200);
    const limited = await POST(request(file));
    expect(limited.status).toBe(429);
    expect((await limited.json()).message).toBe(EDEVLET_UPLOAD_MESSAGES.RATE_LIMIT);
  });
});
