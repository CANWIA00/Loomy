import { useLanguage } from "../../../contexts/LanguageContext";
import { useServices } from "../ServicesContext";
import PdfPreviewDialog from "../../PdfPreviewDialog";

export default function PdfPreviewModal() {
  const { t } = useLanguage();
  const { pdfPreviewVisible, setPdfPreviewVisible, pdfPreviewHtml, pdfZoom, setPdfZoom, handleDownloadPDF } = useServices();
  return (
    <PdfPreviewDialog
      visible={pdfPreviewVisible}
      title={t("svc.serviceForm")}
      html={pdfPreviewHtml}
      zoom={pdfZoom}
      onZoomChange={setPdfZoom}
      onClose={() => setPdfPreviewVisible(false)}
      onDownload={handleDownloadPDF}
      downloadLabel={t("svc.downloadPdf")}
    />
  );
}
