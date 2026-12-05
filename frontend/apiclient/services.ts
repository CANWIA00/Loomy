import apiClient from "./client";

export interface UsedProductItem {
  name: string;
  quantity: string | number;
  unit?: string;
  unitPrice?: string | number | null;
  currency?: string;
  stockItemId?: number | null;
  inStock?: boolean;
  deducted?: boolean;
  transactionId?: number | null;
}

export interface ServiceRecord {
  id: number;
  /** Firma ici belge numarasi (S-12 / T-12) */
  docNo?: number | null;
  tarih: string;
  customer: string;
  customerId?: string;
  service: string;
  adres: string;
  baslangic: string;
  bitis: string;
  telefon: string;
  dahiliIp: string;
  hariciIp: string;
  detaylar: string;
  ucret: string;
  ucretCurrency?: string;
  labor: string;
  laborCurrency?: string;
  kdvRate?: string;
  teknisyen: string;
  teknisyenTelefon?: string;
  hizmetler: string[];
  teknik: string[];
  customChips?: Record<string, string[]>;
  customValues?: Record<string, string>;
  usedProducts?: UsedProductItem[];
  imzali?: boolean;
  odendi?: boolean;
  productsMode?: boolean;
  deductStock?: boolean;
  signature?: string[];
  technicianSignature?: any;
  templateName?: string;
  templateConfig?: any;
  /** Formda gosterilen toplam icin kullanilan anlik kur; backend ayni tutari yazsin diye gonderilir. */
  tryRates?: { rates: Record<string, number>; source: string; rateDate: string; fetchedAt: number } | undefined;
}

interface ServiceRecordBackend {
  id: number;
  docNo?: number;
  documentDate: string;
  customerName: string;
  customerId?: string;
  serviceType: string;
  address?: string;
  startTime?: string;
  endTime?: string;
  phone?: string;
  internalIp?: string;
  externalIp?: string;
  details?: string;
  fee: string;
  feeCurrency?: string;
  labor: string;
  laborCurrency?: string;
  kdvRate?: string;
  technician?: string;
  technicianPhone?: string;
  services: string;
  technical: string;
  customChips?: string;
  customValues?: string;
  signed: boolean;
  paid: boolean;
  signature?: string;
  technicianSignature?: string;
  usedProducts: string;
  productsMode?: boolean;
  templateName?: string;
  templateConfig?: string;
}

function toFrontend(b: ServiceRecordBackend): ServiceRecord {
  let hizmetler: string[] = [];
  let teknik: string[] = [];
  try { hizmetler = JSON.parse(b.services); } catch {}
  try { teknik = JSON.parse(b.technical); } catch {}
  let signatureParsed: string[] | undefined;
  if (b.signature) {
    try {
      const p = JSON.parse(b.signature);
      signatureParsed = Array.isArray(p) ? p : undefined;
    } catch {}
  }
  let techSigParsed: any = undefined;
  if (b.technicianSignature) {
    try { techSigParsed = JSON.parse(b.technicianSignature); } catch { techSigParsed = b.technicianSignature; }
  }
  let customChipsParsed: Record<string, string[]> | undefined = undefined;
  if (b.customChips) {
    try { customChipsParsed = JSON.parse(b.customChips); } catch {}
  }
  let customValuesParsed: Record<string, string> | undefined = undefined;
  if (b.customValues) {
    try { customValuesParsed = JSON.parse(b.customValues); } catch {}
  }
  let templateConfigParsed: any = undefined;
  if (b.templateConfig) {
    try { templateConfigParsed = JSON.parse(b.templateConfig); } catch {}
  }
  let usedProductsParsed: UsedProductItem[] | undefined = undefined;
  if (b.usedProducts) {
    try {
      const p = JSON.parse(b.usedProducts);
      usedProductsParsed = Array.isArray(p) ? p : [];
    } catch {}
  }
  return {
    id: b.id,
    docNo: b.docNo ?? null,
    tarih: b.documentDate,
    customer: b.customerName,
    customerId: b.customerId || undefined,
    service: b.serviceType,
    adres: b.address || "",
    baslangic: b.startTime || "",
    bitis: b.endTime || "",
    telefon: b.phone || "",
    dahiliIp: b.internalIp || "",
    hariciIp: b.externalIp || "",
    detaylar: b.details || "",
    ucret: b.fee,
    ucretCurrency: b.feeCurrency || "TRY",
    labor: b.labor,
    laborCurrency: b.laborCurrency || "TRY",
    kdvRate: b.kdvRate || "20",
    teknisyen: b.technician || "",
    teknisyenTelefon: b.technicianPhone || "",
    hizmetler,
    teknik,
    customChips: customChipsParsed,
    customValues: customValuesParsed,
    imzali: b.signed,
    odendi: b.paid,
    signature: signatureParsed,
    technicianSignature: techSigParsed,
    templateName: b.templateName || undefined,
    templateConfig: templateConfigParsed,
    usedProducts: usedProductsParsed,
    productsMode: b.productsMode ?? ((usedProductsParsed && usedProductsParsed.length > 0) || false),
  };
}

