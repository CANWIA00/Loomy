import { useLanguage } from "../../../contexts/LanguageContext";
import { useQuotes } from "../QuoteContext";
import PdfPreviewDialog from "../../PdfPreviewDialog";

export default function QuotePdfPreviewModal() {
  const { t } = useLanguage();
  const { pdfPreviewVisible, setPdfPreviewVisible, pdfPreviewHtml, pdfZoom, setPdfZoom, handleDownloadPDF, pdfPreviewKind } = useQuotes();
  return (
    <PdfPreviewDialog
      visible={pdfPreviewVisible}
      title={t(pdfPreviewKind === "proforma" ? "qot.proformaPreviewTitle" : "qot.pdfTitle")}
      html={pdfPreviewHtml}
      zoom={pdfZoom}
      onZoomChange={setPdfZoom}
      onClose={() => setPdfPreviewVisible(false)}
      onDownload={handleDownloadPDF}
      downloadLabel={t("qot.downloadPdf")}
    />
  );
}
