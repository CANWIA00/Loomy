import { Prisma } from "@prisma/client";

export type DocKind = "service" | "quote";

/**
 * Firma ici sonraki belge numarasi (servis S-1, S-2 ... / teklif T-1, T-2 ...).
 * Kaydi olusturan islemin (transaction) icinde cagrilmali: sayac satiri islem bitene kadar
 * kilitli kalir, eszamanli iki kayit ayni numarayi alamaz; islem geri alinirsa numara da harcanmaz.
 */
export async function nextDocNo(tx: Prisma.TransactionClient, companyId: string, kind: DocKind): Promise<number> {
  const rows = await tx.$queryRaw<{ value: number }[]>`
    INSERT INTO "DocumentCounter" ("companyId", "kind", "value")
    VALUES (${companyId}, ${kind}, 1)
    ON CONFLICT ("companyId", "kind") DO UPDATE SET "value" = "DocumentCounter"."value" + 1
    RETURNING "value"`;
  return Number(rows[0].value);
}
