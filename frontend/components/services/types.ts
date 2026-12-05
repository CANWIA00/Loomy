import type { TryRatesData } from "../../utils/currencyRates";

export interface UsedProductFormItem {
  name: string;
  quantity: string;
  unit?: string;
  unitPrice?: string;
  currency?: string;
  stockItemId?: number | null;
  inStock?: boolean;
  deducted?: boolean;
  transactionId?: number | null;
}

export interface ServiceFormData {
  customerName: string;
  serviceAddress: string;
  startTime: string;
  endTime: string;
  phone: string;
  internalIp: string;
  externalIp: string;
  details: string;
  fee: string;
  feeCurrency: string;
  labor: string;
  laborCurrency: string;
  kdvRate: string;
  technician: string;
  technicianPhone: string;
  documentDate: string;
  services: string[];
  technical: string[];
  customChips: Record<string, string[]>;
  customValues: Record<string, string>;
  usedProducts: UsedProductFormItem[];
  productsMode: boolean;
}

export const initialForm: ServiceFormData = {
  customerName: "",
  serviceAddress: "",
  startTime: "",
  endTime: "",
  phone: "",
  internalIp: "",
  externalIp: "",
  details: "",
  fee: "",
  feeCurrency: "TRY",
  labor: "",
  laborCurrency: "TRY",
  kdvRate: "20",
  technician: "",
  technicianPhone: "",
  documentDate: "",
  services: [],
  technical: [],
  customChips: {},
  customValues: {},
  usedProducts: [],
  productsMode: false,
};

export interface NewCustomerFormData {
  companyName: string;
  subscriberNo: string;
  address: string;
  email: string;
  phone: string;
  contactPerson: string;
  contactPhone: string;
}

export const initialNewCustomerForm: NewCustomerFormData = {
  companyName: "",
  subscriberNo: "",
  address: "",
  email: "",
  phone: "",
  contactPerson: "",
  contactPhone: "",
};

export interface PdfData {
  /** Firma ici servis numarasi; PDF'te "No: S-12" */
  docNo?: number | null;
  customerName: string;
  documentDate: string;
  serviceAddress: string;
  phone: string;
  services: string[];
  technical: string[];
  fee: string;
  technician: string;
  technicianPhone?: string;
  startTime: string;
  endTime: string;
  details: string;
  internalIp?: string;
  externalIp?: string;
  customChips?: Record<string, string[]>;
  customValues?: Record<string, string>;
  usedProducts?: UsedProductFormItem[];
  feeCurrency?: string;
  labor?: string;
  laborCurrency?: string;
  kdvRate?: string;
  productsMode?: boolean;
  signature: any;
  technicianSignature: any;
  companyLogo: string | null;
  companyStamp: string | null;
  companyName?: string;
  companyAddress?: string;
  companyPhone?: string;
  companyGsm?: string;
  companyEmail?: string;
  companyFax?: string;
  companyWebsite?: string;
  companyTaxNumber?: string;
  templateName?: string | null;
  templateConfig?: any;
  tryRates?: TryRatesData | null;
}

export type RecordFilter = "all" | "gun" | "ay" | "yil";

export type TemplateFieldInputType = "text" | "number" | "textarea" | "select" | "radio" | "multi";

export interface TemplateField {
  key: string;
  labelTr: string;
  labelEn: string;
  enabled: boolean;
  order: number;
  required?: boolean;
  inputType?: TemplateFieldInputType;
  options?: TemplateChipOption[];
}

export interface TemplateChipOption {
  key: string;
  labelTr: string;
  labelEn: string;
}

export interface TemplateChipGroup {
  key: string;
  labelTr: string;
  labelEn: string;
  enabled: boolean;
  order: number;
  inputType?: "radio" | "select" | "multi" | "text";
  options: TemplateChipOption[];
}

export interface ServiceTemplateConfig {
  fields: TemplateField[];
  chipGroups: TemplateChipGroup[];
  useProducts: boolean;
  deductStock: boolean;
}

export const GENERAL_FIELD_KEYS = ["technician", "documentDate", "details", "fee", "labor", "kdv"] as const;
export const isGeneralField = (key: string) => (GENERAL_FIELD_KEYS as readonly string[]).includes(key);

export const isCustomField = (key: string) => key.startsWith("custom_");

export function effectiveFields(cfg?: ServiceTemplateConfig | null): TemplateField[] {
  const defaults = defaultTemplateConfig().fields;
  const configFields: TemplateField[] = (cfg && Array.isArray(cfg.fields) && cfg.fields.length) ? cfg.fields : defaults;
  const byKey = new Map<string, TemplateField>();
  configFields.forEach((f) => byKey.set(f.key, f));
  defaults.forEach((d) => { if (!byKey.has(d.key)) byKey.set(d.key, d); });
  return [...byKey.values()]
    .filter((f) => f.required === true || f.enabled !== false)
    .sort((a, b) => a.order - b.order);
}

