import {
  getPayments,
  getPaymentSummary,
  getReceivables,
  updatePaymentStatus,
  bulkInvoice,
  normalizeInvoice,
} from "../controllers/paymentController";
import prisma from "../prisma";
import { AuthRequest } from "../middleware/auth";
import { Response } from "express";

jest.mock("../prisma", () => ({
  __esModule: true,
  default: {
    serviceRecord: {
      findMany: jest.fn(),
      findFirst: jest.fn(),
      count: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
    },
    monthlyFinanceSummary: {
      findMany: jest.fn(),
      findFirst: jest.fn(),
      count: jest.fn(),
      upsert: jest.fn(),
      createMany: jest.fn(),
    },
    financeRecomputeJob: {
      upsert: jest.fn(),
      updateMany: jest.fn(),
      delete: jest.fn(),
    },
    $queryRaw: jest.fn(),
  },
}));

function mockRes() {
  const res: any = {};
  res.status = jest.fn().mockReturnValue(res);
  res.json = jest.fn().mockReturnValue(res);
  return res;
}

function mockReq(overrides: Partial<AuthRequest> = {}): AuthRequest {
  return {
    body: {},
    params: {},
    query: {},
    user: { id: "u1", email: "a@b.com", role: "ADMIN", companyId: "c1" },
    ...overrides,
  } as AuthRequest;
}

