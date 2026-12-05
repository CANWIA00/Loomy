-- Kesilen satis faturasi bilgisi: fatura no ve tarihi (ikisi de bos olabilir).
-- Yalnizca bos sutun ekler; mevcut veriye dokunmaz. Tek islemde.
BEGIN;

ALTER TABLE "ServiceRecord" ADD COLUMN "invoiceNo" TEXT,
ADD COLUMN "invoiceDate" TEXT;

COMMIT;
