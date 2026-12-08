import { Request, Response } from "express";
import crypto from "crypto";
import tryCatchWrapper from "../lib/tryCatchWrapper.js";
import { sendTsRestError, sendTsRestSuccess } from "../lib/responseHandler.js";
import { PaystackService } from "../services/paystack.service.js";
import Payment from "../models/payment.model.js";
import PDFDocument from "pdfkit";
import { logAdminActivity } from "../services/auditLog.service.js";
import { env } from "../config/keys.js";
import logger from "../config/logger.js";

const payStackService = new PaystackService();

export const initializePayment = tryCatchWrapper(
  async (req: Request, res: Response) => {
    const { bookingId, hubId, slug } = req.body;

    if (!bookingId || !hubId || !slug) {
      sendTsRestError(
        res,
        400,
        "Either the slug, hubId or the bookingId is missing",
      );
    }

    const result = await payStackService.InitializePayment({
      bookingId,
      hubId,
      slug,
      // Lets local dev (or a future preview deployment) get its own
      // Paystack callback instead of always landing on production — the
      // service only trusts this if it's in the shared allowlist.
      origin: req.headers.origin,
    });
    return sendTsRestSuccess(res, 200, {
      message: "Payment initialized successfully",
      data: {
        authorizationUrl: result.data.authorization_url,
        accessCode: result.data.access_code,
        reference: result.data.reference,
      },
    });
  },
);

export const verifyPayment = tryCatchWrapper(
  async (req: Request, res: Response) => {
    const { reference } = req.query;

    if (!reference) {
      return sendTsRestError(res, 400, "Transaction reference is required");
    }

    const result = await payStackService.VerifyPayment({
      reference: reference as string,
      ipAddress: req.ip,
    });

    return sendTsRestSuccess(res, 200, {
      message: "Payment verified and booking confirmed successfully",
      data: result,
    });
  },
);

// Server-to-server counterpart to GET /verify above — the browser-redirect
// flow depends entirely on the customer's browser successfully making it
// back to /verify-payment, which never happens if the tab closes or the
// network drops right after paying. Paystack calls this directly instead,
// independent of the customer's browser. Not isAuthenticated — Paystack has
// no session — so the signature check below is the only thing standing
// between this route and an attacker who could otherwise fake a payment.
export const handlePaystackWebhook = tryCatchWrapper(
  async (req: Request, res: Response) => {
    const signature = req.headers["x-paystack-signature"];
    const rawBody = req.rawBody;

    if (!signature || !rawBody) {
      return sendTsRestError(res, 400, "Missing signature or request body");
    }

    const expectedSignature = crypto
      .createHmac("sha512", env.PAYSTACK_SECRET_KEY)
      .update(rawBody)
      .digest("hex");

    if (expectedSignature !== signature) {
      logger.warn("Paystack webhook: signature mismatch, request rejected");
      return sendTsRestError(res, 401, "Invalid signature");
    }

    const { event, data } = req.body;

    // Only a successful charge needs processing — everything else (failed
    // charges, transfer events, etc.) is acknowledged but ignored, since
    // this app doesn't model any other Paystack event type today.
    if (event !== "charge.success") {
      return sendTsRestSuccess(res, 200, {
        success: true,
        message: "Event received, no action needed",
      });
    }

    // Reuses the exact same verification logic as the browser-redirect
    // flow. VerifyPayment's idempotency check is scoped to the transaction
    // reference, so this is always safe to run even if the customer's
    // browser already triggered it too, or if Paystack retries this event.
    await payStackService.VerifyPayment({
      reference: data.reference,
      ipAddress: data.ip_address,
    });

    return sendTsRestSuccess(res, 200, {
      success: true,
      message: "Payment verified via webhook",
    });
  },
);

