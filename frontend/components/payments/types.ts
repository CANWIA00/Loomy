import type { PaymentRecord } from "../../apiclient/payments";

export type StatusFilter = "all" | "odendi" | "bekliyor";
export type InvoiceFilter = "all" | "faturalandi" | "faturalanmadi";
/** Odemenin kaynagi: tekliften / plandan (teklifsiz) / servis ekranindan dogrudan */
export type SourceFilter = "all" | "quote" | "plan" | "direct";
export type StatusOption = { label: string; value: string };

/**
 * Finans sayfasinin tek donemi: ozet kartlar, grafik ve odeme listesi buna gore.
 * month: "2026-12" · year: "2026" · all: tum zamanlar
 */
export type FinancePeriod = { kind: "month"; value: string } | { kind: "year"; value: string } | { kind: "all" };

/**
 * Alacak yasi suzgeci (alacak kutularindan): odenmemis servisler, donemden bagimsiz.
 * "any": tum odenmemisler (orn. bir musterinin butun borclari).
 */
export type AgeFilter = "0-30" | "31-60" | "60+" | "any" | null;

export interface ToggleAlertState {
  visible: boolean;
  record: PaymentRecord | null;
}

export const parseDate = (tarih: string): Date => {
  const sep = tarih.includes(".") ? "." : "/";
  const parts = tarih.split(sep);
  if (parts.length === 3) {
    return new Date(parseInt(parts[2]), parseInt(parts[1]) - 1, parseInt(parts[0]));
  }
  return new Date(0);
};

const pad = (n: number) => String(n).padStart(2, "0");
export const monthKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;

/** Servis tarihi donemin icinde mi */
export const inPeriod = (tarih: string, p: FinancePeriod): boolean => {
  if (p.kind === "all") return true;
  const d = parseDate(tarih);
  if (!d.getTime()) return false;
  return p.kind === "year" ? String(d.getFullYear()) === p.value : monthKey(d) === p.value;
};

/** Servis tarihinden bugune gun */
export const ageDays = (tarih: string): number | null => {
  const d = parseDate(tarih);
  if (!d.getTime()) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.max(0, Math.floor((today.getTime() - d.getTime()) / 86400000));
};

export const inAgeBucket = (days: number | null, f: Exclude<AgeFilter, null>): boolean => {
  if (f === "any") return true;
  if (days == null) return f === "0-30";
  if (f === "0-30") return days <= 30;
  if (f === "31-60") return days > 30 && days <= 60;
  return days > 60;
};
