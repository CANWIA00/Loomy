import { Platform } from "react-native";
import * as Print from "expo-print";
import { profileApi } from "../apiclient/profile";
import type { ServiceRecord } from "../apiclient/services";
import type { QuoteRecord } from "../apiclient/quotes";
import type { PdfData } from "../components/services/types";
import type { QuotePdfData } from "../components/quotes/types";
import { embedImage } from "./pdfAssets";
import { getTryRates } from "./currencyRates";
import { downloadWebPdf } from "./webPdf";
import { sharePdfFile } from "./sharePdf";

/**
 * Servis formu ve teklif PDF'leri icin ortak parcalar. Servis ve teklif ekranlarinin yani sira
 * finans (odeme listesinden onizleme) da ayni belgeyi uretir.
 */

export interface PdfCompanyInfo {
  name: string;
  address: string;
  phone: string;
  gsm: string;
  email: string;
  fax: string;
  website: string;
  taxNumber: string;
}

export interface PdfCompany {
  info: PdfCompanyInfo;
  logo: string | null;
  stamp: string | null;
  /** Giris yapan kullanicinin (teknisyen) imzasi; kayitta yoksa kullanilir */
  technicianSignature: any;
}

export const emptyCompanyInfo = (): PdfCompanyInfo => ({ name: "", address: "", phone: "", gsm: "", email: "", fax: "", website: "", taxNumber: "" });

/** Firma bilgisi, logo, kase ve kullanicinin imzasi (profilden) */
export async function loadPdfCompany(): Promise<PdfCompany> {
  const res = await profileApi.getProfile();
  const company = res.data.company;
  let technicianSignature: any = null;
  const sig = res.data.user?.signature;
  if (sig) {
    try {
      technicianSignature = typeof sig === "string" ? JSON.parse(sig) : sig;
    } catch {
      technicianSignature = null;
    }
  }
  return {
    info: company
      ? {
          name: company.name || "",
          address: company.address || "",
          phone: company.phone || "",
          gsm: company.gsm || "",
          email: company.email || "",
          fax: company.fax || "",
          website: company.website || "",
          taxNumber: company.taxNumber || "",
        }
      : emptyCompanyInfo(),
    logo: company?.logoUrl || null,
    stamp: company?.stampUrl || null,
    technicianSignature,
  };
}

const companyFields = (c: PdfCompany) => ({
  companyLogo: c.logo,
  companyStamp: c.stamp,
  companyName: c.info.name,
  companyAddress: c.info.address,
  companyPhone: c.info.phone,
  companyGsm: c.info.gsm,
  companyEmail: c.info.email,
  companyFax: c.info.fax,
  companyWebsite: c.info.website,
  companyTaxNumber: c.info.taxNumber,
});

/** Servis kaydi -> servis formu PDF verisi (resimler gomulmeden) */
export function servicePdfData(record: ServiceRecord, c: PdfCompany): PdfData {
  return {
    docNo: record.docNo ?? null,
    customerName: record.customer,
    documentDate: record.tarih,
    serviceAddress: record.adres,
    phone: record.telefon,
    services: record.hizmetler || [],
    technical: record.teknik || [],
    fee: record.ucret,
    feeCurrency: record.ucretCurrency || "TRY",
    labor: record.labor,
    laborCurrency: record.laborCurrency || "TRY",
    kdvRate: record.kdvRate || "20",
    technician: record.teknisyen,
    technicianPhone: record.teknisyenTelefon || "",
    startTime: record.baslangic,
    endTime: record.bitis,
    details: record.detaylar,
    internalIp: record.dahiliIp,
    externalIp: record.hariciIp,
    customChips: record.customChips || {},
    customValues: record.customValues || {},
    usedProducts: (record.usedProducts || []).map((p) => ({
      name: p.name,
      quantity: p.quantity != null ? String(p.quantity) : "",
      unit: p.unit,
      unitPrice: p.unitPrice != null ? String(p.unitPrice) : "",
      currency: p.currency,
      stockItemId: p.stockItemId,
      inStock: p.inStock,
      deducted: p.deducted,
      transactionId: p.transactionId,
    })),
    productsMode: record.productsMode ?? ((record.usedProducts || []).length > 0),
    signature: record.signature || null,
    technicianSignature: record.technicianSignature || c.technicianSignature || null,
    ...companyFields(c),
    templateName: record.templateName || null,
    templateConfig: record.templateConfig || null,
  } as PdfData;
}

/** Servis PDF verisi: logo/kase gomulu ve guncel kurlarla (servis toplami dovizli olabilir) */
export async function resolveServicePdfData(record: ServiceRecord, c: PdfCompany): Promise<PdfData> {
  const base = servicePdfData(record, c);
  const [companyLogo, companyStamp, ratesResult] = await Promise.all([
    embedImage(base.companyLogo),
    embedImage(base.companyStamp),
    getTryRates(false),
  ]);
  return { ...base, companyLogo, companyStamp, tryRates: ratesResult.data } as PdfData;
}

/** Teklif kaydi -> teklif PDF verisi. Teklifin kaydettigi kur varsa o, yoksa verilen guncel kur. */
export function quotePdfData(record: QuoteRecord, c: PdfCompany, currentRates: any): QuotePdfData {
  const savedRates = record.tryRates && record.tryRates.rates && Object.keys(record.tryRates.rates).length ? record.tryRates : null;
  return {
    docNo: record.docNo ?? null,
    title: record.title || "",
    customerName: record.customer,
    contactPerson: record.contactPerson,
    documentDate: record.tarih,
    validUntil: record.validUntil,
    email: record.email,
    phone: record.telefon,
    fax: record.fax,
    website: record.website,
    address: record.adres,
    subscriberNo: record.subscriberNo,
    taxNo: record.taxNo || "",
    taxOffice: record.taxOffice || "",
    notes: record.notlar,
    lines: record.lines || [],
    ...companyFields(c),
    tryRates: savedRates || currentRates,
  } as QuotePdfData;
}

export async function resolveQuotePdfData(record: QuoteRecord, c: PdfCompany, currentRates: any): Promise<QuotePdfData> {
  const base = quotePdfData(record, c, currentRates);
  const [companyLogo, companyStamp] = await Promise.all([embedImage(base.companyLogo), embedImage(base.companyStamp)]);
  return { ...base, companyLogo, companyStamp };
}

/** Onizleme acilis yakinlastirmasi: web'de A4 (794px) pencereye sigsin (en fazla %100) */
export function initialPdfZoom(windowWidth: number): number {
  if (Platform.OS !== "web") return 50;
  return Math.max(30, Math.min(100, Math.floor(((windowWidth - 48) / 794) * 100 / 5) * 5));
}

/** HTML'den PDF: web'de indirir, mobilde paylasim penceresi */
export async function savePdf(html: string, fileName: string, dialogTitle: string): Promise<void> {
  const safe = fileName.replace(/[\\/:*?"<>|]+/g, "-").trim();
  if (Platform.OS === "web") {
    await downloadWebPdf(html, safe);
    return;
  }
  const { uri } = await Print.printToFileAsync({ html, base64: false });
  await sharePdfFile(uri, safe, { mimeType: "application/pdf", dialogTitle, UTI: "com.adobe.pdf" });
}
