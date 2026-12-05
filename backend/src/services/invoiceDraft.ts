import { parseUsedProducts } from "./serviceUsedProducts";

/**
 * GIB e-Arsiv portalinda elle fatura kesmek icin hazir bilgi ("Faturaya hazirla").
 * Uygulama fatura KESMEZ; yalnizca portala girilecek alici, kalem ve tutarlari duzenler.
 *
 * Tutar kurali (uygulamanin geri kalaniyla ayni): servis tutari (fee) KDV DAHILDIR.
 * - Urunlu servis: kalemler urunler + iscilik; birim fiyatlar KDV haric.
 * - Tutarli servis: tek kalem; KDV haric birim fiyat tutardan geri hesaplanir.
 */

export interface DraftServiceInput {
  id: number;
  docNo: number | null;
  documentDate: string;
  customerName: string;
  customerId: string | null;
  serviceType: string;
  templateName: string | null;
  address: string | null;
  phone: string | null;
  fee: string;
  feeCurrency: string;
  labor: string;
  laborCurrency: string;
  kdvRate: string;
  productsMode: boolean;
  usedProducts: string;
  services: string;
}

export interface DraftCustomerInput {
  id: string;
  companyName: string;
  taxNo: string | null;
  taxOffice: string | null;
  address: string | null;
  email: string | null;
  phone: string | null;
}

export interface DraftLine {
  name: string;
  quantity: number;
  unit: string;
  /** KDV haric birim fiyat */
  unitPrice: number;
  vatRate: number;
  net: number;
  vat: number;
  gross: number;
}

export type DraftWarning =
  | "noTaxNo"
  | "badTaxNo"
  | "noTaxOffice"
  | "noAddress"
  | "noCustomerCard"
  | "multiCustomer"
  | "mixedCurrency"
  | "summaryLine"
  | "zeroAmount";

export interface InvoiceDraft {
  buyer: {
    customerId: string | null;
    name: string;
    /** VKN (10) ya da TCKN (11) */
    taxNo: string;
    taxIdKind: "vkn" | "tckn" | null;
    taxOffice: string;
    address: string;
    email: string;
    phone: string;
  };
  currency: string;
  lines: DraftLine[];
  totals: { net: number; vat: number; gross: number };
  /** Faturanin aciklama alani icin (servis numaralari) */
  note: string;
  serviceIds: number[];
  warnings: DraftWarning[];
}

const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
const num = (v: unknown) => {
  const n = parseFloat(String(v ?? "").replace(",", "."));
  return Number.isFinite(n) ? n : 0;
};

export function taxIdKind(taxNo: string | null | undefined): "vkn" | "tckn" | null {
  const v = (taxNo || "").trim();
  if (/^\d{10}$/.test(v)) return "vkn";
  if (/^\d{11}$/.test(v)) return "tckn";
  return null;
}

function line(name: string, quantity: number, unit: string, unitPrice: number, vatRate: number): DraftLine {
  const price = r2(unitPrice);
  const net = r2(quantity * price);
  const vat = r2((net * vatRate) / 100);
  return { name, quantity, unit, unitPrice: price, vatRate, net, vat, gross: r2(net + vat) };
}

function serviceLabel(s: DraftServiceInput) {
  return s.docNo ? `S-${s.docNo}` : `#${s.id}`;
}

