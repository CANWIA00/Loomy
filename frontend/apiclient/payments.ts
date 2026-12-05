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

export const paymentApi = {
  getAll: (page: number = 0, size: number = 50, filter?: CustomerListFilter) =>
    apiClient.get<PaymentPageResponse>("/payments", { params: { page, size, ...filter } }),

  getSummary: () =>
    apiClient.get<PaymentSummary>("/payments/summary"),

  getReceivables: () =>
    apiClient.get<Receivables>("/payments/receivables"),

  updateStatus: (id: number, status: { paid?: boolean; invoiced?: boolean }) =>
    apiClient.put<PaymentRecord>(`/payments/${id}/status`, status),
};