function toBackend(f: Partial<ServiceRecord>): Record<string, any> {
  const data: Record<string, any> = {};
  if (f.tarih !== undefined) data.documentDate = f.tarih;
  if (f.customer !== undefined) data.customerName = f.customer;
  if (f.customerId !== undefined) data.customerId = f.customerId;
  if (f.service !== undefined) data.serviceType = f.service;
  if (f.adres !== undefined) data.address = f.adres;
  if (f.baslangic !== undefined) data.startTime = f.baslangic;
  if (f.bitis !== undefined) data.endTime = f.bitis;
  if (f.telefon !== undefined) data.phone = f.telefon;
  if (f.dahiliIp !== undefined) data.internalIp = f.dahiliIp;
  if (f.hariciIp !== undefined) data.externalIp = f.hariciIp;
  if (f.detaylar !== undefined) data.details = f.detaylar;
  if (f.ucret !== undefined) data.fee = f.ucret;
  if (f.ucretCurrency !== undefined) data.feeCurrency = f.ucretCurrency;
  if (f.labor !== undefined) data.labor = f.labor;
  if (f.laborCurrency !== undefined) data.laborCurrency = f.laborCurrency;
  if (f.kdvRate !== undefined) data.kdvRate = f.kdvRate;
  if (f.teknisyen !== undefined) data.technician = f.teknisyen;
  if (f.teknisyenTelefon !== undefined) data.technicianPhone = f.teknisyenTelefon;
  if (f.hizmetler !== undefined) data.services = f.hizmetler;
  if (f.teknik !== undefined) data.technical = f.teknik;
  if (f.customChips !== undefined) data.customChips = f.customChips;
  if (f.customValues !== undefined) data.customValues = f.customValues;
  if (f.imzali !== undefined) data.signed = f.imzali;
  if (f.odendi !== undefined) data.paid = f.odendi;
  if (f.signature !== undefined) data.signature = JSON.stringify(f.signature);
  if (f.technicianSignature !== undefined) data.technicianSignature = JSON.stringify(f.technicianSignature);
  if (f.templateName !== undefined) data.templateName = f.templateName;
  if (f.templateConfig !== undefined) data.templateConfig = f.templateConfig;
  if (f.productsMode !== undefined) data.productsMode = f.productsMode;
  if (f.deductStock !== undefined) data.deductStock = f.deductStock;
  if (f.tryRates) data.tryRates = f.tryRates;
  if (f.usedProducts !== undefined) {
    data.usedProducts = f.usedProducts.map((p) => ({
      name: p.name,
      quantity: Number(p.quantity) || 0,
      unit: p.unit || undefined,
      unitPrice: p.unitPrice != null && p.unitPrice !== "" ? Number(p.unitPrice) : null,
      currency: p.currency || undefined,
    }));
  }
  return data;
}

export interface CustomerListFilter {
  customerId?: string;
  customerName?: string;
}

export const serviceApi = {
  getAll: async (page: number = 0, size: number = 50, filter?: CustomerListFilter) => {
    const res = await apiClient.get<{ content: ServiceRecordBackend[]; totalElements: number; totalPages: number; number: number; size: number }>("/services", { params: { page, size, ...filter } });
    return {
      ...res,
      data: {
        ...res.data,
        content: res.data.content.map(toFrontend),
      },
    };
  },

  /** Tek kayit (liste sayfali; odemeden eski bir servise gidilirken listede olmayabilir) */
  getById: async (id: number) => {
    const res = await apiClient.get<ServiceRecordBackend>(`/services/${id}`);
    return { ...res, data: toFrontend(res.data) };
  },

  /** appointmentId: planlama isinden olusturulduysa; is "tamamlandi" olarak isaretlenir. */
  create: async (data: Omit<ServiceRecord, "id">, opts?: { appointmentId?: number | null; quoteId?: number | null }) => {
    const body = {
      ...toBackend(data),
      ...(opts?.appointmentId ? { appointmentId: opts.appointmentId } : {}),
      ...(opts?.quoteId ? { quoteId: opts.quoteId } : {}),
    };
    const res = await apiClient.post<ServiceRecordBackend>("/services", body);
    return { ...res, data: toFrontend(res.data) };
  },

  update: async (id: number, data: Partial<ServiceRecord>) => {
    const res = await apiClient.put<ServiceRecordBackend>(`/services/${id}`, toBackend(data));
    return { ...res, data: toFrontend(res.data) };
  },

  delete: (id: number) =>
    apiClient.delete(`/services/${id}`),

  countByTemplate: (name: string) =>
    apiClient.post<{ count: number }>("/services/count-by-template", { name }),

  applyTemplateConfig: (oldName: string, newName: string, templateConfig: any) =>
    apiClient.put<{ updated: number }>("/services/apply-template-config", { oldName, newName, templateConfig }),
};
