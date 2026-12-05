import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { Dimensions, Platform, type ScrollView } from "react-native";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import * as Print from "expo-print";

import { generateQuotePDFHtml } from "../QuotePDF";
import { shareWebPdf, downloadWebPdf } from "../../utils/webPdf";
import { embedImage } from "../../utils/pdfAssets";
import { sharePdfFile } from "../../utils/sharePdf";
import { quotePdfData, resolveQuotePdfData } from "../../utils/documentPdf";
import { matchesDocNo } from "../../utils/docNo";
import { profileApi } from "../../apiclient/profile";
import { quoteApi, QuoteRecord, type QuoteStatus } from "../../apiclient/quotes";
import { customerApi, Customer } from "../../apiclient/customers";
import { useLanguage } from "../../contexts/LanguageContext";
import { useAuth } from "../../contexts/AuthContext";
import { useCurrency } from "../../contexts/CurrencyContext";
import { freshQuoteForm, todayDateInput, emptyLine, parseNumericInput, initialNewCustomerForm, type QuoteFormData, type QuotePdfData, type QuotePdfKind, type QuoteFilter, type NewCustomerFormData, validateQuoteForm, hasQuoteErrors, isValidTaxNo, NO_QUOTE_ERRORS, type QuoteValidation } from "./types";

interface DeleteAlertState {
  visible: boolean;
  record: QuoteRecord | null;
}

interface ResultAlertState {
  visible: boolean;
  type: "success" | "error" | "warning";
  title: string;
  message: string;
}

export type RequiredErrors = QuoteValidation;
const NO_REQUIRED_ERRORS: RequiredErrors = NO_QUOTE_ERRORS;

interface QuoteContextValue {
  loading: boolean;
  refreshRecords: () => void;
  form: QuoteFormData;
  updateForm: (key: keyof QuoteFormData, value: string) => void;
  updateLine: (index: number, key: "name" | "details" | "quantity" | "unitPrice" | "currency" | "unit", value: string) => void;
  addLine: () => void;
  removeLine: (index: number) => void;
  requiredErrors: RequiredErrors;
  scrollRef: React.RefObject<ScrollView | null>;
  isEditing: boolean;
  handleCancelEditing: () => void;
  handleClear: () => void;
  handleSave: () => void;
  showForm: boolean;
  setShowForm: (v: boolean) => void;
  /** Telefonda: yeni teklif icin formu tam ekran acar. */
  openNewQuote: () => void;
  /** Telefonda: form ekranini kapatip listeye doner (onay cagiran tarafta). */
  closeFormScreen: () => void;
  /** Form, acildigi/yuklendigi andan beri degisti mi? */
  isFormDirty: () => boolean;
  /** Kaydette eksik alan varsa artar; form ilk hatali alana kaydirir. */
  errorScrollNonce: number;
  customerList: Customer[];
  selectedCustomerId: string | null;
  clearCustomerSelection: () => void;
  selectCustomer: (c: Customer) => void;
  customerSelectModal: boolean;
  setCustomerSelectModal: (v: boolean) => void;
  customerSearch: string;
  setCustomerSearch: (v: string) => void;
  newCustomerModal: boolean;
  setNewCustomerModal: (v: boolean) => void;
  newCustomerForm: NewCustomerFormData;
  updateNewCustomerForm: (key: keyof NewCustomerFormData, value: string) => void;
  resetNewCustomerForm: () => void;
  createNewCustomer: () => void;
  filteredRecords: QuoteRecord[];
  /** Durum filtresi ("all" = hepsi) ve durum basina teklif sayilari. */
  statusFilter: QuoteStatus | "all";
  setStatusFilter: (s: QuoteStatus | "all") => void;
  statusCounts: Record<QuoteStatus, number>;
  setQuoteStatus: (record: QuoteRecord, status: QuoteStatus) => Promise<void>;
  /** Tekliften servis formu: teklif kabul edilir (is planlamaya duser) ve form o ise bagli acilir. */
  createServiceFromQuote: (record: QuoteRecord) => Promise<void>;
  /** Musteri kaydi olmayan teklifte kabul/servis oncesi "musteri kaydedilsin mi?" sorusu */
  customerPrompt: { record: QuoteRecord; action: "accept" | "service" } | null;
  customerPromptSaving: boolean;
  resolveCustomerPrompt: (choice: "save" | "skip" | "cancel") => Promise<void>;
  filter: QuoteFilter;
  setFilter: (f: QuoteFilter) => void;
  filterDate: string;
  setFilterDate: (v: string) => void;
  filterCustomer: string;
  setFilterCustomer: (v: string) => void;
  resetFilters: () => void;
  handleView: (record: QuoteRecord) => void;
  openQuotePDF: (record: QuoteRecord) => void;
  handleShare: (record: QuoteRecord) => void;
  /** Kabul edilen tekliften proforma fatura onizlemesi (vergi no yoksa uyari acar) */
  openProforma: (record: QuoteRecord) => void;
  /** Vergi no eksik oldugu icin proformasi cikarilamayan teklif */
  proformaMissingTax: QuoteRecord | null;
  setProformaMissingTax: (v: QuoteRecord | null) => void;
  /** Onizlemedeki belgenin turu (pencere basligi icin) */
  pdfPreviewKind: QuotePdfKind;
  handleEdit: (record: QuoteRecord) => void;
  /** Proforma icin vergi no eksik: teklifi duzenlemeye acar, vergi no alani kirmizi ve gorunur */
  editForProforma: (record: QuoteRecord) => void;
  handleDuplicate: (record: QuoteRecord) => void;
  deleteAlert: DeleteAlertState;
  setDeleteAlert: (v: DeleteAlertState) => void;
  handleDelete: (record: QuoteRecord) => void;
  resultAlert: ResultAlertState;
  setResultAlert: (v: ResultAlertState) => void;
  pdfPreviewVisible: boolean;
  setPdfPreviewVisible: (v: boolean) => void;
  pdfPreviewHtml: string;
  pdfZoom: number;
  setPdfZoom: React.Dispatch<React.SetStateAction<number>>;
  handleDownloadPDF: () => void;
  /** Onizlemedeki belgeyi (teklif/proforma) paylasir: WhatsApp, e-posta vb. */
  handleSharePreview: () => void;
}

