import { Response } from "express";
import prisma from "../prisma";
import { AuthRequest } from "../middleware/auth";
import {
  periodKey,
  ensureBackfill,
  ensureFresh,
  scheduleRecomputeForRecord,
} from "../services/monthlySummaries";
import { parsePagination } from "../utils/pagination";
import { customerWhere } from "../utils/customerFilter";
import { buildInvoiceDraft } from "../services/invoiceDraft";

// Odemenin kaynagi: servis formu -> (varsa) plan -> (varsa) teklif zinciri.
const PAYMENT_SELECT = {
  id: true,
  customerName: true,
  customerId: true,
  documentDate: true,
  serviceType: true,
  fee: true,
  paid: true,
  invoiced: true,
  invoiceNo: true,
  invoiceDate: true,
  templateName: true,
  docNo: true,
  appointment: {
    select: {
      id: true,
      date: true,
      teamName: true,
      quote: { select: { id: true, docNo: true, title: true, documentDate: true, lines: true, tryRates: true } },
    },
  },
} as const;

const QUOTE_KDV_RATE = 0.2;

/**
 * Teklifin KDV dahil genel toplami (TL). Servis tutari da KDV dahil oldugu icin karsilastirma
 * bunun uzerinden yapilir. Dovizli satirlar teklifin kaydettigi kurla cevrilir; kur yoksa null.
 */
function quoteTotalTry(linesJson: string, tryRatesJson: string | null): number | null {
  let lines: { name?: string; details?: string; quantity?: unknown; unitPrice?: unknown; currency?: string }[] = [];
  try {
    lines = JSON.parse(linesJson || "[]");
  } catch {
    return null;
  }
  let rates: Record<string, number> = {};
  try {
    const parsed = tryRatesJson ? JSON.parse(tryRatesJson) : null;
    rates = (parsed && (parsed.rates || parsed)) || {};
  } catch {
    rates = {};
  }
  let sub = 0;
  for (const l of lines) {
    if (!l || (!l.name && !l.details)) continue;
    const amount = (Number(l.quantity) || 0) * (Number(l.unitPrice) || 0);
    const cur = (l.currency || "TRY").toUpperCase();
    if (cur === "TRY") sub += amount;
    else {
      const rate = Number(rates[cur]);
      if (!rate) return null;
      sub += amount * rate;
    }
  }
  return Math.round(sub * (1 + QUOTE_KDV_RATE) * 100) / 100;
}

type PaymentRow = {
  id: number;
  customerName: string;
  customerId: string | null;
  documentDate: string;
  serviceType: string;
  fee: string;
  paid: boolean;
  invoiced: boolean;
  invoiceNo?: string | null;
  invoiceDate?: string | null;
  templateName?: string | null;
  docNo?: number;
  appointment: {
    id: number;
    date: string;
    teamName: string;
    quote: { id: number; docNo?: number; title: string | null; documentDate: string; lines: string; tryRates: string | null } | null;
  } | null;
};

function toPaymentDto(record: PaymentRow) {
  const job = record.appointment;
  const quote = job?.quote || null;
  return {
    id: record.id,
    customer: record.customerName,
    customerId: record.customerId,
    tarih: record.documentDate,
    serviceType: record.serviceType || "",
    amount: parseFloat(record.fee) || 0,
    paid: record.paid,
    invoiced: record.invoiced,
    // Kesilen satis faturasi
    invoiceNo: record.invoiceNo ?? null,
    invoiceDate: record.invoiceDate ?? null,
    // Servis listesinde kayit sablon adiyla gorunur; odemeyi orada bulmak icin
    templateName: record.templateName || null,
    // Firma ici servis numarasi (S-12)
    docNo: record.docNo ?? null,
    // quote: tekliften (plan uzerinden) | plan: teklifsiz plan / elle eklenen servis | direct: servis ekranindan dogrudan
    source: {
      kind: quote ? "quote" : job ? "plan" : "direct",
      jobId: job?.id ?? null,
      jobDate: job?.date || null,
      team: job?.teamName || null,
      quoteId: quote?.id ?? null,
      quoteDocNo: quote?.docNo ?? null,
      quoteTitle: quote?.title || null,
      quoteDate: quote?.documentDate || null,
      quoteTotal: quote ? quoteTotalTry(quote.lines, quote.tryRates) : null,
    },
  };
}

