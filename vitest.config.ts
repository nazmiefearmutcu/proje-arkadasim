import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Mutlak yol: node_modules bağlantısı (junction) üretilmiş Prisma istemcisini ana depoya çözer; göreli
// "file:./test.db" o zaman ana deponun prisma/ klasörüne gider. Bu worktree'nin kendi test.db'si kullanılır.
const testDatabaseUrl = `file:${fileURLToPath(new URL("./prisma/test.db", import.meta.url)).replace(/\\/g, "/")}`;

export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  test: {
    environment: "node",
    // Testler ayrı bir SQLite dosyası kullanır; geliştirme veritabanına dokunmaz.
    env: {
      DATABASE_URL: testDatabaseUrl,
      // Yapay zeka yolunun testleri için "ai" modu; editör modu ayrı testte açıkça seçilir.
      VERIFICATION_MODE: "ai",
      // Proje görselleri testlerde ayrı klasöre yazılır; geliştirme dosyalarına dokunulmaz.
      PROJECT_IMAGE_DIR: fileURLToPath(new URL("./prisma/test-project-images", import.meta.url)),
      // İki adımlı doğrulama sırlarını şifreleyen anahtar (yalnız testler için sabit, gizli olmayan değer).
      TWO_FACTOR_KEY: "0f1e2d3c4b5a69788796a5b4c3d2e1f00f1e2d3c4b5a69788796a5b4c3d2e1f0",
    },
    globalSetup: "./tests/global-setup.ts",
    // Tek SQLite dosyası paylaşıldığı için test dosyaları sırayla çalışır.
    fileParallelism: false,
    // Parola özeti ve PDF üretimi yük altında yavaşlar; varsayılan 5 sn makine yüküyle zaman aşımı verir.
    testTimeout: 20_000,
    include: ["src/**/*.test.ts", "tests/**/*.test.ts"],
  },
});
