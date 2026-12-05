import type { CustomerListFilter } from "./services";
import apiClient from "./client";

/** Odemenin kaynagi: servis formu -> (varsa) plan -> (varsa) teklif */
export interface PaymentSource {
  /** quote: tekliften · plan: teklifsiz plan / elle eklenen servis · direct: servis ekranindan dogrudan */
  kind: "quote" | "plan" | "direct";
  jobId: number | null;
  jobDate: string | null;
  team: string | null;
  quoteId: number | null;
  /** Firma ici teklif numarasi (T-12) */
  quoteDocNo: number | null;
  quoteTitle: string | null;
  /** Teklif listesinde gorunen tarih */
  quoteDate: string | null;
  /** Teklifin KDV dahil toplami (TL); dovizli teklifte kur yoksa null */
  quoteTotal: number | null;
}

export interface PaymentRecord {
  id: number;
  customer: string;
  customerId?: string;
  tarih: string;
  serviceType: string;
  amount: number;
  paid: boolean;
  invoiced: boolean;
  /** Kesilen satis faturasi no (bos olabilir) ve tarihi GG/AA/YYYY */
  invoiceNo?: string | null;
  invoiceDate?: string | null;
  /** Servis listesinde kaydin gorundugu sablon adi */
  templateName?: string | null;
  /** Firma ici servis numarasi (S-12) */
  docNo?: number | null;
  source?: PaymentSource;
}

export interface PaymentSummary {
  paidTotal: number;
  pendingTotal: number;
  total: number;
  paidCount: number;
  pendingCount: number;
  totalCount: number;
}

/** Alacak takibi: odenmemis servisler yasa gore (donemden bagimsiz) */
export interface Receivables {
  /** Fatura takibi: faturasi kesilmemis servisler (donemden bagimsiz) */
  unbilled?: { count: number; amount: number; oldestDays: number };
  total: number;
  count: number;
  buckets: { key: "0-30" | "31-60" | "60+"; count: number; amount: number }[];
  topCustomers: { customer: string; customerId: string | null; amount: number; count: number; oldestDays: number }[];
}

export interface PaymentPageResponse {
  content: PaymentRecord[];
  totalElements: number;
  totalPages: number;
  number: number;
  size: number;
}

/** GIB portalinda elle fatura kesmek icin hazir bilgi (uygulama fatura kesmez) */
export interface InvoiceDraftLine {
  name: string;
  quantity: number;
  unit: string;
  unitPrice: number;
  vatRate: number;
  net: number;
  vat: number;
  gross: number;
}
export type InvoiceDraftWarning =
  | "noTaxNo" | "badTaxNo" | "noTaxOffice" | "noAddress" | "noCustomerCard"
  | "multiCustomer" | "mixedCurrency" | "summaryLine" | "zeroAmount";
export interface InvoiceDraft {
  buyer: {
    customerId: string | null;
    name: string;
    taxNo: string;
    taxIdKind: "vkn" | "tckn" | null;
    taxOffice: string;
    address: string;
    email: string;
    phone: string;
  };
  currency: string;
  lines: InvoiceDraftLine[];
  totals: { net: number; vat: number; gross: number };
  note: string;
  serviceIds: number[];
  warnings: InvoiceDraftWarning[];
}

export const paymentApi = {
  getAll: (page: number = 0, size: number = 50, filter?: CustomerListFilter) =>
    apiClient.get<PaymentPageResponse>("/payments", { params: { page, size, ...filter } }),

  getSummary: () =>
    apiClient.get<PaymentSummary>("/payments/summary"),

  getReceivables: () =>
    apiClient.get<Receivables>("/payments/receivables"),

  updateStatus: (id: number, status: { paid?: boolean; invoiced?: boolean; invoiceNo?: string; invoiceDate?: string }) =>
    apiClient.put<PaymentRecord>(`/payments/${id}/status`, status),

  /** Secilen servisleri tek fatura no/tarihiyle faturalandi isaretler */
  bulkInvoice: (ids: number[], invoiceNo: string, invoiceDate: string) =>
    apiClient.put<PaymentRecord[]>("/payments/invoice", { ids, invoiceNo, invoiceDate }),

  /** GIB portali icin alici, kalem ve tutarlar (fatura kesmez) */
  getInvoiceDraft: (ids: number[]) => apiClient.post<InvoiceDraft>("/payments/invoice-draft", { ids }),
};