export async function getPayments(
  req: AuthRequest,
  res: Response
): Promise<void> {
  const { page, size } = parsePagination(req.query, 50);
  const companyId = req.user!.companyId!;
  const where = { companyId, ...customerWhere(req.query) };

  const [content, totalElements] = await Promise.all([
    prisma.serviceRecord.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: page * size,
      take: size,
      select: PAYMENT_SELECT,
    }),
    prisma.serviceRecord.count({ where }),
  ]);

  const mapped = content.map(toPaymentDto);

  res.json({
    content: mapped,
    totalElements,
    totalPages: Math.ceil(totalElements / size),
    number: page,
    size,
  });
}

export async function getPaymentSummary(
  req: AuthRequest,
  res: Response
): Promise<void> {
  const companyId = req.user!.companyId!;

  await ensureBackfill(companyId);
  const now = new Date();
  await ensureFresh(companyId, [
    periodKey(now),
    periodKey(new Date(now.getFullYear(), now.getMonth() - 1, 1)),
  ]);

  const rows = await prisma.monthlyFinanceSummary.findMany({
    where: { companyId },
    select: {
      receivedTotal: true,
      pendingTotal: true,
      receivedCount: true,
      pendingCount: true,
    },
  });

  let paidTotal = 0;
  let pendingTotal = 0;
  let paidCount = 0;
  let pendingCount = 0;
  rows.forEach((r) => {
    paidTotal += r.receivedTotal || 0;
    pendingTotal += r.pendingTotal || 0;
    paidCount += r.receivedCount || 0;
    pendingCount += r.pendingCount || 0;
  });

  res.json({
    paidTotal: Number(paidTotal) || 0,
    pendingTotal: Number(pendingTotal) || 0,
    total: (Number(paidTotal) || 0) + (Number(pendingTotal) || 0),
    paidCount: paidCount || 0,
    pendingCount: pendingCount || 0,
    totalCount: (paidCount || 0) + (pendingCount || 0),
  });
}

export async function updatePaymentStatus(
  req: AuthRequest,
  res: Response
): Promise<void> {
  const id = parseInt(String(req.params.id));
  const companyId = req.user!.companyId!;
  const { paid, invoiced, invoiceNo, invoiceDate } = req.body;

  const existing = await prisma.serviceRecord.findFirst({
    where: { id, companyId },
  });

  if (!existing) {
    res.status(404).json({ message: "Servis kaydı bulunamadı." });
    return;
  }

  const data: { paid?: boolean; invoiced?: boolean; invoiceNo?: string | null; invoiceDate?: string | null } = {};
  if (typeof paid === "boolean") data.paid = paid;
  if (typeof invoiced === "boolean") {
    data.invoiced = invoiced;
    // Faturalandi: no ve tarih kaydedilir (tarih yoksa bugun). Geri alinirsa ikisi de silinir.
    if (invoiced) {
      const inv = normalizeInvoice(invoiceNo, invoiceDate);
      if ("error" in inv) {
        res.status(400).json({ message: inv.error });
        return;
      }
      data.invoiceNo = inv.invoiceNo;
      data.invoiceDate = inv.invoiceDate;
    } else {
      data.invoiceNo = null;
      data.invoiceDate = null;
    }
  }
  if (data.paid === undefined && data.invoiced === undefined) {
    data.paid = !existing.paid;
  }

  const record = await prisma.serviceRecord.update({
    where: { id },
    data,
    select: PAYMENT_SELECT,
  });

  if (data.paid !== undefined) {
    await scheduleRecomputeForRecord(companyId, existing.documentDate, existing.createdAt as any);
  }

  res.json(toPaymentDto(record));
}

// ---------------------------------------------------------------------------
// Satis faturasi bilgisi
// ---------------------------------------------------------------------------