export const generateReceiptPDF = tryCatchWrapper(
  async (req: Request, res: Response) => {
    const { reference } = req.params;

    // 1. Fetch payment details
    const payment = await Payment.findOne({ reference })
      .populate("booking")
      .populate("hub");

    if (!payment) {
      return sendTsRestError(res, 404, "Receipt record not found");
    }

    const booking = payment.booking as any;
    const hub = payment.hub as any;

    // Ownership check — this route is isAuthenticated-only, not
    // isAdmin-guarded, so without this any logged-in user who knows/guesses
    // a reference could download a stranger's receipt. Admins can access
    // any receipt; everyone else only their own (checked against both the
    // payment and the booking, since a guest-checkout payment may carry no
    // user at all on one or the other).
    const isAdmin = req.session.role === "admin";
    const isOwner =
      !!req.session.userId &&
      (String(payment.user ?? "") === req.session.userId ||
        String(booking?.user ?? "") === req.session.userId);

    if (!isAdmin && !isOwner) {
      return sendTsRestError(
        res,
        403,
        "You don't have permission to access this receipt",
      );
    }

    // This route is shared with customers downloading their own receipt
    // (isAuthenticated only, no isAdmin guard), so only log it here when an
    // admin is the one accessing it — ordinary customer self-downloads
    // aren't an "admin action".
    if (req.session.role === "admin" && req.session.userId) {
      logAdminActivity({
        adminId: req.session.userId,
        action: "Accessed",
        module: "Payment",
        details: `Downloaded payment receipt for Booking ID - ${booking.bookingId}`,
        ipAddress: req.ip,
      });
    }

    // 2. Initialize PDF Stream
    const doc = new PDFDocument({ size: "A4", margin: 50 });

    res.setHeader("Content-Type", "application/pdf");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename=Agrokeep-Receipt-${reference}.pdf`,
    );

    // Pipe PDF output directly to Express response
    doc.pipe(res);

    // 3. Header & Branding
    doc
      .fillColor("#1E5631")
      .fontSize(22)
      .text("AGROKEEP STORAGE HUB", { align: "left" });
    doc
      .fontSize(10)
      .fillColor("#555555")
      .text("Official Payment & Storage Reservation Receipt");
    doc.moveDown(1.5);

    // Divider Line
    doc
      .strokeColor("#1E5631")
      .lineWidth(1)
      .moveTo(50, doc.y)
      .lineTo(545, doc.y)
      .stroke();
    doc.moveDown(1.5);

    // 4. Metadata Details
    doc.fontSize(10).fillColor("#000000");
    doc.text(`Receipt Reference: ${payment.reference}`);
    doc.text(`Payment Date: ${new Date(payment.paidAt).toLocaleDateString()}`);
    doc.text(`Booking ID: ${booking?.bookingId || "N/A"}`);
    doc.text(`Payment Status: ${payment.status.toUpperCase()}`);
    doc.moveDown(1.5);

    // 5. Storage Summary Box
    const boxStartY = doc.y;
    const boxHeight = 110;

    doc.rect(50, boxStartY, 495, boxHeight).fillAndStroke("#034a28", "#034a28");

    doc
      .fillColor("#fdfffd")
      .fontSize(12)
      .text("Storage Details", 65, boxStartY + 15);

    doc
      .fillColor("#6cee55")
      .fontSize(10)
      .text(`Storage Hub: ${hub?.name || "N/A"}`, 65, boxStartY + 35)
      .text(
        `Location: ${hub?.address || ""}, ${hub?.state || ""}`,
        65,
        boxStartY + 50,
      )
      .text(
        `Crop Reserved: ${booking?.cropType || "General Produce"}`,
        65,
        boxStartY + 65,
      )
      .text(
        `Quantity Booked: ${booking?.quantity || 0} Units`,
        65,
        boxStartY + 80,
      );

    // 🟢 Fix: Reset Y position below the absolute box so Section 6 doesn't overlap
    doc.y = boxStartY + boxHeight + 25;
    doc.x = 50; // Reset X margin

    // 6. Financial Summary
    doc.fillColor("#1E5631").fontSize(12).text("Payment Summary");
    doc.moveDown(0.5);

    doc.fontSize(10).fillColor("#000000");
    doc.text(
      `Payment Type: ${payment.paymentType === "deposit" ? "Partial Deposit" : "Balance Settlement"}`,
    );
    doc.text(`Payment Method: Paystack (${payment.paymentMethod})`);
    doc.moveDown(0.5);
    doc
      .fontSize(12)
      .fillColor("#1E5631")
      .text(`Total Amount Paid: NGN ${payment.amount.toLocaleString()}`);

    doc.moveDown(3);

    // 7. Footer
    doc
      .fontSize(9)
      .fillColor("#565353")
      .text(
        "Thank you for storing with Agrokeep. For inquiries, contact support@agrokeep.com.",
        { align: "center" },
      );
    doc.end();
  },
);
