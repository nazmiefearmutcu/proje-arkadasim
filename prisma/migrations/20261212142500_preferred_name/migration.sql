-- Tercih belirtmeyen eski hesaplar kullanıcı adıyla görünür. Kimlik adını kopyalama.
BEGIN TRANSACTION;
ALTER TABLE "User" ADD COLUMN "preferredName" TEXT;

-- Arama metni eski ad ve soyadı da içeriyordu. Eski metni kullanmadan yalnızca
-- açık alanlardan üret. SQLite lower() Türkçe harfleri dönüştürmediği için
-- mevcut profillerde de foldTr ile aynı Türkçe harf karşılıklarını kullan.
UPDATE "User" SET "searchText" = (
  WITH RECURSIVE
    letters(src, dest) AS (VALUES ('ÇçĞğİıÖöŞşÜüÂâÎîÛûÊêÔô._-', 'ccggiioossuuaaiiuueeoo   ')),
    folded(i, value) AS (
      SELECT 1, lower(
        "username" || ' ' || coalesce("university", '') || ' ' ||
        coalesce("faculty", '') || ' ' || coalesce("department", '') || ' ' ||
        coalesce((SELECT group_concat(value, ' ') FROM json_each(
          CASE WHEN json_valid("skillsJson") THEN "skillsJson" ELSE '[]' END
        ) WHERE type = 'text'), '') || ' ' ||
        coalesce((SELECT group_concat(value, ' ') FROM json_each(
          CASE WHEN json_valid("interestsJson") THEN "interestsJson" ELSE '[]' END
        ) WHERE type = 'text'), '') || ' ' || coalesce("city", '')
      )
      UNION ALL
      SELECT i + 1, replace(value, substr(src, i, 1), substr(dest, i, 1))
      FROM folded, letters WHERE i <= length(src)
    )
  SELECT trim(value) FROM folded, letters WHERE i = length(src) + 1
);
COMMIT;
