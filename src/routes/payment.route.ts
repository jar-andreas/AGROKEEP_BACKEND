import {
  initializePaymentSchema,
  verifyPaymentSchema,
} from "../lib/schemaValidation.js";
import { Router } from "express";
import {
  generateReceiptPDF,
  handlePaystackWebhook,
  initializePayment,
  verifyPayment,
} from "../controllers/payment.controller.js";
import {
  validateFormData,
  validateQueryParams,
} from "../middleware/formvalidate.middleware.js";
import { isAuthenticated } from "../middleware/auth.middleware.js";
import { customRateLimiter } from "../middleware/ratelimit.middleware.js";

const router = Router();

router.post(
  "/initialize",
  isAuthenticated,
  validateFormData(initializePaymentSchema),
  initializePayment,
);

router.get(
  "/verify",
  isAuthenticated,
  validateQueryParams(verifyPaymentSchema),
  verifyPayment,
);

// Public — Paystack calls this directly, with no session. Security is the
// HMAC signature check inside the handler itself, not a route guard.
router.post("/webhook", handlePaystackWebhook);

router.get(
  "/receipt/:reference",
  isAuthenticated,
  customRateLimiter(3, 15),
  generateReceiptPDF,
);

export default router;