const QuoteContext = createContext<QuoteContextValue | undefined>(undefined);

export function useQuotes() {
  const ctx = useContext(QuoteContext);
  if (!ctx) throw new Error("useQuotes must be used within QuotesProvider");
  return ctx;
}

export function QuotesProvider({ children }: { children: ReactNode }) {
  const { t, locale } = useLanguage();
  const { rates } = useCurrency();
  // Telefonda (768px alti) liste once gelir; form "Yeni Teklif" ile tam ekran acilir.
  const isPhoneNow = () => Dimensions.get("window").width < 768;
  const initialFormRef = useRef<QuoteFormData>(freshQuoteForm());
  const [form, setFormState] = useState<QuoteFormData>(initialFormRef.current);
  // Formun acildigi/yuklendigi andaki hali: kaydedilmemis degisiklik kontrolu icin.
  const baselineRef = useRef<string>(JSON.stringify(initialFormRef.current));
  const loadForm = (f: QuoteFormData) => {
    baselineRef.current = JSON.stringify(f);
    setFormState(f);
  };
  const setForm = setFormState;
  const [errorScrollNonce, setErrorScrollNonce] = useState(0);
  const [requiredErrors, setRequiredErrors] = useState<RequiredErrors>({ ...NO_REQUIRED_ERRORS });
  const [records, setRecords] = useState<QuoteRecord[]>([]);
  const [filter, setFilter] = useState<QuoteFilter>("all");
  const [showForm, setShowForm] = useState(() => !isPhoneNow());
  const [filterDate, setFilterDate] = useState("");
  const [filterCustomer, setFilterCustomer] = useState("");
  const [statusFilter, setStatusFilter] = useState<QuoteStatus | "all">("all");
  const [customerList, setCustomerList] = useState<Customer[]>([]);
  const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(null);
  const [customerSelectModal, setCustomerSelectModal] = useState(false);
  const [customerSearch, setCustomerSearch] = useState("");
  const [newCustomerModal, setNewCustomerModal] = useState(false);
  const [newCustomerForm, setNewCustomerForm] = useState<NewCustomerFormData>({ ...initialNewCustomerForm });
  const [pdfPreviewVisible, setPdfPreviewVisible] = useState(false);
  const [pdfPreviewHtml, setPdfPreviewHtml] = useState("");
  const [pdfPreviewData, setPdfPreviewData] = useState<QuotePdfData | null>(null);
  const [proformaMissingTax, setProformaMissingTax] = useState<QuoteRecord | null>(null);
  const [pdfZoom, setPdfZoom] = useState(50);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [loading, setLoading] = useState(false);
  const [deleteAlert, setDeleteAlert] = useState<DeleteAlertState>({ visible: false, record: null });
  const [resultAlert, setResultAlert] = useState<ResultAlertState>({ visible: false, type: "success", title: "", message: "" });
  const companyLogoRef = useRef<string | null>(null);
  const companyStampRef = useRef<string | null>(null);
  const scrollRef = useRef<ScrollView>(null);
  // Duzenle/Kopyala sonrasi form sayfanin ustunde dolar; kullanici listede kalmasin diye
  // forma kaydirilir. Form render edildikten sonra kaydirmak icin kisa gecikme.
  const scrollToForm = () => {
    setTimeout(() => scrollRef.current?.scrollTo({ y: 0, animated: true }), 50);
  };
  const companyInfoRef = useRef<{ name: string; address: string; phone: string; gsm: string; email: string; fax: string; website: string; taxNumber: string }>({
    name: "",
    address: "",
    phone: "",
    gsm: "",
    email: "",
    fax: "",
    website: "",
    taxNumber: "",
  });

  const fetchRecords = useCallback(async () => {
    try {
      const res = await quoteApi.getAll(0, 100);
      setRecords(res.data.content);
    } catch (e: any) {
      console.warn("fetchRecords (quotes) failed:", e?.message || e);
    }
  }, []);

  const fetchCustomers = useCallback(async () => {
    try {
      const res = await customerApi.getAllSimple();
      setCustomerList(res.data);
    } catch (e: any) {
      console.warn("fetchCustomers (quotes) failed:", e?.message || e);
    }
  }, []);

  const loadCompany = useCallback(async () => {
    try {
      const res = await profileApi.getProfile();
      const company = res.data.company;
      if (company) {
        companyInfoRef.current = {
          name: company.name || "",
          address: company.address || "",
          phone: company.phone || "",
          gsm: company.gsm || "",
          email: company.email || "",
          fax: company.fax || "",
          website: company.website || "",
          taxNumber: company.taxNumber || "",
        };
        companyLogoRef.current = company.logoUrl || null;
        companyStampRef.current = company.stampUrl || null;
      }
    } catch (e: any) {
      console.warn("loadCompany (quotes) failed:", e?.message || e);
    }
  }, []);

  useEffect(() => {
    fetchRecords();
    fetchCustomers();
    loadCompany();
  }, [fetchRecords, fetchCustomers, loadCompany]);

  useFocusEffect(
    useCallback(() => {
      fetchRecords();
      loadCompany();
    }, [fetchRecords, loadCompany])
  );

  const updateForm = (key: keyof QuoteFormData, value: string) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (key === "customerName" && value.trim()) {
      setRequiredErrors((prev) => (prev.customerName ? { ...prev, customerName: false } : prev));
    }
    if (key === "taxNo" && isValidTaxNo(value)) {
      setRequiredErrors((prev) => (prev.taxNo ? { ...prev, taxNo: null } : prev));
    }
    if (key === "documentDate" || key === "validUntil") {
      // Tarih hatalari iki alana birden bagli (gecerlilik >= belge tarihi); sadece tarihleri yeniden degerlendir.
      setRequiredErrors((prev) => {
        if (!prev.documentDate && !prev.validUntil) return prev;
        const next = validateQuoteForm({ ...form, [key]: value });
        return { ...prev, documentDate: prev.documentDate ? next.documentDate : null, validUntil: prev.validUntil ? next.validUntil : null };
      });
    }
  };

  const updateLine = (index: number, key: "name" | "details" | "quantity" | "unitPrice" | "currency" | "unit", value: string) => {
    setForm((prev) => {
      const lines = prev.lines.map((l, i) => {
        if (i !== index) return l;
        if (key === "quantity" || key === "unitPrice") {
          return { ...l, [key]: value.replace(/[^0-9.,]/g, "") };
        }
        return { ...l, [key]: value };
      });
      return { ...prev, lines };
    });
    const drop = (arr: number[]) => arr.filter((i) => i !== index);
    if (key === "name" && value.trim()) {
      setRequiredErrors((prev) => (prev.lines.includes(index) ? { ...prev, lines: drop(prev.lines) } : prev));
    }
    if (key === "quantity" && parseNumericInput(value) > 0) {
      setRequiredErrors((prev) => (prev.quantity.includes(index) ? { ...prev, quantity: drop(prev.quantity) } : prev));
    }
    if (key === "unitPrice" && parseNumericInput(value) > 0) {
      setRequiredErrors((prev) => (prev.unitPrice.includes(index) ? { ...prev, unitPrice: drop(prev.unitPrice) } : prev));
    }
  };

  const addLine = () => setForm((prev) => ({ ...prev, lines: [...prev.lines, emptyLine()] }));

  const removeLine = (index: number) => {
    setForm((prev) => ({ ...prev, lines: prev.lines.filter((_, i) => i !== index) }));
    const shift = (arr: number[]) => arr.filter((i) => i !== index).map((i) => (i > index ? i - 1 : i));
    setRequiredErrors((prev) => ({
      ...prev,
      lines: shift(prev.lines),
      quantity: shift(prev.quantity),
      unitPrice: shift(prev.unitPrice),
    }));
  };

  const handleSave = () => {
    const errors = validateQuoteForm(form);
    if (hasQuoteErrors(errors)) {
      setRequiredErrors(errors);
      // Eksikler uyari penceresinde listelenir; arkada form ilk hatali alana kayar.
      setErrorScrollNonce((n) => n + 1);
      const missing: string[] = [];
      if (errors.customerName) missing.push(`• ${t("qot.customerName")}`);
      if (errors.taxNo) missing.push(`• ${t("qot.taxNo")} (${t("qot.errTaxNoField")})`);
      if (errors.documentDate) missing.push(`• ${t("qot.documentDate")}${errors.documentDate === "invalid" ? ` (${t("qot.errDateInvalid")})` : ""}`);
      if (errors.validUntil) {
        const why = errors.validUntil === "invalid" ? t("qot.errDateInvalid") : errors.validUntil === "beforeDocument" ? t("qot.errBeforeDocument") : "";
        missing.push(`• ${t("qot.validUntil").replace(/:$/, "")}${why ? ` (${why})` : ""}`);
      }
      const lineIdx = Array.from(new Set([...errors.lines, ...errors.quantity, ...errors.unitPrice])).sort((x, y) => x - y);
      lineIdx.forEach((i) => {
        const parts: string[] = [];
        if (errors.lines.includes(i)) parts.push(t("qot.productName").toLocaleLowerCase(locale));
        if (errors.quantity.includes(i)) parts.push(t("qot.quantity").toLocaleLowerCase(locale));
        if (errors.unitPrice.includes(i)) parts.push(t("qot.unitPrice").toLocaleLowerCase(locale));
        missing.push(`• ${t("qot.lineN", { n: String(i + 1) })}: ${parts.join(", ")}`);
      });
      setResultAlert({
        visible: true,
        type: "warning",
        title: t("qot.requiredTitle"),
        message: `${t("qot.requiredFieldsMissing")}\n${missing.join("\n")}`,
      });
      return;
    }

    const validLines = form.lines.filter((l) => l.name || l.details);
    const finalForm = { ...form, lines: validLines };
    setForm(finalForm);
    setRequiredErrors({ ...NO_REQUIRED_ERRORS });
    persist(finalForm);
  };

  const persist = async (dataToSave: QuoteFormData) => {
    setLoading(true);
    try {
      const payload: Omit<QuoteRecord, "id"> = {
        title: dataToSave.title || "",
        tarih: dataToSave.documentDate || new Date().toLocaleDateString(locale),
        customer: dataToSave.customerName,
        customerId: selectedCustomerId || undefined,
        contactPerson: dataToSave.contactPerson,
        email: dataToSave.email,
        telefon: dataToSave.phone,
        fax: dataToSave.fax,
        website: dataToSave.website,
        adres: dataToSave.address,
        subscriberNo: dataToSave.subscriberNo,
        taxNo: dataToSave.taxNo.trim(),
        taxOffice: dataToSave.taxOffice.trim(),
        notlar: dataToSave.notes,
        validUntil: dataToSave.validUntil,
        lines: (dataToSave.lines || []).map((l) => ({
          name: l.name,
          details: l.details,
          quantity: parseNumericInput(l.quantity),
          unitPrice: parseNumericInput(l.unitPrice),
          currency: l.currency || "TRY",
          unit: l.unit || "Adet",
        })),
      };
      if (isEditing && editingId !== null) {
        const existingRecord = records.find((r) => r.id === editingId);
        const updatePayload =
          existingRecord && !existingRecord.tryRates && rates
            ? { ...payload, tryRates: rates }
            : payload;
        await quoteApi.update(editingId, updatePayload);
        setResultAlert({ visible: true, type: "success", title: t("qot.success"), message: t("qot.successUpdated") });
      } else {
        await quoteApi.create(rates ? { ...payload, tryRates: rates } : payload);
        setResultAlert({ visible: true, type: "success", title: t("qot.success"), message: t("qot.successCreated") });
      }
      resetForm();
      if (isPhoneNow()) setShowForm(false);
      fetchRecords();
    } catch {
      setResultAlert({ visible: true, type: "error", title: t("qot.error"), message: t("qot.errorSave") });
    } finally {
      setLoading(false);
    }
  };

  const resetForm = () => {
    loadForm(freshQuoteForm());
    setRequiredErrors({ ...NO_REQUIRED_ERRORS });
    setEditingId(null);
    setIsEditing(false);
    setSelectedCustomerId(null);
  };

  const handleCancelEditing = () => resetForm();

  const handleClear = () => resetForm();

  const isFormDirty = () => JSON.stringify(form) !== baselineRef.current;

  const openNewQuote = () => {
    resetForm();
    setShowForm(true);
    scrollToForm();
  };

  const closeFormScreen = () => {
    resetForm();
    setShowForm(false);
  };

  const handleEdit = (record: QuoteRecord, opts?: { scrollTop?: boolean }) => {
    loadForm({
      title: record.title || "",
      customerName: record.customer || "",
      contactPerson: record.contactPerson || "",
      email: record.email || "",
      phone: record.telefon || "",
      fax: record.fax || "",
      website: record.website || "",
      address: record.adres || "",
      subscriberNo: record.subscriberNo || "",
      taxNo: record.taxNo || "",
      taxOffice: record.taxOffice || "",
      documentDate: record.tarih || "",
      validUntil: record.validUntil || "",
      notes: record.notlar || "",
      lines: record.lines?.length
        ? record.lines.map((l) => ({
            name: l.name,
            details: l.details,
            quantity: l.quantity != null ? String(l.quantity).replace(".", ",") : "1",
            unitPrice: l.unitPrice != null ? String(l.unitPrice).replace(".", ",") : "",
            currency: l.currency || "TRY",
            unit: l.unit || "Adet",
          }))
        : [emptyLine()],
    });
    setSelectedCustomerId(record.customerId || null);
    setEditingId(record.id);
    setIsEditing(true);
    setShowForm(true);
    setRequiredErrors({ ...NO_REQUIRED_ERRORS });
    // Proformadan gelindiginde form en uste degil vergi no alanina kayar
    if (opts?.scrollTop !== false) scrollToForm();
  };

  const editForProforma = (record: QuoteRecord) => {
    handleEdit(record, { scrollTop: false });
    setRequiredErrors({ ...NO_REQUIRED_ERRORS, taxNo: "required" });
    // Form vergi no alanina kayar (telefonda katli musteri detaylari da acilir)
    setErrorScrollNonce((n) => n + 1);
  };

  const handleDuplicate = (record: QuoteRecord) => {
    loadForm({
      title: record.title || "",
      customerName: record.customer || "",
      contactPerson: record.contactPerson || "",
      email: record.email || "",
      phone: record.telefon || "",
      fax: record.fax || "",
      website: record.website || "",
      address: record.adres || "",
      subscriberNo: record.subscriberNo || "",
      taxNo: record.taxNo || "",
      taxOffice: record.taxOffice || "",
      documentDate: todayDateInput(),
      validUntil: todayDateInput(),
      notes: record.notlar || "",
      lines: record.lines?.length
        ? record.lines.map((l) => ({
            name: l.name,
            details: l.details,
            quantity: l.quantity != null ? String(l.quantity).replace(".", ",") : "1",
            unitPrice: l.unitPrice != null ? String(l.unitPrice).replace(".", ",") : "",
            currency: l.currency || "TRY",
            unit: l.unit || "Adet",
          }))
        : [emptyLine()],
    });
    setSelectedCustomerId(record.customerId || null);
    setEditingId(null);
    setIsEditing(false);
    setShowForm(true);
    setRequiredErrors({ ...NO_REQUIRED_ERRORS });
    scrollToForm();
  };

  const handledEditIdRef = useRef<string>("");
  const searchParams = useLocalSearchParams<{ edit?: string; view?: string }>();
  const viewParamId = typeof searchParams.view === "string" ? searchParams.view : "";
  const handledViewIdRef = useRef("");
  useEffect(() => {
    // Parametre temizlenince ayni teklife (orn. odeme listesinden) tekrar gidilebilsin
    if (!viewParamId) {
      handledViewIdRef.current = "";
      return;
    }
    if (handledViewIdRef.current === viewParamId) return;
    handledViewIdRef.current = viewParamId;
    // Liste sayfalanmis olabilir: kayit listede yoksa tek teklif olarak cekilir.
    const clear = () => router.setParams({ view: undefined } as any);
    const rec = records.find((r) => String(r.id) === viewParamId);
    if (rec) { handleView(rec); clear(); return; }
    quoteApi.getById(Number(viewParamId)).then((res) => handleView(res.data)).catch(() => {
      setResultAlert({ visible: true, type: "error", title: t("qot.error"), message: t("qot.errorLoadOne") });
    }).finally(clear);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewParamId, records.length]);
  const editParamId = typeof searchParams.edit === "string" ? searchParams.edit : "";
  useEffect(() => {
    if (!editParamId || handledEditIdRef.current === editParamId) return;
    const rec = records.find((r) => String(r.id) === editParamId);
    if (!rec) return;
    handledEditIdRef.current = editParamId;
    handleEdit(rec);
  }, [editParamId, records, handleEdit]);

  const statusCounts: Record<QuoteStatus, number> = { PENDING: 0, ACCEPTED: 0, REJECTED: 0 };
  records.forEach((r) => { statusCounts[r.status || "PENDING"] += 1; });

  // Durum degisikligi ekranda hemen gorunur; sunucu hata verirse eski haline doner.
  // --- Musteri kaydi olmayan teklif: kabul ederken / servis formu acarken sor ---
  const { user } = useAuth();
  const canSaveCustomer = user?.role === "ADMIN";
  const [customerPrompt, setCustomerPrompt] = useState<{ record: QuoteRecord; action: "accept" | "service" } | null>(null);
  const [customerPromptSaving, setCustomerPromptSaving] = useState(false);
  const needsCustomerPrompt = (record: QuoteRecord) =>
    canSaveCustomer && !record.customerId && !!record.customer?.trim();

  const resolveCustomerPrompt = async (choice: "save" | "skip" | "cancel") => {
    const prompt = customerPrompt;
    if (!prompt) return;
    if (choice === "cancel") { setCustomerPrompt(null); return; }
    let record = prompt.record;
    let savedName: string | null = null;
    if (choice === "save") {
      setCustomerPromptSaving(true);
      try {
        const res = await quoteApi.saveCustomer(record.id);
        record = { ...record, customerId: res.data.customer.id };
        savedName = res.data.customer.companyName;
        setRecords((prev) => prev.map((r) => (r.id === record.id ? { ...r, customerId: res.data.customer.id } : r)));
        if (res.data.created) {
          customerApi.getAllSimple().then((r) => setCustomerList(r.data)).catch(() => {});
        }
      } catch (error: any) {
        setCustomerPromptSaving(false);
        setCustomerPrompt(null);
        setResultAlert({ visible: true, type: "error", title: t("qot.error"), message: error?.response?.data?.message || t("qot.errorSaveCustomer") });
        return;
      }
      setCustomerPromptSaving(false);
    }
    setCustomerPrompt(null);
    if (prompt.action === "accept") await applyQuoteStatus(record, "ACCEPTED", savedName);
    else await openServiceFromQuote(record);
  };

  const setQuoteStatus = async (record: QuoteRecord, status: QuoteStatus) => {
    if (status === "ACCEPTED" && (record.status || "PENDING") !== "ACCEPTED" && needsCustomerPrompt(record)) {
      setCustomerPrompt({ record, action: "accept" });
      return;
    }
    await applyQuoteStatus(record, status, null);
  };

  const applyQuoteStatus = async (record: QuoteRecord, status: QuoteStatus, savedCustomer: string | null) => {
    const previous = record.status || "PENDING";
    if (previous === status) return;
    setRecords((prev) => prev.map((r) => (r.id === record.id ? { ...r, status } : r)));
    try {
      const res = await quoteApi.setStatus(record.id, status);
      if (status === "ACCEPTED" && res.job?.status === "AWAITING") {
        setResultAlert({
          visible: true, type: "success", title: t("qot.jobCreatedTitle"),
          message: t("qot.jobCreatedMessage") + (savedCustomer ? "\n\n" + t("qot.customerSavedNote", { name: savedCustomer }) : ""),
        });
      } else if (res.jobWarning === "scheduled") {
        setResultAlert({ visible: true, type: "warning", title: t("qot.warning"), message: t("qot.jobScheduledWarning") });
      } else if (res.jobWarning === "done") {
        setResultAlert({ visible: true, type: "warning", title: t("qot.warning"), message: t("qot.jobDoneWarning") });
      }
    } catch {
      setRecords((prev) => prev.map((r) => (r.id === record.id ? { ...r, status: previous } : r)));
      setResultAlert({ visible: true, type: "error", title: t("qot.error"), message: t("qot.errorStatus") });
    }
  };

  const router = useRouter();
  const createServiceFromQuote = async (record: QuoteRecord) => {
    // Servisi tamamlanmis teklif: ikinci servis formu acilmaz
    if (record.job?.status === "DONE") {
      setResultAlert({ visible: true, type: "warning", title: t("qot.warning"), message: t("qot.jobDoneNoService") });
      return;
    }
    if (needsCustomerPrompt(record)) {
      setCustomerPrompt({ record, action: "service" });
      return;
    }
    await openServiceFromQuote(record);
  };

  const openServiceFromQuote = async (record: QuoteRecord) => {
    // Servis formu olusturmak = musteri teklifi kabul etti. Teklif hemen kabul edilir;
    // atama bekleyen is olusur ve form o ise bagli acilir. Form kaydedilmezse is
    // bekleyenlerde kalir, kaydedilirse tamamlanir.
    if ((record.status || "PENDING") !== "ACCEPTED") {
      const previous = record.status || "PENDING";
      setRecords((prev) => prev.map((r) => (r.id === record.id ? { ...r, status: "ACCEPTED" } : r)));
      try {
        await quoteApi.setStatus(record.id, "ACCEPTED");
      } catch {
        setRecords((prev) => prev.map((r) => (r.id === record.id ? { ...r, status: previous } : r)));
        setResultAlert({ visible: true, type: "error", title: t("qot.error"), message: t("qot.errorStatus") });
        return;
      }
    }
    router.push({ pathname: "/services", params: { fromQuote: String(record.id) } });
  };

  const filteredRecords = records.filter((k) => {
    if (statusFilter !== "all" && (k.status || "PENDING") !== statusFilter) return false;
    if (filterDate && k.tarih !== filterDate) return false;
    if (filterCustomer && !k.customer.toLowerCase().includes(filterCustomer.toLowerCase()) && !(k.title || "").toLowerCase().includes(filterCustomer.toLowerCase()) && !(k.docNo != null && matchesDocNo(filterCustomer, k.docNo, t("doc.quotePrefix")))) return false;
    if (filter !== "all") {
      const [g, a, y] = k.tarih.split("/").map(Number);
      const bugun = new Date();
      if (filter === "gun" && (g !== bugun.getDate() || a !== bugun.getMonth() + 1 || y !== bugun.getFullYear())) return false;
      if (filter === "ay" && (a !== bugun.getMonth() + 1 || y !== bugun.getFullYear())) return false;
      if (filter === "yil" && y !== bugun.getFullYear()) return false;
    }
    return true;
  });

  // Belge verisi ortak fonksiyonlarla uretilir (finans onizlemesi de ayni belgeyi kullanir)
  const pdfCompany = () => ({ info: companyInfoRef.current, logo: companyLogoRef.current, stamp: companyStampRef.current, technicianSignature: null });
  const buildPdfData = (record: QuoteRecord): QuotePdfData => quotePdfData(record, pdfCompany(), rates);
  const resolvePdfData = (record: QuoteRecord): Promise<QuotePdfData> => resolveQuotePdfData(record, pdfCompany(), rates);

  const generateHtml = (data: QuotePdfData) =>
    generateQuotePDFHtml(data, t, locale.startsWith("tr") ? "tr" : "en");

  const performDownloadPDF = async (data: QuotePdfData) => {
    try {
      const html = generateHtml(data);
      if (Platform.OS === "web") {
        const fileName = [t(data.kind === "proforma" ? "qot.proformaFileName" : "qot.pdfFileName"), data.customerName, data.documentDate].filter(Boolean).join(" - ").replace(/[\\/:*?"<>|]+/g, "-").trim();
        await downloadWebPdf(html, fileName);
      } else {
        const fileName = [t(data.kind === "proforma" ? "qot.proformaFileName" : "qot.pdfFileName"), data.customerName, data.documentDate].filter(Boolean).join(" - ").replace(/[\\/:*?"<>|]+/g, "-").trim();
        const { uri } = await Print.printToFileAsync({
          html,
          base64: false,
          margins: { top: 24, bottom: 24, left: 24, right: 24 },
        });
        await sharePdfFile(uri, fileName, {
          mimeType: "application/pdf",
          dialogTitle: t("qot.pdfDialogTitle"),
          UTI: "com.adobe.pdf",
        });
      }
    } catch (error) {
      setResultAlert({ visible: true, type: "error", title: t("qot.error"), message: t("qot.errorPdfCreate") + (error as any).message });
    }
  };

  const openQuotePDF = async (record: QuoteRecord) => {
    const pdfData = await resolvePdfData(record);
    setPdfPreviewData(pdfData);
    await performDownloadPDF(pdfData);
  };

  // Web'de on izleme A4 sayfayi (794px) pencere genisligine sigdirarak acar (en fazla %100);
  // eskiden sabit %50 idi ve masaustunde yazi okunmuyordu. Native WebView davranisi ayni.
  const initialPreviewZoom = () => {
    if (Platform.OS !== "web") return 50;
    const available = Dimensions.get("window").width - 48;
    return Math.max(30, Math.min(100, Math.floor((available / 794) * 100 / 5) * 5));
  };

  const handleView = async (record: QuoteRecord) => {
    const pdfData = await resolvePdfData(record);
    setPdfPreviewHtml(generateHtml(pdfData));
    setPdfPreviewData(pdfData);
    setPdfZoom(initialPreviewZoom());
    setPdfPreviewVisible(true);
  };

  /**
   * Proforma icin teklif kaydi: vergi no teklifte yoksa bagli musteri kaydindan tamamlanir
   * (vergi no sonradan musteriye girilmis olabilir). Hala yoksa null.
   */
  const withTaxInfo = async (record: QuoteRecord): Promise<QuoteRecord | null> => {
    if ((record.taxNo || "").trim()) return record;
    if (!record.customerId) return null;
    let c: Customer | undefined = customerList.find((x) => x.id === record.customerId);
    if (!c?.taxNo) {
      try { c = (await customerApi.getById(record.customerId)).data as Customer; } catch { c = undefined; }
    }
    if (!c?.taxNo?.trim()) return null;
    return { ...record, taxNo: c.taxNo.trim(), taxOffice: (record.taxOffice || "").trim() || c.taxOffice || "" };
  };

  const openProforma = async (record: QuoteRecord) => {
    const rec = await withTaxInfo(record);
    if (!rec) {
      setProformaMissingTax(record);
      return;
    }
    // Proforma bugunun tarihiyle duzenlenir; teklifin gecerlilik tarihi proformaya tasinmaz.
    const pdfData: QuotePdfData = { ...(await resolvePdfData(rec)), kind: "proforma", documentDate: todayDateInput(), validUntil: "" };
    setPdfPreviewHtml(generateHtml(pdfData));
    setPdfPreviewData(pdfData);
    setPdfZoom(initialPreviewZoom());
    setPdfPreviewVisible(true);
  };

  const handleDownloadPDF = async () => {
    if (!pdfPreviewData) {
      setResultAlert({ visible: true, type: "error", title: t("qot.error"), message: t("qot.errorPdfData") });
      return;
    }
    await performDownloadPDF(pdfPreviewData);
  };

  const handleDelete = async (record: QuoteRecord) => {
    try {
      await quoteApi.delete(record.id);
      setRecords((prev) => prev.filter((r) => r.id !== record.id));
    } catch {
      setResultAlert({ visible: true, type: "error", title: t("qot.error"), message: t("qot.errorDelete") });
    }
  };

  /** PDF'i sistem paylasim menusuyle gonderir (telefonda WhatsApp/e-posta; webde destekleyen tarayicida paylasim, yoksa indirme). */
  const performSharePDF = async (data: QuotePdfData) => {
    try {
      const html = generateHtml(data);
      const fileName = [t(data.kind === "proforma" ? "qot.proformaFileName" : "qot.pdfFileName"), data.customerName, data.documentDate]
        .filter(Boolean).join(" - ").replace(/[\\/:*?"<>|]+/g, "-").trim();
      if (Platform.OS === "web") {
        await shareWebPdf(html, fileName);
      } else {
        const { uri } = await Print.printToFileAsync({
          html,
          base64: false,
          margins: { top: 24, bottom: 24, left: 24, right: 24 },
        });
        await sharePdfFile(uri, fileName, {
          mimeType: "application/pdf",
          dialogTitle: t("qot.pdfDialogTitle"),
          UTI: "com.adobe.pdf",
        });
      }
    } catch (error) {
      // Kullanici paylasim menusunu kapatti: hata degil
      if ((error as any)?.name === "AbortError") return;
      setResultAlert({ visible: true, type: "error", title: t("qot.error"), message: t("qot.errorPdfCreate") + (error as any).message });
    }
  };

  const handleShare = async (record: QuoteRecord) => {
    await performSharePDF(await resolvePdfData(record));
  };

  const handleSharePreview = async () => {
    if (!pdfPreviewData) {
      setResultAlert({ visible: true, type: "error", title: t("qot.error"), message: t("qot.errorPdfData") });
      return;
    }
    await performSharePDF(pdfPreviewData);
  };

  const clearCustomerSelection = () => {
    setSelectedCustomerId(null);
    setForm((prev) => ({
      ...prev,
      customerName: "",
      contactPerson: "",
      address: "",
      phone: "",
      email: "",
      fax: "",
      website: "",
      subscriberNo: "",
      taxNo: "",
      taxOffice: "",
    }));
  };

  const selectCustomer = (c: Customer) => {
    setSelectedCustomerId(c.id);
    setCustomerSelectModal(false);
    setForm((prev) => ({
      ...prev,
      customerName: c.companyName || "",
      contactPerson: c.contactPerson || "",
      address: c.address || "",
      phone: c.phone || "",
      email: c.email || "",
      fax: c.fax || "",
      website: c.website || "",
      subscriberNo: c.subscriberNo || "",
      taxNo: c.taxNo || "",
      taxOffice: c.taxOffice || "",
    }));
  };

  const updateNewCustomerForm = (key: keyof NewCustomerFormData, value: string) =>
    setNewCustomerForm((prev) => ({ ...prev, [key]: value }));

  const resetNewCustomerForm = () => setNewCustomerForm({ ...initialNewCustomerForm });

  const createNewCustomer = () => {
    if (!newCustomerForm.companyName.trim()) {
      setResultAlert({ visible: true, type: "warning", title: t("qot.warning"), message: t("qot.errorCompanyRequired") });
      return;
    }
    setLoading(true);
    customerApi
      .create(newCustomerForm)
      .then((res) => {
        const yeni = res.data;
        setCustomerList((prev) => [...prev, yeni]);
        selectCustomer(yeni);
        resetNewCustomerForm();
        setNewCustomerModal(false);
      })
      .catch(() => {
        setResultAlert({ visible: true, type: "error", title: t("qot.error"), message: t("qot.errorCustomerAdd") });
      })
      .finally(() => setLoading(false));
  };

  const resetFilters = () => {
    setFilterDate("");
    setFilterCustomer("");
    setFilter("all");
    setStatusFilter("all");
  };

  const value: QuoteContextValue = {
    loading,
    refreshRecords: fetchRecords,
    form,
    updateForm,
    updateLine,
    addLine,
    removeLine,
    requiredErrors,
    scrollRef,
    isEditing,
    handleCancelEditing,
    handleClear,
    handleSave,
    showForm,
    setShowForm,
    openNewQuote,
    closeFormScreen,
    isFormDirty,
    errorScrollNonce,
    customerList,
    selectedCustomerId,
    clearCustomerSelection,
    selectCustomer,
    customerSelectModal,
    setCustomerSelectModal,
    customerSearch,
    setCustomerSearch,
    newCustomerModal,
    setNewCustomerModal,
    newCustomerForm,
    updateNewCustomerForm,
    resetNewCustomerForm,
    createNewCustomer,
    filteredRecords,
    statusFilter,
    setStatusFilter,
    statusCounts,
    setQuoteStatus,
    createServiceFromQuote,
    customerPrompt,
    customerPromptSaving,
    resolveCustomerPrompt,
    filter,
    setFilter,
    filterDate,
    setFilterDate,
    filterCustomer,
    setFilterCustomer,
    resetFilters,
    handleView,
    openQuotePDF,
    handleShare,
    openProforma,
    proformaMissingTax,
    setProformaMissingTax,
    pdfPreviewKind: pdfPreviewData?.kind || "quote",
    handleEdit,
    editForProforma,
    handleDuplicate,
    deleteAlert,
    setDeleteAlert,
    handleDelete,
    resultAlert,
    setResultAlert,
    pdfPreviewVisible,
    setPdfPreviewVisible,
    pdfPreviewHtml,
    pdfZoom,
    setPdfZoom,
    handleDownloadPDF,
    handleSharePreview,
  };

  return <QuoteContext.Provider value={value}>{children}</QuoteContext.Provider>;
}
