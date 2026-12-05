import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { Alert } from "react-native";
import { paymentApi, type PaymentRecord } from "../../apiclient/payments";
import { useLanguage } from "../../contexts/LanguageContext";
import { useFocusedPolling } from "../../hooks/useFocusedPolling";
import { matchesDocNo } from "../../utils/docNo";
import {
  parseDate, inPeriod, ageDays, inAgeBucket, monthKey,
  type StatusOption, type StatusFilter, type InvoiceFilter, type SourceFilter, type ToggleAlertState, type FinancePeriod, type AgeFilter,
} from "./types";

type Totals = { count: number; amount: number };

interface PaymentsContextValue {
  loading: boolean;
  /** Sayfanin tek donemi: ozet, grafik ve liste buna gore */
  period: FinancePeriod;
  setPeriod: (p: FinancePeriod) => void;
  /** Alacak kutusundan gelen suzgec (donemden bagimsiz, odenmemisler) */
  ageFilter: AgeFilter;
  setAgeFilter: (f: AgeFilter) => void;
  /** Odeme/fatura durumu degisince artar; ozet kartlari yeniden yuklenir */
  dataVersion: number;
  statusFilter: StatusFilter;
  setStatusFilter: (f: StatusFilter) => void;
  invoiceFilter: InvoiceFilter;
  setInvoiceFilter: (f: InvoiceFilter) => void;
  invoiceDropdownOpen: boolean;
  setInvoiceDropdownOpen: (v: boolean) => void;
  invoiceOptions: StatusOption[];
  sourceFilter: SourceFilter;
  setSourceFilter: (f: SourceFilter) => void;
  sourceDropdownOpen: boolean;
  setSourceDropdownOpen: (v: boolean) => void;
  sourceOptions: StatusOption[];
  searchQuery: string;
  setSearchQuery: (v: string) => void;
  filteredServices: PaymentRecord[];
  /** Durum sekmeleri icin: durum disindaki tum suzgeclerle sayi ve tutarlar */
  statusTotals: { all: Totals; paid: Totals; pending: Totals };
  totalElements: number;
  hasMore: boolean;
  loadMore: () => void;
  fetchData: (silent?: boolean) => void;
  formatAmount: (amount: number) => string;
  handleTogglePaid: (record: PaymentRecord) => void;
  handleToggleInvoiced: (record: PaymentRecord) => void;
  toggleAlert: ToggleAlertState;
  setToggleAlert: (v: ToggleAlertState) => void;
  invoiceAlert: ToggleAlertState;
  setInvoiceAlert: (v: ToggleAlertState) => void;
  /** Ozet/alacak kutusundan listeye gecis: sayfa listeye kaydirilir */
  focusList: () => void;
  registerFocusList: (fn: () => void) => void;
}

const PaymentsContext = createContext<PaymentsContextValue | null>(null);

export function usePayments() {
  const ctx = useContext(PaymentsContext);
  if (!ctx) throw new Error("usePayments must be used within PaymentsProvider");
  return ctx;
}