const todayTr = () => {
  const d = new Date();
  return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()}`;
};

/** Fatura no (bos olabilir, en fazla 50 karakter) ve tarih (GG/AA/YYYY, yoksa bugun) */
export function normalizeInvoice(invoiceNo: unknown, invoiceDate: unknown): { invoiceNo: string | null; invoiceDate: string } | { error: string } {
  const no = typeof invoiceNo === "string" ? invoiceNo.trim() : "";
  if (no.length > 50) return { error: "Fatura numarası en fazla 50 karakter olabilir." };
  let date = typeof invoiceDate === "string" ? invoiceDate.trim() : "";
  if (!date) date = todayTr();
  const m = date.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  const valid = m && (() => {
    const d = new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]));
    return d.getFullYear() === Number(m[3]) && d.getMonth() === Number(m[2]) - 1 && d.getDate() === Number(m[1]);
  })();
  if (!valid) return { error: "Geçerli bir fatura tarihi girin (GG/AA/YYYY)." };
  return { invoiceNo: no || null, invoiceDate: date };
}

/**
 * Toplu faturalandirma: secilen servisler tek fatura no/tarihiyle faturalandi isaretlenir
 * (orn. bir musterinin ay icindeki tum servisleri tek faturada).
 */
export async function bulkInvoice(req: AuthRequest, res: Response): Promise<void> {
  const companyId = req.user!.companyId!;
  const { ids, invoiceNo, invoiceDate } = req.body || {};
  const list: number[] = Array.isArray(ids) ? ids.map((x: unknown) => Number(x)).filter((x: number) => Number.isInteger(x) && x > 0) : [];
  if (!list.length) {
    res.status(400).json({ message: "Faturalandırılacak servis seçin." });
    return;
  }
  if (list.length > 500) {
    res.status(400).json({ message: "Tek seferde en fazla 500 servis faturalandırılabilir." });
    return;
  }
  const inv = normalizeInvoice(invoiceNo, invoiceDate);
  if ("error" in inv) {
    res.status(400).json({ message: inv.error });
    return;
  }
  // Yalnizca bu sirketin kayitlari
  await prisma.serviceRecord.updateMany({
    where: { id: { in: list }, companyId },
    data: { invoiced: true, invoiceNo: inv.invoiceNo, invoiceDate: inv.invoiceDate },
  });
  const rows = await prisma.serviceRecord.findMany({ where: { id: { in: list }, companyId }, select: PAYMENT_SELECT });
  res.json(rows.map(toPaymentDto));
}

/**
 * GIB portalinda elle fatura kesmek icin hazir bilgi (alici, kalemler, tutarlar).
 * Uygulama fatura kesmez. Tek servis ya da ayni musterinin birden cok servisi.
 */
export async function getInvoiceDraft(req: AuthRequest, res: Response): Promise<void> {
  const companyId = req.user!.companyId!;
  const { ids } = req.body || {};
  const list: number[] = Array.isArray(ids) ? ids.map((x: unknown) => Number(x)).filter((x: number) => Number.isInteger(x) && x > 0) : [];
  if (!list.length || list.length > 200) {
    res.status(400).json({ message: "Fatura için 1-200 servis seçin." });
    return;
  }
  const services = await prisma.serviceRecord.findMany({
    where: { id: { in: list }, companyId },
    orderBy: [{ docNo: "asc" }],
    select: {
      id: true, docNo: true, documentDate: true, customerName: true, customerId: true, serviceType: true, templateName: true,
      address: true, phone: true, fee: true, feeCurrency: true, labor: true, laborCurrency: true, kdvRate: true,
      productsMode: true, usedProducts: true, services: true,
    },
  });
  if (!services.length) {
    res.status(404).json({ message: "Servis kaydı bulunamadı." });
    return;
  }
  // Musteri karti: servise bagli kart, yoksa ayni adli kart
  const first = services[0];
  const customerSelect = { id: true, companyName: true, taxNo: true, taxOffice: true, address: true, email: true, phone: true };
  let customer = first.customerId
    ? await prisma.customer.findFirst({ where: { id: first.customerId, companyId }, select: customerSelect })
    : null;
  if (!customer) {
    customer = await prisma.customer.findFirst({
      where: { companyId, companyName: { equals: first.customerName.trim(), mode: "insensitive" } },
      select: customerSelect,
    });
  }
  res.json(buildInvoiceDraft(services, customer));
}

// ---------------------------------------------------------------------------
// Alacak takibi: odenmemis servisler yasa gore (servis tarihinden bugune) gruplanir,
// en cok borclu musteriler listelenir. Alacak donemden bagimsizdir: borc, servis hangi
// ay yapilmis olursa olsun odenene kadar alacaktir.
// ---------------------------------------------------------------------------

/** "GG/AA/YYYY" ya da "GG.AA.YYYY"; okunamazsa kaydin olusturulma tarihi */
function serviceDate(documentDate: string, createdAt: Date): Date {
  const m = (documentDate || "").trim().match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/);
  if (m) {
    const d = new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]));
    if (!isNaN(d.getTime())) return d;
  }
  return createdAt;
}

export const RECEIVABLE_BUCKETS = [
  { key: "0-30", min: 0, max: 30 },
  { key: "31-60", min: 31, max: 60 },
  { key: "60+", min: 61, max: Infinity },
] as const;

export async function getReceivables(req: AuthRequest, res: Response): Promise<void> {
  const companyId = req.user!.companyId!;
  const rows = await prisma.serviceRecord.findMany({
    where: { companyId, paid: false },
    select: { id: true, customerName: true, customerId: true, documentDate: true, fee: true, createdAt: true },
  });

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const buckets = RECEIVABLE_BUCKETS.map((b) => ({ key: b.key, count: 0, amount: 0 }));
  const byCustomer = new Map<string, { customer: string; customerId: string | null; amount: number; count: number; oldestDays: number }>();
  let total = 0;

  for (const r of rows) {
    const amount = parseFloat(r.fee) || 0;
    const d = serviceDate(r.documentDate, r.createdAt);
    d.setHours(0, 0, 0, 0);
    const days = Math.max(0, Math.floor((today.getTime() - d.getTime()) / 86400000));
    const bi = RECEIVABLE_BUCKETS.findIndex((b) => days >= b.min && days <= b.max);
    buckets[bi].count += 1;
    buckets[bi].amount += amount;
    total += amount;

    const key = r.customerId || `name:${r.customerName.trim().toLocaleLowerCase("tr-TR")}`;
    const c = byCustomer.get(key) || { customer: r.customerName, customerId: r.customerId, amount: 0, count: 0, oldestDays: 0 };
    c.amount += amount;
    c.count += 1;
    c.oldestDays = Math.max(c.oldestDays, days);
    byCustomer.set(key, c);
  }

  // Fatura takibi: faturasi kesilmemis servisler (odenmis olsalar da), donemden bagimsiz
  const unbilledRows = await prisma.serviceRecord.findMany({
    where: { companyId, invoiced: false },
    select: { documentDate: true, fee: true, createdAt: true },
  });
  let unbilledAmount = 0;
  let unbilledOldest = 0;
  for (const r of unbilledRows) {
    unbilledAmount += parseFloat(r.fee) || 0;
    const d = serviceDate(r.documentDate, r.createdAt);
    d.setHours(0, 0, 0, 0);
    unbilledOldest = Math.max(unbilledOldest, Math.floor((today.getTime() - d.getTime()) / 86400000));
  }

  const round = (n: number) => Math.round(n * 100) / 100;
  res.json({
    unbilled: { count: unbilledRows.length, amount: round(unbilledAmount), oldestDays: Math.max(0, unbilledOldest) },
    total: round(total),
    count: rows.length,
    buckets: buckets.map((b) => ({ ...b, amount: round(b.amount) })),
    topCustomers: Array.from(byCustomer.values())
      .sort((a, b) => b.amount - a.amount)
      .slice(0, 5)
      .map((c) => ({ ...c, amount: round(c.amount) })),
  });
}
