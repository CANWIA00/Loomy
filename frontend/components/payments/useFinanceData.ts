import { useEffect, useState } from "react";
import { financeApi, type FinanceOverview, type FinanceTimeline } from "../../apiclient/finance";
import { paymentApi, type Receivables } from "../../apiclient/payments";
import { useCurrency } from "../../contexts/CurrencyContext";
import type { FinancePeriod } from "./types";

/** TL tutar kura ihtiyac duymaz; dovizler kurla cevrilir */
const toTry = (val: number, cur: string, convert: (a: number, c: string) => number | null) =>
  (cur || "TRY").toUpperCase() === "TRY" ? val : convert(val, cur);

/** Para birimi haritasini TL'ye cevirir; bir dovizin kuru yoksa null (doviz kirilimi gosterilir) */
export function mapToTry(map: Record<string, number> | undefined, convert: (a: number, c: string) => number | null): number | null {
  let total = 0;
  for (const [cur, val] of Object.entries(map || {})) {
    if (!val) continue;
    const v = toTry(val, cur, convert);
    if (v == null) return null;
    total += v;
  }
  return total;
}

/** Seri TL'ye; kuru olmayan doviz atlanir ve partial=true (grafikte not gosterilir) */
function seriesToTry(map: Record<string, number[]>, convert: (a: number, c: string) => number | null, length: number) {
  const out = new Array<number>(length).fill(0);
  let partial = false;
  for (const [cur, vals] of Object.entries(map || {})) {
    for (let i = 0; i < length; i++) {
      if (!vals[i]) continue;
      const v = toTry(vals[i], cur, convert);
      if (v == null) partial = true;
      else out[i] += v;
    }
  }
  return { values: out, partial };
}

export interface FinanceData {
  loading: boolean;
  error: boolean;
  overview: FinanceOverview | null;
  receivables: Receivables | null;
  /** TL'ye cevrilmis; kur yoksa null (doviz kirilimi gosterilir) */
  expenseTry: number | null;
  stockTry: number | null;
  /** Grafik: tahsilat ve gider (TL), donem etiketleriyle */
  chart: { kind: "daily" | "monthly"; periods: string[]; received: number[]; expense: number[]; partial: boolean } | null;
}

/**
 * Finans sayfasi verisi: secili donemin ozeti, grafik serisi ve alacak takibi.
 * version degisince (odeme durumu degisti) yeniden yuklenir.
 */
export function useFinanceData(period: FinancePeriod, version: number): FinanceData {
  const { convert, loading: ratesLoading } = useCurrency();
  const [overview, setOverview] = useState<FinanceOverview | null>(null);
  const [timeline, setTimeline] = useState<FinanceTimeline | null>(null);
  const [receivables, setReceivables] = useState<Receivables | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const key = period.kind === "all" ? "all" : `${period.kind}:${period.value}`;

  useEffect(() => {
    let alive = true;
    setLoading(true);
    const overviewParam = period.kind === "all" ? undefined : period.value;
    const timelineParams = period.kind === "month" ? { month: period.value } : period.kind === "year" ? { year: period.value } : { months: 12 };
    Promise.all([financeApi.getOverview(overviewParam), financeApi.getTimeline(timelineParams), paymentApi.getReceivables()])
      .then(([o, tl, r]) => {
        if (!alive) return;
        setOverview(o.data);
        setTimeline(tl.data);
        setReceivables(r.data);
        setError(false);
      })
      .catch(() => alive && setError(true))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, version]);

  const expenseTry = overview && !ratesLoading ? mapToTry(overview.expenseByCurrency, convert) : null;
  // Stok degeri: donem secimine bakilmaksizin bugunku elde olan (anlik durum, akis degil)
  const stockTry = overview && !ratesLoading ? mapToTry(overview.stockByCurrency, convert) : null;

  let chart: FinanceData["chart"] = null;
  if (timeline && !ratesLoading) {
    const n = timeline.periods.length;
    const expense = seriesToTry(timeline.expenseByCurrency, convert, n);
    const kind = timeline.kind === "daily" ? "daily" : "monthly";
    // Gelecek gun/aylar grafikte duz bir cizgi gibi gorunmesin: bugune kadar kes
    const d = new Date();
    const pad = (x: number) => String(x).padStart(2, "0");
    const limit = kind === "daily" ? `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` : `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
    let end = n;
    while (end > 1 && timeline.periods[end - 1] > limit) end--;
    chart = {
      kind,
      periods: timeline.periods.slice(0, end),
      received: timeline.received.slice(0, end),
      expense: expense.values.slice(0, end),
      partial: expense.partial,
    };
  }

  return { loading: loading || ratesLoading, error, overview, receivables, expenseTry, stockTry, chart };
}
