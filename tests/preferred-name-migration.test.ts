import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { expect, it } from "vitest";

it("eski hesapların kimlik adını aramadan çıkarır, açık alanları ve doğrulamayı korur", () => {
  const db = new DatabaseSync(":memory:");
  try {
    db.exec(`
      CREATE TABLE "User" (
        username TEXT, firstName TEXT, lastName TEXT, verificationStatus TEXT, searchText TEXT,
        university TEXT, faculty TEXT, department TEXT, skillsJson TEXT, interestsJson TEXT, city TEXT
      );
      INSERT INTO "User" VALUES
        ('mavi.42', 'Sırma', 'Atik', 'VERIFIED', 'sirma atik mavi 42',
         'Ege Üniversitesi', NULL, 'Tıp', '["Çizim"]', '["Öykü"]', 'İzmir'),
        ('yeni_34', 'Can', 'Ak', 'UNVERIFIED', 'can ak yeni 34',
         NULL, NULL, NULL, 'bozuk', NULL, NULL);
    `);
    db.exec(readFileSync("prisma/migrations/20261212142500_preferred_name/migration.sql", "utf8"));
    const rows = db.prepare("SELECT * FROM User ORDER BY username").all();
    expect(rows[0]).toMatchObject({
      preferredName: null, firstName: "Sırma", lastName: "Atik", verificationStatus: "VERIFIED",
    });
    expect(String(rows[0].searchText).split(/\s+/)).toEqual([
      "mavi", "42", "ege", "universitesi", "tip", "cizim", "oyku", "izmir",
    ]);
    expect(rows[1]).toMatchObject({ preferredName: null, searchText: "yeni 34", verificationStatus: "UNVERIFIED" });
  } finally {
    db.close();
  }
});
