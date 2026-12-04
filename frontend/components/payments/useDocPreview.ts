import { useRef, useState } from "react";
import { Dimensions } from "react-native";
import { serviceApi } from "../../apiclient/services";
import { quoteApi } from "../../apiclient/quotes";
import { useLanguage } from "../../contexts/LanguageContext";
import { generateServicePDFHtml } from "../ServicePDF";
import { generateQuotePDFHtml } from "../QuotePDF";
import { getTryRates } from "../../utils/currencyRates";
import { loadPdfCompany, resolveServicePdfData, resolveQuotePdfData, initialPdfZoom, savePdf, type PdfCompany } from "../../utils/documentPdf";

interface PreviewState {
  visible: boolean;
  loading: boolean;
  title: string;
  html: string;
  fileName: string;
  downloadLabel: string;
  dialogTitle: string;
  error: string;
}

const closed: PreviewState = { visible: false, loading: false, title: "", html: "", fileName: "", downloadLabel: "", dialogTitle: "", error: "" };

/**
 * Odeme listesinden servis formu / teklif onizlemesi: servis veya teklif ekranina gitmeden,
 * finans sayfasinin ustunde acilir. Belge, o ekranlardaki ile ayni fonksiyonlarla uretilir.
 */
export function useDocPreview() {
  const { t, locale } = useLanguage();
  const lang = locale.startsWith("tr") ? "tr" : "en";
  const [state, setState] = useState<PreviewState>(closed);
  const [zoom, setZoom] = useState(50);
  const companyRef = useRef<PdfCompany | null>(null);
  // Ayni anda iki belge acilirsa (hizli tiklama) gec gelen eskisini ezmesin
  const reqRef = useRef(0);

  const company = async () => {
    if (!companyRef.current) companyRef.current = await loadPdfCompany();
    return companyRef.current;
  };

  const start = (title: string, downloadLabel: string, dialogTitle: string) => {
    setZoom(initialPdfZoom(Dimensions.get("window").width));
    setState({ ...closed, visible: true, loading: true, title, downloadLabel, dialogTitle });
    return ++reqRef.current;
  };

  const openService = async (id: number) => {
    const req = start(t("svc.serviceForm"), t("svc.downloadPdf"), t("svc.pdfDialogTitle"));
    try {
      const [{ data: record }, c] = await Promise.all([serviceApi.getById(id), company()]);
      const data = await resolveServicePdfData(record, c);
      if (req !== reqRef.current) return;
      setState((s) => ({
        ...s,
        loading: false,
        html: generateServicePDFHtml(data, t, lang),
        fileName: [t("svc.pdfFileName"), data.customerName, data.documentDate].filter(Boolean).join(" - "),
      }));
    } catch {
      if (req === reqRef.current) setState((s) => ({ ...s, loading: false, error: t("svc.errorLoadOne") }));
    }
  };

  const openQuote = async (id: number) => {
    const req = start(t("qot.pdfTitle"), t("qot.downloadPdf"), t("qot.pdfDialogTitle"));
    try {
      const [{ data: record }, c, rates] = await Promise.all([quoteApi.getById(id), company(), getTryRates(false)]);
      const data = await resolveQuotePdfData(record, c, rates.data);
      if (req !== reqRef.current) return;
      setState((s) => ({
        ...s,
        loading: false,
        html: generateQuotePDFHtml(data, t, lang),
        fileName: [t("qot.pdfFileName"), data.customerName, data.documentDate].filter(Boolean).join(" - "),
      }));
    } catch {
      if (req === reqRef.current) setState((s) => ({ ...s, loading: false, error: t("qot.errorLoadOne") }));
    }
  };

  const close = () => {
    reqRef.current++;
    setState(closed);
  };

  const download = async () => {
    if (!state.html) return;
    try {
      await savePdf(state.html, state.fileName, state.dialogTitle);
    } catch {
      setState((s) => ({ ...s, error: t("pay.errorPdf") }));
    }
  };

  return { preview: state, zoom, setZoom, openService, openQuote, close, download };
}