describe("payment controller", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (prisma.$queryRaw as jest.Mock).mockResolvedValue([]);
  });

  describe("getPayments", () => {
    it("maps service records to payment shape", async () => {
      (prisma.serviceRecord.findMany as jest.Mock).mockResolvedValue([
        {
          id: 1,
          customerName: "M",
          customerId: 5,
          documentDate: "08/09/2026",
          serviceType: "Bakim",
          fee: "150.50",
          paid: true,
          invoiced: false,
        },
      ]);
      (prisma.serviceRecord.count as jest.Mock).mockResolvedValue(1);

      const res = mockRes();
      await getPayments(mockReq(), res);

      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          content: [
            {
              id: 1,
              customer: "M",
              customerId: 5,
              tarih: "08/09/2026",
              serviceType: "Bakim",
              amount: 150.5,
              paid: true,
              invoiced: false,
              invoiceNo: null,
              invoiceDate: null,
              templateName: null,
              docNo: null,
              source: { kind: "direct", jobId: null, jobDate: null, team: null, quoteId: null, quoteDocNo: null, quoteTitle: null, quoteDate: null, quoteTotal: null },
            },
          ],
        })
      );
    });

    it("plana bagli servis: kaynak plan, ekip ve tarih gelir", async () => {
      (prisma.serviceRecord.findMany as jest.Mock).mockResolvedValue([
        {
          id: 2, customerName: "A", customerId: null, documentDate: "05/12/2026", serviceType: "Ariza",
          fee: "500", paid: false, invoiced: false,
          appointment: { id: 40, date: "2026-12-05", teamName: "Saha Ekibi", quote: null },
        },
      ]);
      (prisma.serviceRecord.count as jest.Mock).mockResolvedValue(1);
      const res = mockRes();
      await getPayments(mockReq(), res);
      const row = (res.json as jest.Mock).mock.calls[0][0].content[0];
      expect(row.source).toEqual({ kind: "plan", jobId: 40, jobDate: "2026-12-05", team: "Saha Ekibi", quoteId: null, quoteDocNo: null, quoteTitle: null, quoteDate: null, quoteTotal: null });
    });

    it("tekliften gelen servis: teklif no ve KDV dahil teklif toplami (dovizli satir teklif kuruyla)", async () => {
      (prisma.serviceRecord.findMany as jest.Mock).mockResolvedValue([
        {
          id: 3, customerName: "B", customerId: "c9", documentDate: "05/12/2026", serviceType: "Kamera",
          fee: "14400", paid: false, invoiced: false,
          appointment: {
            id: 41, date: "2026-12-04", teamName: "Kamera Ekibi",
            quote: {
              id: 12, docNo: 4, title: "Kamera kurulumu", documentDate: "01/12/2026",
              // 8 x 1000 TL + 100 USD x 40 = 12000 TL; KDV %20 -> 14400
              lines: JSON.stringify([
                { name: "Kamera", quantity: 8, unitPrice: 1000, currency: "TRY" },
                { name: "NVR", quantity: 1, unitPrice: 100, currency: "USD" },
                { name: "", details: "", quantity: 5, unitPrice: 999 },
              ]),
              tryRates: JSON.stringify({ source: "TCMB", rateDate: "x", rates: { TRY: 1, USD: 40 } }),
            },
          },
        },
      ]);
      (prisma.serviceRecord.count as jest.Mock).mockResolvedValue(1);
      const res = mockRes();
      await getPayments(mockReq(), res);
      const row = (res.json as jest.Mock).mock.calls[0][0].content[0];
      expect(row.source).toEqual({ kind: "quote", jobId: 41, jobDate: "2026-12-04", team: "Kamera Ekibi", quoteId: 12, quoteDocNo: 4, quoteTitle: "Kamera kurulumu", quoteDate: "01/12/2026", quoteTotal: 14400 });
    });

    it("dovizli teklifte kur yoksa teklif toplami hesaplanmaz (yanlis karsilastirma yapilmasin)", async () => {
      (prisma.serviceRecord.findMany as jest.Mock).mockResolvedValue([
        {
          id: 4, customerName: "C", customerId: null, documentDate: "05/12/2026", serviceType: "X",
          fee: "100", paid: false, invoiced: false,
          appointment: { id: 42, date: "", teamName: "", quote: { id: 13, title: null, documentDate: "", lines: JSON.stringify([{ name: "A", quantity: 1, unitPrice: 10, currency: "EUR" }]), tryRates: null } },
        },
      ]);
      (prisma.serviceRecord.count as jest.Mock).mockResolvedValue(1);
      const res = mockRes();
      await getPayments(mockReq(), res);
      const row = (res.json as jest.Mock).mock.calls[0][0].content[0];
      expect(row.source.kind).toBe("quote");
      expect(row.source.quoteTotal).toBeNull();
    });
  });

  describe("getPaymentSummary", () => {
    function mockSummary(rows: any[]) {
      (prisma.monthlyFinanceSummary.count as jest.Mock).mockResolvedValue(1);
      (prisma.monthlyFinanceSummary.findMany as jest.Mock).mockImplementation((args: any) => {
        if (args?.select?.period) {
          return Promise.resolve([{ period: "2026-09", updatedAt: new Date() }]);
        }
        return Promise.resolve(rows);
      });
    }

    it("computes paid/pending totals", async () => {
      mockSummary([
        { receivedTotal: 150, pendingTotal: 200, receivedCount: 2, pendingCount: 2 },
        { receivedTotal: 40, pendingTotal: 60, receivedCount: 1, pendingCount: 1 },
      ]);

      const res = mockRes();
      await getPaymentSummary(mockReq(), res);

      expect(res.json).toHaveBeenCalledWith({
        paidTotal: 190,
        pendingTotal: 260,
        total: 450,
        paidCount: 3,
        pendingCount: 3,
        totalCount: 6,
      });
    });

    it("handles missing/invalid fees", async () => {
      mockSummary([
        { receivedTotal: 0, pendingTotal: 0, receivedCount: 0, pendingCount: 2 },
      ]);

      const res = mockRes();
      await getPaymentSummary(mockReq(), res);

      const result = res.json.mock.calls[0][0];
      expect(result.paidTotal).toBe(0);
      expect(result.pendingTotal).toBe(0);
      expect(result.totalCount).toBe(2);
    });
  });

  describe("updatePaymentStatus", () => {
    it("returns 404 when record not found", async () => {
      (prisma.serviceRecord.findFirst as jest.Mock).mockResolvedValue(null);

      const res = mockRes();
      await updatePaymentStatus(mockReq({ params: { id: "1" } }), res);

      expect(res.status).toHaveBeenCalledWith(404);
      expect(res.json).toHaveBeenCalledWith({ message: "Servis kaydı bulunamadı." });
    });

    it("toggles paid when not provided", async () => {
      (prisma.serviceRecord.findFirst as jest.Mock).mockResolvedValue({
        id: 1,
        paid: false,
      });
      (prisma.serviceRecord.update as jest.Mock).mockResolvedValue({
        id: 1,
        customerName: "M",
        customerId: 5,
        documentDate: "d",
        serviceType: "Bakim",
        fee: "100.00",
        paid: true,
        invoiced: false,
      });

      const res = mockRes();
      await updatePaymentStatus(mockReq({ params: { id: "1" }, body: {} }), res);

      const data = (prisma.serviceRecord.update as jest.Mock).mock.calls[0][0].data;
      expect(data.paid).toBe(true);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({ paid: true, amount: 100 })
      );
    });

    it("uses provided paid value", async () => {
      (prisma.serviceRecord.findFirst as jest.Mock).mockResolvedValue({
        id: 1,
        paid: true,
      });
      (prisma.serviceRecord.update as jest.Mock).mockResolvedValue({
        id: 1,
        customerName: "M",
        customerId: null,
        documentDate: "d",
        serviceType: "",
        fee: "0",
        paid: false,
        invoiced: false,
      });

      const res = mockRes();
      await updatePaymentStatus(
        mockReq({ params: { id: "1" }, body: { paid: false } }),
        res
      );

      const data = (prisma.serviceRecord.update as jest.Mock).mock.calls[0][0].data;
      expect(data.paid).toBe(false);
    });

    it("updates invoiced without touching paid", async () => {
      (prisma.serviceRecord.findFirst as jest.Mock).mockResolvedValue({
        id: 1,
        paid: true,
      });
      (prisma.serviceRecord.update as jest.Mock).mockResolvedValue({
        id: 1,
        customerName: "M",
        customerId: null,
        documentDate: "d",
        serviceType: "",
        fee: "0",
        paid: true,
        invoiced: true,
      });

      const res = mockRes();
      await updatePaymentStatus(
        mockReq({ params: { id: "1" }, body: { invoiced: true } }),
        res
      );

      const data = (prisma.serviceRecord.update as jest.Mock).mock.calls[0][0].data;
      expect(data.invoiced).toBe(true);
      expect(data.paid).toBeUndefined();
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({ invoiced: true, paid: true })
      );
    });

    it("does not recompute finance summaries when only invoiced changes", async () => {
      (prisma.serviceRecord.findFirst as jest.Mock).mockResolvedValue({
        id: 1,
        paid: true,
        documentDate: "d",
        createdAt: new Date(),
      });
      (prisma.serviceRecord.update as jest.Mock).mockResolvedValue({
        id: 1,
        customerName: "M",
        customerId: null,
        documentDate: "d",
        serviceType: "",
        fee: "0",
        paid: true,
        invoiced: false,
      });

      const res = mockRes();
      await updatePaymentStatus(
        mockReq({ params: { id: "1" }, body: { invoiced: false } }),
        res
      );

      expect(prisma.financeRecomputeJob.upsert).not.toHaveBeenCalled();
    });
  });

  describe("getReceivables", () => {
    const ago = (days: number) => {
      const d = new Date();
      d.setDate(d.getDate() - days);
      return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()}`;
    };

    it("odenmemis servisleri yasa gore gruplar, musteri bazinda toplar", async () => {
      (prisma.serviceRecord.findMany as jest.Mock).mockResolvedValue([
        { id: 1, customerName: "Acme", customerId: "c-a", documentDate: ago(5), fee: "100", createdAt: new Date() },
        { id: 2, customerName: "Acme", customerId: "c-a", documentDate: ago(45), fee: "200.5", createdAt: new Date() },
        { id: 3, customerName: "Beta", customerId: null, documentDate: ago(90), fee: "1000", createdAt: new Date() },
        { id: 4, customerName: "beta ", customerId: null, documentDate: ago(30), fee: "50", createdAt: new Date() },
        // tarihi okunamayan kayit: olusturulma tarihi kullanilir (bugun -> 0-30)
        { id: 5, customerName: "Gamma", customerId: "c-g", documentDate: "gecersiz", fee: "10", createdAt: new Date() },
      ]);
      const res = mockRes();
      await getReceivables(mockReq(), res);

      expect(prisma.serviceRecord.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { companyId: "c1", paid: false } }));
      const body = (res.json as jest.Mock).mock.calls[0][0];
      expect(body.total).toBe(1360.5);
      expect(body.count).toBe(5);
      expect(body.buckets).toEqual([
        { key: "0-30", count: 3, amount: 160 },
        { key: "31-60", count: 1, amount: 200.5 },
        { key: "60+", count: 1, amount: 1000 },
      ]);
      // Beta (isimle eslesen iki kayit) en ustte
      expect(body.topCustomers[0]).toEqual({ customer: "Beta", customerId: null, amount: 1050, count: 2, oldestDays: 90 });
      expect(body.topCustomers[1]).toMatchObject({ customerId: "c-a", amount: 300.5, count: 2, oldestDays: 45 });
    });

    it("alacak yoksa sifir doner", async () => {
      (prisma.serviceRecord.findMany as jest.Mock).mockResolvedValue([]);
      const res = mockRes();
      await getReceivables(mockReq(), res);
      const body = (res.json as jest.Mock).mock.calls[0][0];
      expect(body.total).toBe(0);
      expect(body.topCustomers).toEqual([]);
      expect(body.buckets.map((b: any) => b.count)).toEqual([0, 0, 0]);
    });
  });

  describe("satis faturasi bilgisi", () => {
    it("normalizeInvoice: no kirpilir, tarih yoksa bugun, gecersiz tarih reddedilir", () => {
      const ok = normalizeInvoice("  ABC2026000123 ", "05/12/2026");
      expect(ok).toEqual({ invoiceNo: "ABC2026000123", invoiceDate: "05/12/2026" });
      const noNo = normalizeInvoice("", "");
      expect("error" in noNo).toBe(false);
      expect((noNo as any).invoiceNo).toBeNull();
      expect((noNo as any).invoiceDate).toMatch(/^\d{2}\/\d{2}\/\d{4}$/);
      expect("error" in normalizeInvoice("X", "31/02/2026")).toBe(true);
      expect("error" in normalizeInvoice("X".repeat(51), "01/12/2026")).toBe(true);
    });

    it("faturalandi isaretlenince no ve tarih kaydedilir; geri alininca silinir", async () => {
      (prisma.serviceRecord.findFirst as jest.Mock).mockResolvedValue({ id: 3, paid: false, documentDate: "01/12/2026", createdAt: new Date() });
      (prisma.serviceRecord.update as jest.Mock).mockResolvedValue({ id: 3, customerName: "A", customerId: null, documentDate: "01/12/2026", serviceType: "", fee: "10", paid: false, invoiced: true, appointment: null });
      await updatePaymentStatus(mockReq({ params: { id: "3" } as any, body: { invoiced: true, invoiceNo: "F-1", invoiceDate: "04/12/2026" } }), mockRes());
      expect((prisma.serviceRecord.update as jest.Mock).mock.calls[0][0].data).toEqual({ invoiced: true, invoiceNo: "F-1", invoiceDate: "04/12/2026" });

      await updatePaymentStatus(mockReq({ params: { id: "3" } as any, body: { invoiced: false } }), mockRes());
      expect((prisma.serviceRecord.update as jest.Mock).mock.calls[1][0].data).toEqual({ invoiced: false, invoiceNo: null, invoiceDate: null });
    });

    it("gecersiz fatura tarihi 400", async () => {
      (prisma.serviceRecord.findFirst as jest.Mock).mockResolvedValue({ id: 3 });
      const res = mockRes();
      await updatePaymentStatus(mockReq({ params: { id: "3" } as any, body: { invoiced: true, invoiceDate: "2026-12-04" } }), res);
      expect(res.status).toHaveBeenCalledWith(400);
      expect(prisma.serviceRecord.update).not.toHaveBeenCalled();
    });

    it("toplu faturalandirma yalnizca sirketin kayitlarina uygulanir", async () => {
      (prisma.serviceRecord.updateMany as jest.Mock).mockResolvedValue({ count: 2 });
      (prisma.serviceRecord.findMany as jest.Mock).mockResolvedValue([]);
      const res = mockRes();
      await bulkInvoice(mockReq({ body: { ids: [1, "2", "x", -5], invoiceNo: "F-9", invoiceDate: "01/12/2026" } }), res);
      expect(prisma.serviceRecord.updateMany).toHaveBeenCalledWith({
        where: { id: { in: [1, 2] }, companyId: "c1" },
        data: { invoiced: true, invoiceNo: "F-9", invoiceDate: "01/12/2026" },
      });
    });

    it("toplu faturalandirmada secim yoksa 400", async () => {
      const res = mockRes();
      await bulkInvoice(mockReq({ body: { ids: [] } }), res);
      expect(res.status).toHaveBeenCalledWith(400);
      expect(prisma.serviceRecord.updateMany).not.toHaveBeenCalled();
    });
  });
});
