import { extractFromImage, extractFromPdf } from "../extract";
import { sniffFileType } from "../sniff";
import { readDocumentIdentifiers, type DocumentIdentifiers } from "./identifiers";

// e-Devlet belgesinden barkod ve T.C. kimlik no okuma (kullanıcı elle yazmasın diye). PDF'in metin katmanı
// birebir okunur; fotoğraf yerel OCR ile okunur ve hata payı olduğu için sonuç kullanıcıya onaylatılır.
// Belge ve metni yalnız bu işlev boyunca bellekte durur, hiçbir yere yazılmaz.

export type DocumentSource = "pdf" | "photo";

export type DocumentReadResult =
  | { kind: "UNSUPPORTED" }
  | { kind: "READ"; source: DocumentSource; identifiers: DocumentIdentifiers };

export async function readIdentifiersFromDocument(bytes: Uint8Array): Promise<DocumentReadResult> {
  const type = sniffFileType(bytes);
  if (!type) return { kind: "UNSUPPORTED" };

  if (type === "pdf") {
    const { text } = await extractFromPdf(bytes);
    return { kind: "READ", source: "pdf", identifiers: readDocumentIdentifiers(text) };
  }
  const { text } = await extractFromImage(bytes);
  return { kind: "READ", source: "photo", identifiers: readDocumentIdentifiers(text) };
}
