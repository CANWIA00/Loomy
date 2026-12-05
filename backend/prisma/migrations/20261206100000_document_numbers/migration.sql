-- Firma ici belge numaralari: servis (S-1, S-2 ...) ve teklif (T-1, T-2 ...).
-- Mevcut kayitlar firma icinde olusturulma sirasina gore numaralandirilir; sayaclar
-- en buyuk numarayla baslar, yeni kayitlar oradan devam eder.

-- Tumu tek islemde: herhangi bir adim hata verirse hicbir degisiklik kalmaz (veri kaybi olmaz).
BEGIN;

-- 1) Sutunlar once bos eklenir (mevcut satirlar varken NOT NULL eklenemez)
ALTER TABLE "ServiceRecord" ADD COLUMN "docNo" INTEGER;
ALTER TABLE "QuoteRecord" ADD COLUMN "docNo" INTEGER;

-- 2) Mevcut kayitlari firma icinde sirala
UPDATE "ServiceRecord" AS s
SET "docNo" = n.rn
FROM (
  SELECT "id", ROW_NUMBER() OVER (PARTITION BY "companyId" ORDER BY "createdAt", "id") AS rn
  FROM "ServiceRecord"
) AS n
WHERE s."id" = n."id";

UPDATE "QuoteRecord" AS q
SET "docNo" = n.rn
FROM (
  SELECT "id", ROW_NUMBER() OVER (PARTITION BY "companyId" ORDER BY "createdAt", "id") AS rn
  FROM "QuoteRecord"
) AS n
WHERE q."id" = n."id";

-- 3) Artik zorunlu ve firma icinde benzersiz
ALTER TABLE "ServiceRecord" ALTER COLUMN "docNo" SET NOT NULL;
ALTER TABLE "QuoteRecord" ALTER COLUMN "docNo" SET NOT NULL;

CREATE UNIQUE INDEX "ServiceRecord_companyId_docNo_key" ON "ServiceRecord"("companyId", "docNo");
CREATE UNIQUE INDEX "QuoteRecord_companyId_docNo_key" ON "QuoteRecord"("companyId", "docNo");

-- 4) Sayac tablosu ve baslangic degerleri
CREATE TABLE "DocumentCounter" (
    "companyId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "value" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "DocumentCounter_pkey" PRIMARY KEY ("companyId","kind")
);

INSERT INTO "DocumentCounter" ("companyId", "kind", "value")
SELECT "companyId", 'service', MAX("docNo") FROM "ServiceRecord" GROUP BY "companyId";

INSERT INTO "DocumentCounter" ("companyId", "kind", "value")
SELECT "companyId", 'quote', MAX("docNo") FROM "QuoteRecord" GROUP BY "companyId";

COMMIT;