export function PaymentsProvider({ children }: { children: ReactNode }) {
  const { t } = useLanguage();

  const [records, setRecords] = useState<PaymentRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [totalElements, setTotalElements] = useState(0);
  const [loadingMore, setLoadingMore] = useState(false);
  const recordsPageRef = useRef(0);
  const [period, setPeriod] = useState<FinancePeriod>({ kind: "month", value: monthKey(new Date()) });
  const [ageFilter, setAgeFilter] = useState<AgeFilter>(null);
  const [dataVersion, setDataVersion] = useState(0);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [invoiceFilter, setInvoiceFilter] = useState<InvoiceFilter>("all");
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>("all");
  const [sourceDropdownOpen, setSourceDropdownOpen] = useState(false);
  const [invoiceDropdownOpen, setInvoiceDropdownOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [toggleAlert, setToggleAlert] = useState<ToggleAlertState>({ visible: false, record: null });
  const [invoiceAlert, setInvoiceAlert] = useState<ToggleAlertState>({ visible: false, record: null });
  const focusListRef = useRef<() => void>(() => {});

  const invoiceOptions: StatusOption[] = [
    { label: t("pay.allInvoices"), value: "all" },
    { label: t("pay.invoiced"), value: "faturalandi" },
    { label: t("pay.notInvoiced"), value: "faturalanmadi" },
  ];
  const sourceOptions: StatusOption[] = [
    { label: t("pay.sourceAll"), value: "all" },
    { label: t("pay.sourceQuote"), value: "quote" },
    { label: t("pay.sourcePlan"), value: "plan" },
    { label: t("pay.sourceDirect"), value: "direct" },
  ];

  const fetchData = useCallback(async (silent = false) => {
    try {
      if (!silent) setLoading(true);
      const res = await paymentApi.getAll(0, 100);
      setRecords(res.data.content);
      setTotalElements(res.data.totalElements);
      recordsPageRef.current = 0;
      if (silent) setDataVersion((v) => v + 1);
    } catch {
      if (!silent) Alert.alert(t("common.error"), t("pay.errorLoad"));
    } finally {
      if (!silent) setLoading(false);
    }
  }, [t]);

  const loadMore = useCallback(async () => {
    if (loadingMore) return;
    setLoadingMore(true);
    try {
      const nextPage = recordsPageRef.current + 1;
      const res = await paymentApi.getAll(nextPage, 100);
      setRecords((prev) => [...prev, ...res.data.content]);
      setTotalElements(res.data.totalElements);
      recordsPageRef.current = nextPage;
    } catch {
      Alert.alert(t("common.error"), t("pay.errorLoad"));
    } finally {
      setLoadingMore(false);
    }
  }, [loadingMore, t]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  useFocusedPolling(() => fetchData(true));

  // Durum disindaki suzgecler; durum sekmeleri sayilarini buradan alir.
  // Alacak suzgeci aktifse donem yerine alacak yasi gecerli (eski borclar da gorunsun).
  const preStatus = records
    .filter((s) => {
      if (searchQuery.trim()) {
        const hay = [s.customer, s.serviceType, s.templateName, s.source?.quoteTitle, s.source?.team].filter(Boolean).join(" ").toLocaleLowerCase("tr-TR");
        const byNo =
          (s.docNo != null && matchesDocNo(searchQuery, s.docNo, t("doc.servicePrefix"))) ||
          (s.source?.quoteDocNo != null && matchesDocNo(searchQuery, s.source.quoteDocNo, t("doc.quotePrefix")));
        if (!byNo && !hay.includes(searchQuery.trim().toLocaleLowerCase("tr-TR"))) return false;
      }
      if (ageFilter) {
        if (s.paid || !inAgeBucket(ageDays(s.tarih), ageFilter)) return false;
      } else if (!inPeriod(s.tarih, period)) return false;
      if (invoiceFilter !== "all" && (s.invoiced ? "faturalandi" : "faturalanmadi") !== invoiceFilter) return false;
      if (sourceFilter !== "all" && (s.source?.kind || "direct") !== sourceFilter) return false;
      return true;
    })
    .sort((a, b) => parseDate(b.tarih).getTime() - parseDate(a.tarih).getTime());

  const filteredServices = statusFilter === "all" ? preStatus : preStatus.filter((s) => (s.paid ? "odendi" : "bekliyor") === statusFilter);
  const sumOf = (list: PaymentRecord[]) => ({ count: list.length, amount: list.reduce((a, r) => a + (r.amount || 0), 0) });
  const statusTotals = {
    all: sumOf(preStatus),
    paid: sumOf(preStatus.filter((r) => r.paid)),
    pending: sumOf(preStatus.filter((r) => !r.paid)),
  };

  const handleTogglePaid = async (record: PaymentRecord) => {
    try {
      await paymentApi.updateStatus(record.id, { paid: !record.paid });
      setRecords((prev) => prev.map((r) => (r.id === record.id ? { ...r, paid: !r.paid } : r)));
      setDataVersion((v) => v + 1);
    } catch {
      Alert.alert(t("common.error"), t("pay.errorUpdate"));
    }
  };

  const handleToggleInvoiced = async (record: PaymentRecord) => {
    try {
      await paymentApi.updateStatus(record.id, { invoiced: !record.invoiced });
      setRecords((prev) => prev.map((r) => (r.id === record.id ? { ...r, invoiced: !r.invoiced } : r)));
    } catch {
      Alert.alert(t("common.error"), t("pay.errorUpdate"));
    }
  };

  const formatAmount = (amount: number) => `₺${amount.toLocaleString("tr-TR", { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;

  const value: PaymentsContextValue = {
    loading,
    period,
    setPeriod: (p) => {
      setPeriod(p);
      setAgeFilter(null);
    },
    ageFilter,
    setAgeFilter,
    dataVersion,
    statusFilter,
    setStatusFilter,
    invoiceFilter,
    setInvoiceFilter,
    invoiceDropdownOpen,
    setInvoiceDropdownOpen,
    invoiceOptions,
    sourceFilter,
    setSourceFilter,
    sourceDropdownOpen,
    setSourceDropdownOpen,
    sourceOptions,
    searchQuery,
    setSearchQuery,
    filteredServices,
    statusTotals,
    totalElements,
    hasMore: records.length < totalElements,
    loadMore,
    fetchData,
    formatAmount,
    handleTogglePaid,
    handleToggleInvoiced,
    toggleAlert,
    setToggleAlert,
    invoiceAlert,
    setInvoiceAlert,
    focusList: () => focusListRef.current(),
    registerFocusList: (fn) => {
      focusListRef.current = fn;
    },
  };

  return <PaymentsContext.Provider value={value}>{children}</PaymentsContext.Provider>;
}
