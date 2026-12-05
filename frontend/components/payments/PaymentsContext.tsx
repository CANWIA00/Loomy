import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { Alert } from "react-native";
import { paymentApi, type PaymentRecord, type PaymentSummary } from "../../apiclient/payments";
import { useLanguage } from "../../contexts/LanguageContext";
import { useFocusedPolling } from "../../hooks/useFocusedPolling";
import { matchesDocNo } from "../../utils/docNo";
import { LIST_SIZE, parseDate, type StatusOption, type StatusFilter, type InvoiceFilter, type SourceFilter, type TimeFilter, type ToggleAlertState } from "./types";

interface PaymentsContextValue {
  loading: boolean;
  summary: PaymentSummary | null;
  timeFilter: TimeFilter;
  setTimeFilter: (f: TimeFilter) => void;
  statusFilter: StatusFilter;
  setStatusFilter: (f: StatusFilter) => void;
  statusDropdownOpen: boolean;
  setStatusDropdownOpen: (v: boolean) => void;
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
  statusOptions: StatusOption[];
  filteredServices: PaymentRecord[];
  /** Durum sekmeleri icin: durum disindaki tum suzgeclerle sayi ve tutarlar */
  statusTotals: { all: { count: number; amount: number }; paid: { count: number; amount: number }; pending: { count: number; amount: number } };
  listPage: number;
  setListPage: (p: number) => void;
  listTotalPages: number;
  pagedServices: PaymentRecord[];
  totalElements: number;
  hasMore: boolean;
  loadMore: () => void;
  fetchData: () => void;
  formatAmount: (amount: number) => string;
  handleTogglePaid: (record: PaymentRecord) => void;
  handleToggleInvoiced: (record: PaymentRecord) => void;
  toggleAlert: ToggleAlertState;
  setToggleAlert: (v: ToggleAlertState) => void;
  invoiceAlert: ToggleAlertState;
  setInvoiceAlert: (v: ToggleAlertState) => void;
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
  const [summary, setSummary] = useState<PaymentSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [totalElements, setTotalElements] = useState(0);
  const [loadingMore, setLoadingMore] = useState(false);
  const recordsPageRef = useRef(0);
  const [timeFilter, setTimeFilter] = useState<TimeFilter>("all");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [statusDropdownOpen, setStatusDropdownOpen] = useState(false);
  const [invoiceFilter, setInvoiceFilter] = useState<InvoiceFilter>("all");
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>("all");
  const [sourceDropdownOpen, setSourceDropdownOpen] = useState(false);
  const [invoiceDropdownOpen, setInvoiceDropdownOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [listPage, setListPage] = useState(0);
  const [toggleAlert, setToggleAlert] = useState<ToggleAlertState>({ visible: false, record: null });
  const [invoiceAlert, setInvoiceAlert] = useState<ToggleAlertState>({ visible: false, record: null });

  const statusOptions: StatusOption[] = [
    { label: t("pay.allStatus"), value: "all" },
    { label: t("pay.paid"), value: "odendi" },
    { label: t("pay.pending"), value: "bekliyor" },
  ];

  const invoiceOptions: StatusOption[] = [
    { label: t("pay.allInvoices"), value: "all" },
    { label: t("pay.invoiced"), value: "faturalandi" },
    { label: t("pay.notInvoiced"), value: "faturalanmadi" },
  ];

  const fetchData = useCallback(async (silent = false) => {
    try {
      if (!silent) setLoading(true);
      const [paymentsRes, summaryRes] = await Promise.all([
        paymentApi.getAll(0, 100),
        paymentApi.getSummary(),
      ]);
      setRecords(paymentsRes.data.content);
      setTotalElements(paymentsRes.data.totalElements);
      recordsPageRef.current = 0;
      setSummary(summaryRes.data);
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

  useEffect(() => {
    setListPage(0);
  }, [searchQuery, timeFilter, statusFilter, invoiceFilter, sourceFilter]);

  const sourceOptions: StatusOption[] = [
    { label: t("pay.sourceAll"), value: "all" },
    { label: t("pay.sourceQuote"), value: "quote" },
    { label: t("pay.sourcePlan"), value: "plan" },
    { label: t("pay.sourceDirect"), value: "direct" },
  ];

  // Durum disindaki suzgecler (arama, donem, fatura, kaynak); durum sekmeleri sayilarini buradan alir
  const preStatus = records
    .filter((s) => {
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        // Musteri, servis aciklamasi, sablon ve teklif basliginda arar
        const hay = [s.customer, s.serviceType, s.templateName, s.source?.quoteTitle, s.source?.team].filter(Boolean).join(" ").toLocaleLowerCase("tr-TR");
        const byNo = (s.docNo != null && matchesDocNo(searchQuery, s.docNo, t("doc.servicePrefix"))) || (s.source?.quoteDocNo != null && matchesDocNo(searchQuery, s.source.quoteDocNo, t("doc.quotePrefix")));
        if (!byNo && !hay.includes(searchQuery.trim().toLocaleLowerCase("tr-TR"))) return false;
      }
      if (timeFilter !== "all") {
        const tarih = parseDate(s.tarih);
        const bugun = new Date();
        if (timeFilter === "gun" && tarih.toDateString() !== bugun.toDateString()) return false;
        if (timeFilter === "hafta") {
          const haftaBaslangic = new Date(bugun);
          haftaBaslangic.setDate(bugun.getDate() - bugun.getDay());
          const haftaBitis = new Date(bugun);
          haftaBitis.setDate(bugun.getDate() + (6 - bugun.getDay()));
          if (tarih < haftaBaslangic || tarih > haftaBitis) return false;
        }
        if (timeFilter === "ay" && (tarih.getMonth() !== bugun.getMonth() || tarih.getFullYear() !== bugun.getFullYear())) return false;
      }
      if (invoiceFilter !== "all") {
        const fatura = s.invoiced ? "faturalandi" : "faturalanmadi";
        if (fatura !== invoiceFilter) return false;
      }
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
      setRecords((prev) => prev.map((r) => r.id === record.id ? { ...r, paid: !r.paid } : r));
      const summaryRes = await paymentApi.getSummary();
      setSummary(summaryRes.data);
    } catch {
      Alert.alert(t("common.error"), t("pay.errorUpdate"));
    }
  };

  const handleToggleInvoiced = async (record: PaymentRecord) => {
    try {
      await paymentApi.updateStatus(record.id, { invoiced: !record.invoiced });
      setRecords((prev) => prev.map((r) => r.id === record.id ? { ...r, invoiced: !r.invoiced } : r));
    } catch {
      Alert.alert(t("common.error"), t("pay.errorUpdate"));
    }
  };

  const formatAmount = (amount: number) => {
    return `₺${amount.toLocaleString("tr-TR", { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
  };

  const listTotalPages = Math.ceil(filteredServices.length / LIST_SIZE);
  const pagedServices = filteredServices.slice(listPage * LIST_SIZE, (listPage + 1) * LIST_SIZE);

  const value: PaymentsContextValue = {
    loading,
    summary,
    timeFilter,
    setTimeFilter,
    statusFilter,
    setStatusFilter,
    statusDropdownOpen,
    setStatusDropdownOpen,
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
    statusOptions,
    filteredServices,
    statusTotals,
    listPage,
    setListPage,
    listTotalPages,
    pagedServices,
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
  };

  return (
    <PaymentsContext.Provider value={value}>
      {children}
    </PaymentsContext.Provider>
  );
}
