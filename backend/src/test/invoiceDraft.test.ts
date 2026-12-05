import { buildInvoiceDraft, taxIdKind, DraftServiceInput, DraftCustomerInput } from "../services/invoiceDraft";

const svc = (o: Partial<DraftServiceInput> = {}): DraftServiceInput => ({
  id: 1,
  docNo: 12,
  documentDate: "05/12/2026",
  customerName: "Karşıyaka Market",
  customerId: "c1",
  serviceType: "Kamera kurulumu",
  templateName: "Kamera Formu",
  address: "Servis adresi",
  phone: "5551112233",
  fee: "1200.00",
  feeCurrency: "TRY",
  labor: "0.00",
  laborCurrency: "TRY",
  kdvRate: "20",
  productsMode: false,
  usedProducts: "[]",
  services: "[]",
  ...o,
});

const customer: DraftCustomerInput = {
  id: "c1",
  companyName: "Karşıyaka Market Ltd.",
  taxNo: "1234567890",
  taxOffice: "Karşıyaka",
  address: "Cemal Gürsel Cd. No:1 İzmir",
  email: "muhasebe@ornek.com",
  phone: "2321112233",
};

describe("fatura taslagi (GIB portali icin)", () => {
  it("tutarli servis: KDV dahil tutardan KDV haric birim fiyat", () => {
    const d = buildInvoiceDraft([svc({ services: '["Kamera montajı","Kablolama"]' })], customer);
    expect(d.lines).toHaveLength(1);
    expect(d.lines[0]).toMatchObject({ quantity: 1, unitPrice: 1000, vatRate: 20, net: 1000, vat: 200, gross: 1200 });
    expect(d.lines[0].name).toBe("Kamera kurulumu - Kamera montajı, Kablolama");
    expect(d.totals).toEqual({ net: 1000, vat: 200, gross: 1200 });
    expect(d.buyer).toMatchObject({ name: "Karşıyaka Market Ltd.", taxNo: "1234567890", taxIdKind: "vkn", taxOffice: "Karşıyaka", address: "Cemal Gürsel Cd. No:1 İzmir" });
    expect(d.note).toBe("Servis: S-12 (05/12/2026)");
    expect(d.warnings).toEqual([]);
  });

  it("urunlu servis: urunler ve iscilik ayri kalem", () => {
    const products = [
      { name: "Kamera", quantity: 4, unit: "Adet", unitPrice: 250, currency: "TRY" },
      { name: "Kablo", quantity: 50, unit: "Metre", unitPrice: 10, currency: "TRY" },
    ];
    // (1000 + 500 + 500 iscilik) * 1.2 = 2400
    const d = buildInvoiceDraft([svc({ productsMode: true, usedProducts: JSON.stringify(products), labor: "500", fee: "2400.00" })], customer);
    expect(d.lines.map((l) => [l.name, l.quantity, l.unit, l.unitPrice])).toEqual([
      ["Kamera", 4, "Adet", 250],
      ["Kablo", 50, "Metre", 10],
      ["İşçilik", 1, "Adet", 500],
    ]);
    expect(d.totals).toEqual({ net: 2000, vat: 400, gross: 2400 });
  });

  it("dovizli urun: kayittaki kur toplamdan geri bulunur", () => {
    // 100 USD x 40 = 4000 TL + 1000 TL iscilik = 5000; KDV dahil 6000
    const products = [{ name: "NVR", quantity: 1, unitPrice: 100, currency: "USD" }];
    const d = buildInvoiceDraft([svc({ productsMode: true, usedProducts: JSON.stringify(products), labor: "1000", fee: "6000.00" })], customer);
    expect(d.lines[0]).toMatchObject({ name: "NVR", unitPrice: 4000 });
    expect(d.totals.gross).toBe(6000);
    expect(d.currency).toBe("TRY");
  });

  it("birden cok doviz: tek ozet satir ve uyari", () => {
    const products = [
      { name: "A", quantity: 1, unitPrice: 10, currency: "USD" },
      { name: "B", quantity: 1, unitPrice: 10, currency: "EUR" },
    ];
    const d = buildInvoiceDraft([svc({ productsMode: true, usedProducts: JSON.stringify(products), fee: "1200.00" })], customer);
    expect(d.lines).toHaveLength(1);
    expect(d.lines[0].gross).toBe(1200);
    expect(d.warnings).toContain("summaryLine");
  });

  it("toplu: ayni faturada birden cok servis, satirda servis no", () => {
    const d = buildInvoiceDraft([svc(), svc({ id: 2, docNo: 13, documentDate: "06/12/2026", fee: "600" })], customer);
    expect(d.lines.map((l) => l.name)).toEqual(["Kamera kurulumu (S-12 · 05/12/2026)", "Kamera kurulumu (S-13 · 06/12/2026)"]);
    expect(d.totals.gross).toBe(1800);
    expect(d.note).toBe("Servis: S-12 (05/12/2026), S-13 (06/12/2026)");
  });

  it("eksik bilgi uyarilari", () => {
    const d = buildInvoiceDraft([svc({ address: null }), svc({ id: 2, customerName: "Başka Müşteri" })], null);
    expect(d.warnings).toEqual(expect.arrayContaining(["noCustomerCard", "noTaxNo", "multiCustomer"]));
    const d2 = buildInvoiceDraft([svc()], { ...customer, taxNo: "123", taxOffice: null });
    expect(d2.warnings).toContain("badTaxNo");
    const d3 = buildInvoiceDraft([svc()], { ...customer, taxOffice: "" });
    expect(d3.warnings).toContain("noTaxOffice");
    // TCKN'de vergi dairesi istenmez
    const d4 = buildInvoiceDraft([svc()], { ...customer, taxNo: "12345678901", taxOffice: "" });
    expect(d4.warnings).not.toContain("noTaxOffice");
  });

  it("VKN / TCKN ayirimi", () => {
    expect(taxIdKind("1234567890")).toBe("vkn");
    expect(taxIdKind(" 12345678901 ")).toBe("tckn");
    expect(taxIdKind("12a")).toBeNull();
    expect(taxIdKind(null)).toBeNull();
  });
});

import { createCustomerSchema, updateCustomerSchema } from "../schemas/customer";

describe("musteri vergi no dogrulama", () => {
  it("10/11 hane ya da bos kabul, digerleri red", () => {
    expect(createCustomerSchema.safeParse({ companyName: "A", taxNo: "1234567890", taxOffice: "Konak" }).success).toBe(true);
    expect(createCustomerSchema.safeParse({ companyName: "A", taxNo: "12345678901" }).success).toBe(true);
    expect(createCustomerSchema.safeParse({ companyName: "A", taxNo: "" }).success).toBe(true);
    expect(updateCustomerSchema.safeParse({ taxNo: null }).success).toBe(true);
    expect(createCustomerSchema.safeParse({ companyName: "A", taxNo: "12345" }).success).toBe(false);
    expect(createCustomerSchema.safeParse({ companyName: "A", taxNo: "12345abcde" }).success).toBe(false);
  });
});