export const FIELD_INPUT_TYPES: TemplateFieldInputType[] = ["text", "number", "textarea", "select", "radio", "multi"];

export const fieldNeedsOptions = (type?: TemplateFieldInputType) =>
  type === "select" || type === "radio" || type === "multi";

export const BASE_FIELD_KEYS = ["customerName", "serviceAddress", "startTime", "endTime", "phone", "technician", "documentDate"] as const;

export function defaultTemplateConfig(): ServiceTemplateConfig {
  return {
    fields: [
      { key: "customerName", labelTr: "Müşteri Adı", labelEn: "Customer Name", enabled: true, order: 10, required: true },
      { key: "serviceAddress", labelTr: "Servis Adresi", labelEn: "Service Address", enabled: true, order: 20, required: true },
      { key: "startTime", labelTr: "Başlangıç Saati", labelEn: "Start Time", enabled: true, order: 30, required: true },
      { key: "endTime", labelTr: "Bitiş Saati", labelEn: "End Time", enabled: true, order: 40, required: true },
      { key: "phone", labelTr: "Müşteri Telefonu", labelEn: "Customer Phone", enabled: true, order: 50, required: true },
      { key: "technician", labelTr: "Teknisyen", labelEn: "Technician", enabled: true, order: 60, required: true },
      { key: "documentDate", labelTr: "Belge Tarihi", labelEn: "Document Date", enabled: true, order: 70, required: true },
      { key: "details", labelTr: "Detaylar", labelEn: "Details", enabled: true, order: 80, required: false },
      { key: "fee", labelTr: "Servis Ücreti", labelEn: "Service Fee", enabled: true, order: 90, required: false },
      { key: "labor", labelTr: "İşçilik", labelEn: "Labor", enabled: true, order: 95, required: false },
      { key: "kdv", labelTr: "KDV (%)", labelEn: "VAT (%)", enabled: true, order: 96, required: false },
      { key: "custom_internalIp", labelTr: "Dahili IP", labelEn: "Internal IP", enabled: true, order: 100, required: false },
      { key: "custom_externalIp", labelTr: "Harici IP", labelEn: "External IP", enabled: true, order: 110, required: false },
    ],
    chipGroups: [
      {
        key: "services",
        labelTr: "Servis Hizmetleri",
        labelEn: "Service Types",
        enabled: true,
        order: 70,
        options: [
          { key: "alarm", labelTr: "Alarm", labelEn: "Alarm" },
          { key: "fire", labelTr: "Yangın", labelEn: "Fire" },
          { key: "cctv", labelTr: "CCTV", labelEn: "CCTV" },
          { key: "ahm", labelTr: "AHM Bağlantısı", labelEn: "AHM Connection" },
          { key: "wiring", labelTr: "Kablolama", labelEn: "Wiring" },
          { key: "assembly", labelTr: "Montaj", labelEn: "Assembly" },
          { key: "commissioning", labelTr: "Devreye Alma Eğitimi", labelEn: "Commissioning Training" },
          { key: "docCheck", labelTr: "Belge Kontrolü", labelEn: "Document Check" },
          { key: "testing", labelTr: "Test Sinyal Programlama", labelEn: "Test Signal Programming" },
          { key: "maintenance", labelTr: "Bakım", labelEn: "Maintenance" },
          { key: "repair", labelTr: "Arıza", labelEn: "Repair" },
          { key: "training", labelTr: "Devreye Alma", labelEn: "Commissioning" },
        ],
      },
      {
        key: "technical",
        labelTr: "Teknik Hizmetler",
        labelEn: "Technical Services",
        enabled: true,
        order: 80,
        options: [
          { key: "ahmSignal", labelTr: "AHM Sinyal Kontrolü", labelEn: "AHM Signal Check" },
          { key: "drill", labelTr: "Eğitim ve Tatbikat", labelEn: "Training and Drill" },
          { key: "dovr", labelTr: "DOVR Kayıt Kontrol", labelEn: "DOVR Record Check" },
          { key: "remote", labelTr: "Uzak Erişim", labelEn: "Remote Access" },
          { key: "backup", labelTr: "Kayıt ve Yedekleme Eğitimi", labelEn: "Recording and Backup Training" },
          { key: "cameraClarity", labelTr: "Kameralara Netlik ve Yön Ayarı", labelEn: "Camera Clarity and Direction Adjustment" },
          { key: "signalTest", labelTr: "Test Sinyal Programlama", labelEn: "Test Signal Programming" },
          { key: "battery", labelTr: "Akü Ömrü Kontrolü", labelEn: "Battery Life Check" },
          { key: "wirelessPil", labelTr: "Kablosuz Dedektör Pil Kontrolü", labelEn: "Wireless Detector Battery Check" },
          { key: "gprs", labelTr: "GPRS Bağlantısı", labelEn: "GPRS Connection" },
        ],
      },
    ],
    useProducts: false,
    deductStock: true,
  };
}
