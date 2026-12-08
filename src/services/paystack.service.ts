import mongoose from "mongoose";
import crypto from "crypto";
import { env } from "../config/keys.js";
import { allowedOrigins } from "../config/allowedOrigins.js";
import logger from "../config/logger.js";
import { getPaystack } from "../config/paystack.config.js";
import Booking from "../models/booking.model.js";
import {
  InitializePaymentData,
  PaystackCreateResponse,
  VerifyPaymentData,
} from "../interfaces/payment.interface.js";
import { sendPaymentSuccessEmail } from "../lib/email.js";
import { logAdminActivity } from "./auditLog.service.js";

export class PaystackService {
  //initialize payment (30% deposit)

  async InitializePayment(
    data: InitializePaymentData,
  ): Promise<PaystackCreateResponse> {
    try {
      //find booking bt custom bookingId or MongoDb _id
      const isMongoId = mongoose.Types.ObjectId.isValid(data.bookingId);
      const booking = await Booking.findOne(
        isMongoId
          ? { $or: [{ bookingId: data.bookingId }, { _id: data.bookingId }] }
          : { bookingId: data.bookingId },
      );

      if (!booking) {
        throw new Error("Booking record not found");
      }

      // Which charge this is — and how much — is derived from the
      // booking's own current state, never trusted from the request body,
      // so a caller can't relabel a balance payment as a deposit (or vice
      // versa) to pay the wrong amount.
      let paymentType: "deposit" | "balance";
      let amountToCharge: number;
      if (booking.paymentStatus === "unpaid") {
        paymentType = "deposit";
        amountToCharge = booking.depositAmount;
      } else if (booking.paymentStatus === "partial_deposit_paid") {
        paymentType = "balance";
        amountToCharge = booking.balanceAmount;
      } else {
        throw new Error(
          `This booking isn't awaiting payment right now (Status: ${booking.paymentStatus})`,
        );
      }

      //convert charge amount to Kobo (Paystack requirement)
      const amountInKobo = Math.round(amountToCharge * 100);

      //generate unique reference paystack code
      const reference = `RF-${crypto.randomBytes(4).toString("hex").toUpperCase()}-${Date.now().toString().slice(-4)}`;

      //use customer email or fallback for guest checkout

      const customerEmail = booking.email || "guest@storageapp.com";

      //construct frontend callback url
      const redirectSlug = data.slug ? `&slug=${data.slug}` : "";
      // Prefer the caller's own origin (e.g. a teammate's localhost frontend
      // hitting this deployed backend) so the Paystack redirect lands back
      // where they actually are — but only if it's a trusted origin, so this
      // can't be abused to redirect a real payment somewhere arbitrary.
      const trustedOrigin =
        data.origin && allowedOrigins.includes(data.origin)
          ? data.origin
          : env.CLIENT_URL;
      const callbackUrl = `${trustedOrigin}/verify-payment?reference=${reference}${redirectSlug}`;

      //call paystack api
      const response = await getPaystack().post("/transaction/initialize", {
        email: customerEmail,
        amount: amountInKobo,
        reference,
        metadata: {
          bookingId: booking._id.toString(),
          customBookingId: booking.bookingId,
          hubId: booking.hub.toString(),
          userId: booking.user ? booking.user.toString() : null,
          paymentType,
        },
        callback_url: callbackUrl,
      });
      return response.data;
    } catch (error: any) {
      logger.error(
        "Paystack Initialization Error:",
        error.response?.data || error.message,
      );
      throw new Error(
        error.response?.data?.message ||
          error.message ||
          "Failed to initialize payment",
        { cause: error },
      );
    }
  }

  //verify payment: verifies reference with paystack, updates payment and booking status and atomically locks/deducts hub storage capacity