/** Tek servisin kalemleri; satir uretilemezse (kur bilinmiyor) ozet tek satir */
function linesForService(s: DraftServiceInput, multi: boolean, warnings: Set<DraftWarning>): { lines: DraftLine[]; currency: string } {
  const vatRate = Math.max(0, num(s.kdvRate || "20"));
  const k = 1 + vatRate / 100;
  const title = (s.serviceType || s.templateName || "Servis hizmeti").trim();
  const suffix = multi ? ` (${serviceLabel(s)} · ${s.documentDate})` : "";
  const gross = num(s.fee);

  if (!s.productsMode) {
    const cur = (s.feeCurrency || "TRY").toUpperCase();
    let extra = "";
    try {
      const list = JSON.parse(s.services || "[]");
      if (Array.isArray(list) && list.length) extra = ` - ${list.filter(Boolean).join(", ")}`;
    } catch {
      /* yok say */
    }
    return { lines: [line(`${title}${extra}${suffix}`.slice(0, 250), 1, "Adet", gross / k, vatRate)], currency: cur };
  }

  // Urunlu servis: fee = KDV dahil TL genel toplam (kayit aninda kurla hesaplanmis)
  const products = parseUsedProducts(s.usedProducts);
  const laborAmt = num(s.labor);
  const laborCur = (s.laborCurrency || "TRY").toUpperCase();
  const items = [
    ...products.map((p) => ({ name: String(p.name || "").trim(), qty: num(p.quantity), unit: (p.unit || "Adet").trim() || "Adet", price: num(p.unitPrice), cur: (p.currency || "TRY").toUpperCase() })),
    ...(laborAmt > 0 ? [{ name: "İşçilik", qty: 1, unit: "Adet", price: laborAmt, cur: laborCur }] : []),
  ].filter((i) => i.name && i.qty > 0);

  const foreign = new Set(items.filter((i) => i.cur !== "TRY").map((i) => i.cur));
  let rate = 1;
  if (foreign.size === 1) {
    // Kayitta kur saklanmaz: kayit aninda kullanilan kur, KDV haric toplamdan geri bulunur
    const baseTry = gross / k;
    const tryPart = items.filter((i) => i.cur === "TRY").reduce((a, i) => a + i.qty * i.price, 0);
    const foreignPart = items.filter((i) => i.cur !== "TRY").reduce((a, i) => a + i.qty * i.price, 0);
    rate = foreignPart > 0 ? (baseTry - tryPart) / foreignPart : 0;
  }
  if (!items.length || foreign.size > 1 || !(rate > 0) || (foreign.size === 1 && !(gross > 0))) {
    warnings.add("summaryLine");
    return { lines: [line(`${title}${suffix}`, 1, "Adet", gross / k, vatRate)], currency: "TRY" };
  }
  return {
    lines: items.map((i) => line(`${i.name}${suffix}`.slice(0, 250), i.qty, i.unit, i.cur === "TRY" ? i.price : i.price * rate, vatRate)),
    currency: "TRY",
  };
}

export function buildInvoiceDraft(services: DraftServiceInput[], customer: DraftCustomerInput | null): InvoiceDraft {
  const warnings = new Set<DraftWarning>();
  const multi = services.length > 1;
  const names = new Set(services.map((s) => s.customerName.trim().toLocaleLowerCase("tr-TR")));
  if (names.size > 1) warnings.add("multiCustomer");

  const lines: DraftLine[] = [];
  const currencies = new Set<string>();
  for (const s of services) {
    const res = linesForService(s, multi, warnings);
    lines.push(...res.lines);
    currencies.add(res.currency);
  }
  if (currencies.size > 1) warnings.add("mixedCurrency");

  const first = services[0];
  const taxNo = (customer?.taxNo || "").trim();
  const kind = taxIdKind(taxNo);
  if (!customer) warnings.add("noCustomerCard");
  if (!taxNo) warnings.add("noTaxNo");
  else if (!kind) warnings.add("badTaxNo");
  if (kind === "vkn" && !(customer?.taxOffice || "").trim()) warnings.add("noTaxOffice");
  const address = (customer?.address || first?.address || "").trim();
  if (!address) warnings.add("noAddress");

  const totals = lines.reduce((a, l) => ({ net: a.net + l.net, vat: a.vat + l.vat, gross: a.gross + l.gross }), { net: 0, vat: 0, gross: 0 });
  if (!(totals.gross > 0)) warnings.add("zeroAmount");

  return {
    buyer: {
      customerId: customer?.id || first?.customerId || null,
      name: (customer?.companyName || first?.customerName || "").trim(),
      taxNo,
      taxIdKind: kind,
      taxOffice: (customer?.taxOffice || "").trim(),
      address,
      email: (customer?.email || "").trim(),
      phone: (customer?.phone || first?.phone || "").trim(),
    },
    currency: currencies.size === 1 ? [...currencies][0] : "TRY",
    lines,
    totals: { net: r2(totals.net), vat: r2(totals.vat), gross: r2(totals.gross) },
    note: `Servis: ${services.map((s) => `${serviceLabel(s)} (${s.documentDate})`).join(", ")}`,
    serviceIds: services.map((s) => s.id),
    warnings: [...warnings],
  };
}
