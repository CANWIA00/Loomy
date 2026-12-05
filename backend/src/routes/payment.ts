import { asyncHandler } from "../middleware/errorHandler";
import { getPayments, getPaymentSummary, getReceivables, updatePaymentStatus, bulkInvoice, getInvoiceDraft } from "../controllers/paymentController";
import { authenticate, requirePanelAccess } from "../middleware/auth";
import { Router } from "express";

const router = Router();

router.use(authenticate);

router.get("/", requirePanelAccess("finans", "view"), asyncHandler(getPayments));
router.get("/summary", requirePanelAccess("finans", "view"), asyncHandler(getPaymentSummary));
router.get("/receivables", requirePanelAccess("finans", "view"), asyncHandler(getReceivables));
router.post("/invoice-draft", requirePanelAccess("finans", "view"), asyncHandler(getInvoiceDraft));
router.put("/invoice", requirePanelAccess("finans", "manage"), asyncHandler(bulkInvoice));
router.put("/:id/status", requirePanelAccess("finans", "manage"), asyncHandler(updatePaymentStatus));

export default router;