  async VerifyPayment(data: VerifyPaymentData): Promise<any> {
    try {
      logger.info(
        `Verifying Paystack transaction for reference: ${data.reference}`,
      );
      //call paystack verify api to verify reference
      const response = await getPaystack().get(
        `/transaction/verify/${data.reference}`,
      );

      const tx = response.data.data;

      //check transaction status from paystack
      if (!response.data.status || tx.status !== "success") {
        throw new Error(
          `Payment verification failed. Paystack status: ${tx.status || "failed"}`,
        );
      }

      //extract metadata attached during initialization
      const metadata = tx.metadata;
      const bookingId = metadata.bookingId;
      const paymentType: "deposit" | "balance" = metadata.paymentType || "deposit";

      //Dynamic imports to prevent potential circular dependency issues
      const Booking = (await import("../models/booking.model.js")).default;
      const Hub = (await import("../models/storageHub.model.js")).default;
      const Payment = (await import("../models/payment.model.js")).default;

      //retrieve booking
      const booking = await Booking.findById(bookingId);
      if (!booking) {
        throw new Error("Associated booking not found");
      }

      // Idempotency check, scoped to this exact Paystack transaction rather
      // than the booking's overall status — a retry/duplicate webhook for a
      // reference already recorded as successful is a no-op, but this must
      // NOT block a genuinely new reference (e.g. a later balance payment)
      // on a booking that's already confirmed from its deposit.
      const alreadyRecorded = await Payment.findOne({
        reference: tx.reference,
        status: "success",
      });
      if (alreadyRecorded) {
        logger.info(`Transaction ${tx.reference} already verified and recorded`);
        await booking.populate("hub");
        return { booking, payment: alreadyRecorded, hub: booking.hub };
      }

      const amountPaidInNaira = tx.amount / 100; // convert kobo to naira
      let updatedHub = null;

      if (paymentType === "balance") {
        if (booking.paymentStatus !== "partial_deposit_paid") {
          throw new Error(
            `This booking's payment status ("${booking.paymentStatus}") doesn't allow a balance payment right now.`,
          );
        }
        // The hub's capacity was already reserved when the deposit was
        // confirmed — a balance payment settles the remaining amount owed,
        // it doesn't book any additional space.
        booking.paymentStatus = "fully_paid";
      } else {
        if (booking.paymentStatus !== "unpaid") {
          throw new Error(
            `This booking's payment status ("${booking.paymentStatus}") doesn't allow a deposit payment right now.`,
          );
        }

        //atomic capacity deduction (Race condition protection)
        updatedHub = await Hub.findOneAndUpdate(
          {
            _id: booking.hub,
            availableCapacity: { $gte: booking.quantity }, //ensure sufficient space remaining
          },
          {
            $inc: { availableCapacity: -booking.quantity }, //atomically deduct booked capacity
          },
          {
            new: true,
          },
        );

        // Edge case: Capacity ran out while customer was filling card details
        if (!updatedHub) {
          logger.error(
            `Overbooking detected! Space ran out for Booking: ${booking.bookingId}`,
          );
          booking.bookingStatus = "cancelled";
          booking.paymentStatus = "refund_required";
          await booking.save();

          throw new Error(
            "Storage capacity filled up prior to payment confirmation. Your payment will be processed for a refund.",
          );
        }

        booking.bookingStatus = "confirmed";
        booking.paymentStatus = "partial_deposit_paid";
      }

      //create / upsert payment record
      const paymentUpdate = {
        user: metadata.userId,
        booking: booking._id,
        hub: booking.hub,
        paymentMethod: "paystack",
        amount: amountPaidInNaira,
        status: "success" as const,
        paymentType,
        reference: tx.reference,
        paidAt: new Date(tx.paid_at || Date.now()),
        paystackDetails: tx,
      };

      const paymentRecord = await Payment.findOneAndUpdate(
        {
          reference: tx.reference,
        },
        paymentUpdate,
        { upsert: true, new: true },
      );

      booking.payment = paymentRecord._id;
      await booking.save();

      await booking.populate("hub");

      logger.info(
        paymentType === "balance"
          ? `Booking ${booking.bookingId} balance settled — now fully paid`
          : `Booking ${booking.bookingId} verified successfully. Quantity ${booking.quantity} reserved on Hub`,
      );

      // Customer-triggered, not an admin action — logged with no admin
      // attribution (shows as "System" in the Audit Log) rather than
      // skipped, so the dashboard reflects real confirmations too. Only
      // logged for the deposit — a balance payment doesn't re-confirm the
      // booking, it was already confirmed, so only its own Payment entry
      // below is worth a second audit row.
      if (paymentType !== "balance") {
        logAdminActivity({
          action: "Confirmed",
          module: "Bookings",
          details: `Booking confirmed for ${booking.fullName} with Booking ID - ${booking.bookingId}`,
          ipAddress: data.ipAddress,
        });
      }
      logAdminActivity({
        action: "Confirmed",
        module: "Payment",
        details: `Payment confirmed: ${paymentType === "balance" ? "Balance settlement" : "Initial deposit"} of ₦${amountPaidInNaira.toLocaleString()} for Booking ID - ${booking.bookingId}`,
        ipAddress: data.ipAddress,
      });

      // 1. Call helper safely with optional chaining and fallback
      if (paymentRecord) {
        const userId = paymentRecord.user
          ? paymentRecord.user.toString()
          : null;
        const customerEmail = booking.email || tx.customer?.email;

        await this._triggerPaymentConfirmation(
          userId,
          customerEmail,
          amountPaidInNaira,
          tx.reference,
          paymentType,
        );
      }

      return {
        booking,
        payment: paymentRecord,
        hub: updatedHub || booking.hub,
      };
    } catch (error: any) {
      logger.error("Paystack Verification Error:", error.message);
      throw new Error(error.message || "Payment verification failed", {
        cause: error,
      });
    }
  }

  /**
   * Private Side-Effect Handler: Finds user or falls back to booking email to send Brevo notification
   */
  private async _triggerPaymentConfirmation(
    userId: string | null,
    guestEmail: string | undefined,
    amount: number,
    ref: string,
    paymentType: "deposit" | "balance" = "deposit",
  ): Promise<void> {
    try {
      let recipientEmail = guestEmail;
      let recipientName = "Agrokeep Customer";

      // If user exists, fetch user profile details
      if (userId) {
        const User = (await import("../models/user.model.js")).default;
        const user = await User.findById(userId);

        if (user) {
          recipientEmail = user.email;
          recipientName = `${user.fullName}`.trim() || recipientName;
        }
      }

      if (!recipientEmail) {
        logger.warn(
          `Email skip: No valid email address found for reference ${ref}`,
        );
        return;
      }

      await sendPaymentSuccessEmail(
        recipientEmail,
        recipientName,
        amount,
        ref,
        paymentType,
      );

      logger.info(
        `Payment confirmation email sent via Brevo to ${recipientEmail}`,
      );
    } catch (error: any) {
      logger.error("Side-effect failed (Email not sent):", error.message);
    }
  }
}
