import { env } from "../config/keys.js";
import logger from "../config/logger.js";

interface SendEmailOptions {
  to: string;
  toName?: string;
  subject: string;
  htmlContent: string;
  textContent?: string;
}

interface BrevoResponse {
  messageId?: string;
}

export const sendEmail = async (
  options: SendEmailOptions,
): Promise<boolean> => {
  try {
    const response = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "api-key": env.BREVO_API_KEY,
      },
      body: JSON.stringify({
        sender: {
          name: "Agrokeep Support",
          email: env.EMAIL_OWNER,
        },
        to: [
          {
            email: options.to,
            name: options.toName || options.to,
          },
        ],
        subject: options.subject,
        htmlContent: options.htmlContent,
        textContent: options.textContent,
      }),
    });

    if (!response.ok) {
      const error = await response.json();
      logger.error({ error }, "Brevo email send failed");
      return false;
    }

    const data = (await response.json()) as BrevoResponse;
    logger.info(
      { messageId: data.messageId, to: options.to },
      "Email sent successfully",
    );
    return true;
  } catch (error) {
    logger.error({ error }, "Email service error");
    return false;
  }
};

export const sendOtpEmail = async (
  to: string,
  toName: string,
  otp: string,
  verificationLink: string,
): Promise<boolean> => {
  const htmlContent = `
    <!DOCTYPE html>
    <html>
      <head>
        <meta charset="UTF-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1.0"/>
        <title>Password Reset OTP</title>
      </head>
      <body style="margin:0;padding:0;background-color:#f8fafc;font-family:Arial,sans-serif;">
        <table width="100%" cellpadding="0" cellspacing="0" style="background-color:#f8fafc;padding:40px 0;">
          <tr>
            <td align="center">
              <table width="600" cellpadding="0" cellspacing="0" style="background-color:#ffffff;border-radius:12px;overflow:hidden;box-shadow:0 4px 12px rgba(0,0,0,0.03);border:1px solid #e2e8f0;">
                <tr>
                  <td style="background-color:#15803D;padding:36px 40px;text-align:center;">
                    <h1 style="color:#ffffff;margin:0;font-size:28px;letter-spacing:1px;font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;">Agro<span style="color:#F59E0B;">Keep</span></h1>
                    <p style="color:#dcfce7;margin:6px 0 0;font-size:12px;letter-spacing:2px;text-transform:uppercase;">Optimal Harvest Management</p>
                  </td>
                </tr>
                <tr>
                  <td style="padding:40px;background-color:#ffffff;">
                    <h2 style="color:#1e293b;margin:0 0 16px;font-size:20px;font-weight:700;">Password Reset Request</h2>
                    <p style="color:#475569;font-size:15px;line-height:1.6;margin:0 0 24px;">
                      Hi ${toName}, we received a request to reset your password for your Agrokeep account. Use the verification OTP code displayed below. This safety token expires automatically in <strong>10 minutes</strong>.
                    </p>
                    
                    <table width="100%" cellpadding="0" cellspacing="0">
                      <tr>
                        <td align="center" style="padding:16px 0 28px;">
                          <div style="display:inline-block;background-color:#f0fdf4;border:2px dashed #15803D;border-radius:12px;padding:18px 44px;">
                            <span style="font-size:40px;font-weight:bold;color:#15803D;letter-spacing:10px;font-family:Courier,monospace;">${otp}</span>
                          </div>
                        </td>
                      </tr>
                    </table>

                    <table width="100%" cellpadding="0" cellspacing="0">
                      <tr>
                        <td align="center">
                          <p style="color:#475569;font-size:14px;margin-bottom:18px;">Or click the button below to complete validation on our platform:</p>
                          <table border="0" cellspacing="0" cellpadding="0">
                            <tr>
                              <td align="center" style="border-radius:8px;" bgcolor="#15803D">
                                <a href="${verificationLink}" 
                                   target="_blank" 
                                   style="font-size:15px; font-family:Arial,sans-serif; color:#ffffff; text-decoration:none; border-radius:8px; padding:14px 32px; border:1px solid #15803D; display:inline-block; font-weight:bold;box-shadow:0 2px 4px rgba(21,128,61,0.15);">
                                  Verify OTP Code
                                </a>
                              </td>
                            </tr>
                          </table>
                        </td>
                      </tr>
                    </table>
                    
                    <p style="color:#94a3b8;font-size:13px;margin:32px 0 0;line-height:1.5;text-align:center;">
                      If you did not issue this verification inquiry, your account information remains completely secure and you can safely disregard this message.
                    </p>
                  </td>
                </tr>
                <tr>
                  <td style="background-color:#f8fafc;padding:24px 40px;text-align:center;border-top:1px solid #f1f5f9;">
                    <p style="color:#94a3b8;font-size:12px;margin:0;">&copy; ${new Date().getFullYear()} AgroKeep Ecosystems. All rights reserved.</p>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
        </table>
      </body>
    </html>
  `;

  return sendEmail({
    to,
    toName,
    subject: "Agrokeep Password Reset Security Code",
    htmlContent,
    textContent: `Your Agrokeep verification code is: ${otp}. Use this link to verify: ${verificationLink}`,
  });
};

export const sendWelcomeEmail = async (
  to: string,
  toName: string,
  otp: string,
  verificationLink: string,
): Promise<boolean> => {
  const htmlContent = `
    <!DOCTYPE html>
    <html>
      <head>
        <meta charset="UTF-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1.0"/>
        <title>Welcome to AgroKeep</title>
      </head>
      <body style="margin:0;padding:0;background-color:#f8fafc;font-family:Arial,sans-serif;">
        <table width="100%" cellpadding="0" cellspacing="0" style="background-color:#f8fafc;padding:40px 0;">
          <tr>
            <td align="center">
              <table width="600" cellpadding="0" cellspacing="0" style="background-color:#ffffff;border-radius:12px;overflow:hidden;box-shadow:0 4px 12px rgba(0,0,0,0.03);border:1px solid #e2e8f0;">
                <tr>
                  <td style="background-color:#15803D;padding:36px 40px;text-align:center;">
                    <h1 style="color:#ffffff;margin:0;font-size:28px;letter-spacing:1px;font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;">Agro<span style="color:#F59E0B;">Keep</span></h1>
                    <p style="color:#dcfce7;margin:6px 0 0;font-size:12px;letter-spacing:2px;text-transform:uppercase;">Optimal Harvest Management</p>
                  </td>
                </tr>
                <tr>
                  <td style="padding:40px;background-color:#ffffff;">
                    <h2 style="color:#1e293b;margin:0 0 16px;font-size:20px;font-weight:700;">Welcome to AgroKeep, ${toName}! 🎉</h2>
                    <p style="color:#475569;font-size:15px;line-height:1.6;margin:0 0 24px;">
                      We're excited to partner with you in managing and optimizing your agricultural preservation assets. To activate your operational account profile, please verify your credentials using the activation code below within <strong>10 minutes</strong>.
                    </p>
                    
                    <table width="100%" cellpadding="0" cellspacing="0">
                      <tr>
                        <td align="center" style="padding:16px 0 28px;">
                          <div style="display:inline-block;background-color:#f0fdf4;border:2px dashed #15803D;border-radius:12px;padding:18px 44px;">
                            <span style="font-size:40px;font-weight:bold;color:#15803D;letter-spacing:10px;font-family:Courier,monospace;">${otp}</span>
                          </div>
                        </td>
                      </tr>
                    </table>

                    <table width="100%" border="0" cellspacing="0" cellpadding="0">
                      <tr>
                        <td align="center">
                          <p style="color:#475569;font-size:14px;margin-bottom:18px;">Click here to automatically authorize your system initialization:</p>
                          <table border="0" cellspacing="0" cellpadding="0">
                            <tr>
                              <td align="center" style="border-radius:8px;" bgcolor="#15803D">
                                <a href="${verificationLink}" 
                                   target="_blank" 
                                   style="font-size:15px; font-family:Arial,sans-serif; color:#ffffff; text-decoration:none; border-radius:8px; padding:14px 32px; border:1px solid #15803D; display:inline-block; font-weight:bold;box-shadow:0 2px 4px rgba(21,128,61,0.15);">
                                  Confirm & Activate Account
                                </a>
                              </td>
                            </tr>
                          </table>
                        </td>
                      </tr>
                    </table>
                    
                    <p style="color:#94a3b8;font-size:13px;margin:32px 0 0;line-height:1.5;text-align:center;">
                      If you did not execute an account registration on our service portal, please disregard this automated payload.
                    </p>
                  </td>
                </tr>
                <tr>
                  <td style="background-color:#f8fafc;padding:24px 40px;text-align:center;border-top:1px solid #f1f5f9;">
                    <p style="color:#94a3b8;font-size:12px;margin:0;">&copy; ${new Date().getFullYear()} AgroKeep Ecosystems. All rights reserved.</p>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
        </table>
      </body>
    </html>
  `;

  return sendEmail({
    to,
    toName,
    subject: "Activate Your AgroKeep Account",
    htmlContent,
    textContent: `Welcome to AgroKeep! Your verification code is: ${otp}. Initialize profile here: ${verificationLink}`,
  });
};

export const sendContactInquiry = async (
  fullName: string,
  clientEmail: string,
  phone: string,
  message: string,
): Promise<boolean> => {
  const htmlContent = `
    <div style="font-family: 'Inter', Arial, sans-serif; line-height: 1.6; color: #1F2937; max-width: 600px; margin: 0 auto; border: 1px solid #E5E7EB; border-radius: 8px; overflow: hidden;">
      <!-- Header Banner matching AgroKeep Theme -->
      <div style="background-color: #1E5631; padding: 24px; text-align: center;">
        <h2 style="color: #FFFFFF; margin: 0; font-size: 22px; font-weight: 600; letter-spacing: 0.5px;">AgroKeep Support Hub</h2>
        <p style="color: #D1FAE5; margin: 4px 0 0 0; font-size: 14px;">New Customer Contact Inquiry</p>
      </div>

      <!-- Content Body -->
      <div style="padding: 24px; background-color: #FFFFFF;">
        <h3 style="color: #1E5631; margin-top: 0; font-size: 18px; border-bottom: 2px solid #F3F4F6; padding-bottom: 8px;">Inquiry Overview</h3>
        
        <table style="width: 100%; border-collapse: collapse; margin-bottom: 20px;">
          <tr>
            <td style="padding: 6px 0; font-weight: bold; color: #4B5563; width: 30%;">Sender Name:</td>
            <td style="padding: 6px 0; color: #1F2937;">${fullName}</td>
          </tr>
          <tr>
            <td style="padding: 6px 0; font-weight: bold; color: #4B5563;">Email Address:</td>
            <td style="padding: 6px 0; color: #1F2937;"><a href="mailto:${clientEmail}" style="color: #1E5631; text-decoration: underline;">${clientEmail}</a></td>
          </tr>
          <tr>
            <td style="padding: 6px 0; font-weight: bold; color: #4B5563;">Phone:</td>
            <td style="padding: 6px 0; color: #1F2937;">${phone || "Not Provided"}</td>
          </tr>
        </table>

        <h3 style="color: #1E5631; font-size: 16px; margin-bottom: 8px;">Customer Message:</h3>
        <div style="background-color: #F9FAFB; border-left: 4px solid #1E5631; padding: 16px; border-radius: 4px; color: #374151; font-size: 15px; white-space: pre-wrap;">${message}</div>
      </div>

      <!-- Footer -->
      <div style="background-color: #F3F4F6; padding: 16px; text-align: center; font-size: 12px; color: #6B7280; border-top: 1px solid #E5E7EB;">
        This operational email was generated automatically from the AgroKeep platform contact form.
      </div>
    </div>
  `;

  return sendEmail({
    to: env.EMAIL_OWNER,
    toName: "AgroKeep Admin",
    // 💡 Using a fallback, clean subject line since the form doesn't provide one
    subject: `[Contact Form] New Support Inquiry from ${fullName}`,
    htmlContent,
    textContent: `New message from ${fullName} (${clientEmail}): ${message}`,
  });
};

export const sendBookingCreatedEmail = async (
  to: string,
  toName: string,
  bookingId: string,
  cropType: string,
  quantity: number,
  unitType: string,
  dropOffDate: Date,
  pickUpDate: Date,
  depositAmount: number,
  totalAmount: number,
): Promise<boolean> => {
  const formattedDropOff = new Date(dropOffDate).toLocaleDateString("en-NG", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
  const formattedPickUp = new Date(pickUpDate).toLocaleDateString("en-NG", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });

  const htmlContent = `
    <!DOCTYPE html>
    <html>
      <head>
        <meta charset="UTF-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1.0"/>
        <title>Booking Confirmation</title>
      </head>
      <body style="margin:0;padding:0;background-color:#f8fafc;font-family:Arial,sans-serif;">
        <table width="100%" cellpadding="0" cellspacing="0" style="background-color:#f8fafc;padding:40px 0;">
          <tr>
            <td align="center">
              <table width="600" cellpadding="0" cellspacing="0" style="background-color:#ffffff;border-radius:12px;overflow:hidden;box-shadow:0 4px 12px rgba(0,0,0,0.03);border:1px solid #e2e8f0;">
                <tr>
                  <td style="background-color:#15803D;padding:36px 40px;text-align:center;">
                    <h1 style="color:#ffffff;margin:0;font-size:28px;letter-spacing:1px;font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;">Agro<span style="color:#F59E0B;">Keep</span></h1>
                    <p style="color:#dcfce7;margin:6px 0 0;font-size:12px;letter-spacing:2px;text-transform:uppercase;">Booking Initialized</p>
                  </td>
                </tr>
                <tr>
                  <td style="padding:40px;background-color:#ffffff;">
                    <h2 style="color:#1e293b;margin:0 0 16px;font-size:20px;font-weight:700;">Booking Reserved! 🌾</h2>
                    <p style="color:#475569;font-size:15px;line-height:1.6;margin:0 0 24px;">
                      Hi <strong>${toName}</strong>, your storage space booking request has been successfully recorded. Below are your booking details:
                    </p>
                    
                    <div style="background-color:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:20px;margin-bottom:24px;">
                      <table width="100%" cellpadding="6" cellspacing="0">
                        <tr>
                          <td style="color:#475569;font-size:14px;font-weight:bold;">Booking ID:</td>
                          <td align="right" style="color:#15803D;font-size:15px;font-weight:bold;font-family:monospace;">${bookingId}</td>
                        </tr>
                        <tr>
                          <td style="color:#475569;font-size:14px;font-weight:bold;">Crop Type:</td>
                          <td align="right" style="color:#1e293b;font-size:14px;">${cropType}</td>
                        </tr>
                        <tr>
                          <td style="color:#475569;font-size:14px;font-weight:bold;">Quantity:</td>
                          <td align="right" style="color:#1e293b;font-size:14px;">${quantity} ${unitType}</td>
                        </tr>
                        <tr>
                          <td style="color:#475569;font-size:14px;font-weight:bold;">Drop-off Date:</td>
                          <td align="right" style="color:#1e293b;font-size:14px;">${formattedDropOff}</td>
                        </tr>
                        <tr>
                          <td style="color:#475569;font-size:14px;font-weight:bold;">Pick-up Date:</td>
                          <td align="right" style="color:#1e293b;font-size:14px;">${formattedPickUp}</td>
                        </tr>
                        <tr>
                          <td style="color:#475569;font-size:14px;font-weight:bold;">Total Amount:</td>
                          <td align="right" style="color:#1e293b;font-size:14px;font-weight:bold;">₦${totalAmount.toLocaleString()} NGN</td>
                        </tr>
                        <tr>
                          <td style="color:#15803D;font-size:14px;font-weight:bold;">Initial Deposit Required (30%):</td>
                          <td align="right" style="color:#15803D;font-size:16px;font-weight:bold;">₦${depositAmount.toLocaleString()} NGN</td>
                        </tr>
                      </table>
                    </div>

                    <p style="color:#475569;font-size:14px;line-height:1.6;margin:0;">
                      To secure your storage slot, please proceed with paying the 30% deposit if you haven't completed it yet.
                    </p>
                  </td>
                </tr>
                <tr>
                  <td style="background-color:#f8fafc;padding:24px 40px;text-align:center;border-top:1px solid #f1f5f9;">
                    <p style="color:#94a3b8;font-size:12px;margin:0;">&copy; ${new Date().getFullYear()} AgroKeep Ecosystems. All rights reserved.</p>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
        </table>
      </body>
    </html>
  `;

  return sendEmail({
    to,
    toName,
    subject: `AgroKeep Booking Created [${bookingId}]`,
    htmlContent,
    textContent: `Hi ${toName}, your booking ${bookingId} for ${quantity} ${unitType} of ${cropType} has been created. Drop-off: ${formattedDropOff}, Pick-up: ${formattedPickUp}. Total Deposit Required: ₦${depositAmount.toLocaleString()} NGN.`,
  });
};

export const sendAdminBookingCreatedEmail = async (
  to: string,
  toName: string,
  bookingId: string,
  hubName: string,
  cropType: string,
  quantity: number,
  unitType: string,
  dropOffDate: Date,
  pickUpDate: Date,
  totalAmount: number,
  depositAmount: number,
  balanceAmount: number,
  paymentType: "deposit" | "full",
): Promise<boolean> => {
  const formattedDropOff = new Date(dropOffDate).toLocaleDateString("en-NG", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
  const formattedPickUp = new Date(pickUpDate).toLocaleDateString("en-NG", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });

  const paymentRow =
    paymentType === "full"
      ? `
        <tr>
          <td style="color:#15803D;font-size:14px;font-weight:bold;">Payment Status:</td>
          <td align="right" style="color:#15803D;font-size:16px;font-weight:bold;">Paid in Full</td>
        </tr>`
      : `
        <tr>
          <td style="color:#15803D;font-size:14px;font-weight:bold;">Deposit Paid (30%):</td>
          <td align="right" style="color:#15803D;font-size:16px;font-weight:bold;">₦${depositAmount.toLocaleString()} NGN</td>
        </tr>
        <tr>
          <td style="color:#475569;font-size:14px;font-weight:bold;">Balance Due on Drop-off:</td>
          <td align="right" style="color:#1e293b;font-size:14px;">₦${balanceAmount.toLocaleString()} NGN</td>
        </tr>`;

  const htmlContent = `
    <!DOCTYPE html>
    <html>
      <head>
        <meta charset="UTF-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1.0"/>
        <title>Booking Confirmation</title>
      </head>
      <body style="margin:0;padding:0;background-color:#f8fafc;font-family:Arial,sans-serif;">
        <table width="100%" cellpadding="0" cellspacing="0" style="background-color:#f8fafc;padding:40px 0;">
          <tr>
            <td align="center">
              <table width="600" cellpadding="0" cellspacing="0" style="background-color:#ffffff;border-radius:12px;overflow:hidden;box-shadow:0 4px 12px rgba(0,0,0,0.03);border:1px solid #e2e8f0;">
                <tr>
                  <td style="background-color:#15803D;padding:36px 40px;text-align:center;">
                    <h1 style="color:#ffffff;margin:0;font-size:28px;letter-spacing:1px;font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;">Agro<span style="color:#F59E0B;">Keep</span></h1>
                    <p style="color:#dcfce7;margin:6px 0 0;font-size:12px;letter-spacing:2px;text-transform:uppercase;">Booking Confirmed</p>
                  </td>
                </tr>
                <tr>
                  <td style="padding:40px;background-color:#ffffff;">
                    <h2 style="color:#1e293b;margin:0 0 16px;font-size:20px;font-weight:700;">A Reservation Was Made For You 🌾</h2>
                    <p style="color:#475569;font-size:15px;line-height:1.6;margin:0 0 24px;">
                      Hi <strong>${toName}</strong>, the AgroKeep team has reserved storage space on your behalf at <strong>${hubName}</strong>. Below are your booking details:
                    </p>

                    <div style="background-color:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:20px;margin-bottom:24px;">
                      <table width="100%" cellpadding="6" cellspacing="0">
                        <tr>
                          <td style="color:#475569;font-size:14px;font-weight:bold;">Booking ID:</td>
                          <td align="right" style="color:#15803D;font-size:15px;font-weight:bold;font-family:monospace;">${bookingId}</td>
                        </tr>
                        <tr>
                          <td style="color:#475569;font-size:14px;font-weight:bold;">Crop Type:</td>
                          <td align="right" style="color:#1e293b;font-size:14px;">${cropType}</td>
                        </tr>
                        <tr>
                          <td style="color:#475569;font-size:14px;font-weight:bold;">Quantity:</td>
                          <td align="right" style="color:#1e293b;font-size:14px;">${quantity} ${unitType}</td>
                        </tr>
                        <tr>
                          <td style="color:#475569;font-size:14px;font-weight:bold;">Drop-off Date:</td>
                          <td align="right" style="color:#1e293b;font-size:14px;">${formattedDropOff}</td>
                        </tr>
                        <tr>
                          <td style="color:#475569;font-size:14px;font-weight:bold;">Pick-up Date:</td>
                          <td align="right" style="color:#1e293b;font-size:14px;">${formattedPickUp}</td>
                        </tr>
                        <tr>
                          <td style="color:#475569;font-size:14px;font-weight:bold;">Total Amount:</td>
                          <td align="right" style="color:#1e293b;font-size:14px;font-weight:bold;">₦${totalAmount.toLocaleString()} NGN</td>
                        </tr>
                        ${paymentRow}
                      </table>
                    </div>

                    <p style="color:#475569;font-size:14px;line-height:1.6;margin:0;">
                      If you have any questions about this reservation, please contact AgroKeep support and reference your Booking ID above.
                    </p>
                  </td>
                </tr>
                <tr>
                  <td style="background-color:#f8fafc;padding:24px 40px;text-align:center;border-top:1px solid #f1f5f9;">
                    <p style="color:#94a3b8;font-size:12px;margin:0;">&copy; ${new Date().getFullYear()} AgroKeep Ecosystems. All rights reserved.</p>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
        </table>
      </body>
    </html>
  `;

  return sendEmail({
    to,
    toName,
    subject: `A Booking Was Made For You [${bookingId}]`,
    htmlContent,
    textContent: `Hi ${toName}, the AgroKeep team reserved storage space for you at ${hubName}. Booking ${bookingId}: ${quantity} ${unitType} of ${cropType}. Drop-off: ${formattedDropOff}, Pick-up: ${formattedPickUp}. Total: ₦${totalAmount.toLocaleString()} NGN. ${paymentType === "full" ? "Paid in full." : `Deposit paid: ₦${depositAmount.toLocaleString()} NGN, balance due on drop-off: ₦${balanceAmount.toLocaleString()} NGN.`}`,
  });
};

export const sendBookingCancelledEmail = async (
  to: string,
  toName: string,
  bookingId: string,
  hubName: string,
  cropType: string,
  quantity: number,
  unitType: string,
  dropOffDate: Date,
  pickUpDate: Date,
  // Whether money had already been collected on this booking, so we know
  // whether to mention a refund at all.
  paymentStatus: string,
): Promise<boolean> => {
  const formattedDropOff = new Date(dropOffDate).toLocaleDateString("en-NG", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
  const formattedPickUp = new Date(pickUpDate).toLocaleDateString("en-NG", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });

  const hadPayment =
    paymentStatus === "partial_deposit_paid" ||
    paymentStatus === "fully_paid" ||
    paymentStatus === "refund_required";

  const refundNote = hadPayment
    ? `<p style="color:#475569;font-size:14px;line-height:1.6;margin:16px 0 0;">
        A payment was recorded against this booking. Our support team will reach out shortly regarding your refund.
      </p>`
    : "";

  const htmlContent = `
    <!DOCTYPE html>
    <html>
      <head>
        <meta charset="UTF-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1.0"/>
        <title>Booking Cancelled</title>
      </head>
      <body style="margin:0;padding:0;background-color:#f8fafc;font-family:Arial,sans-serif;">
        <table width="100%" cellpadding="0" cellspacing="0" style="background-color:#f8fafc;padding:40px 0;">
          <tr>
            <td align="center">
              <table width="600" cellpadding="0" cellspacing="0" style="background-color:#ffffff;border-radius:12px;overflow:hidden;box-shadow:0 4px 12px rgba(0,0,0,0.03);border:1px solid #e2e8f0;">
                <tr>
                  <td style="background-color:#B91C1C;padding:36px 40px;text-align:center;">
                    <h1 style="color:#ffffff;margin:0;font-size:28px;letter-spacing:1px;font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;">Agro<span style="color:#F59E0B;">Keep</span></h1>
                    <p style="color:#fee2e2;margin:6px 0 0;font-size:12px;letter-spacing:2px;text-transform:uppercase;">Booking Cancelled</p>
                  </td>
                </tr>
                <tr>
                  <td style="padding:40px;background-color:#ffffff;">
                    <h2 style="color:#1e293b;margin:0 0 16px;font-size:20px;font-weight:700;">Your Booking Has Been Cancelled</h2>
                    <p style="color:#475569;font-size:15px;line-height:1.6;margin:0 0 24px;">
                      Hi <strong>${toName}</strong>, your storage reservation at <strong>${hubName}</strong> has been cancelled. Details of the cancelled booking are below for your reference.
                    </p>

                    <div style="background-color:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:20px;margin-bottom:24px;">
                      <table width="100%" cellpadding="6" cellspacing="0">
                        <tr>
                          <td style="color:#475569;font-size:14px;font-weight:bold;">Booking ID:</td>
                          <td align="right" style="color:#B91C1C;font-size:15px;font-weight:bold;font-family:monospace;">${bookingId}</td>
                        </tr>
                        <tr>
                          <td style="color:#475569;font-size:14px;font-weight:bold;">Crop Type:</td>
                          <td align="right" style="color:#1e293b;font-size:14px;">${cropType}</td>
                        </tr>
                        <tr>
                          <td style="color:#475569;font-size:14px;font-weight:bold;">Quantity:</td>
                          <td align="right" style="color:#1e293b;font-size:14px;">${quantity} ${unitType}</td>
                        </tr>
                        <tr>
                          <td style="color:#475569;font-size:14px;font-weight:bold;">Drop-off Date:</td>
                          <td align="right" style="color:#1e293b;font-size:14px;">${formattedDropOff}</td>
                        </tr>
                        <tr>
                          <td style="color:#475569;font-size:14px;font-weight:bold;">Pick-up Date:</td>
                          <td align="right" style="color:#1e293b;font-size:14px;">${formattedPickUp}</td>
                        </tr>
                        <tr>
                          <td style="color:#475569;font-size:14px;font-weight:bold;">Status:</td>
                          <td align="right" style="color:#B91C1C;font-size:14px;font-weight:bold;">Cancelled</td>
                        </tr>
                      </table>
                    </div>

                    ${refundNote}

                    <p style="color:#475569;font-size:14px;line-height:1.6;margin:16px 0 0;">
                      If you did not expect this cancellation, or have any questions, please contact AgroKeep support and reference your Booking ID above.
                    </p>
                  </td>
                </tr>
                <tr>
                  <td style="background-color:#f8fafc;padding:24px 40px;text-align:center;border-top:1px solid #f1f5f9;">
                    <p style="color:#94a3b8;font-size:12px;margin:0;">&copy; ${new Date().getFullYear()} AgroKeep Ecosystems. All rights reserved.</p>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
        </table>
      </body>
    </html>
  `;

  return sendEmail({
    to,
    toName,
    subject: `Your AgroKeep Booking Has Been Cancelled [${bookingId}]`,
    htmlContent,
    textContent: `Hi ${toName}, your booking ${bookingId} (${quantity} ${unitType} of ${cropType} at ${hubName}) has been cancelled.${hadPayment ? " A payment was recorded against this booking — our support team will reach out regarding your refund." : ""}`,
  });
};

export const sendBookingInStorageEmail = async (
  to: string,
  toName: string,
  bookingId: string,
  hubName: string,
  cropType: string,
  quantity: number,
  unitType: string,
  dropOffDate: Date,
  pickUpDate: Date,
): Promise<boolean> => {
  const formattedDropOff = new Date(dropOffDate).toLocaleDateString("en-NG", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
  const formattedPickUp = new Date(pickUpDate).toLocaleDateString("en-NG", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });

  const htmlContent = `
    <!DOCTYPE html>
    <html>
      <head>
        <meta charset="UTF-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1.0"/>
        <title>Produce In Storage</title>
      </head>
      <body style="margin:0;padding:0;background-color:#f8fafc;font-family:Arial,sans-serif;">
        <table width="100%" cellpadding="0" cellspacing="0" style="background-color:#f8fafc;padding:40px 0;">
          <tr>
            <td align="center">
              <table width="600" cellpadding="0" cellspacing="0" style="background-color:#ffffff;border-radius:12px;overflow:hidden;box-shadow:0 4px 12px rgba(0,0,0,0.03);border:1px solid #e2e8f0;">
                <tr>
                  <td style="background-color:#15803D;padding:36px 40px;text-align:center;">
                    <h1 style="color:#ffffff;margin:0;font-size:28px;letter-spacing:1px;font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;">Agro<span style="color:#F59E0B;">Keep</span></h1>
                    <p style="color:#dcfce7;margin:6px 0 0;font-size:12px;letter-spacing:2px;text-transform:uppercase;">Now In Storage</p>
                  </td>
                </tr>
                <tr>
                  <td style="padding:40px;background-color:#ffffff;">
                    <h2 style="color:#1e293b;margin:0 0 16px;font-size:20px;font-weight:700;">Your Produce Has Arrived 📦</h2>
                    <p style="color:#475569;font-size:15px;line-height:1.6;margin:0 0 24px;">
                      Hi <strong>${toName}</strong>, we've recorded your drop-off at <strong>${hubName}</strong>. Your produce is now safely in storage.
                    </p>

                    <div style="background-color:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:20px;margin-bottom:24px;">
                      <table width="100%" cellpadding="6" cellspacing="0">
                        <tr>
                          <td style="color:#475569;font-size:14px;font-weight:bold;">Booking ID:</td>
                          <td align="right" style="color:#15803D;font-size:15px;font-weight:bold;font-family:monospace;">${bookingId}</td>
                        </tr>
                        <tr>
                          <td style="color:#475569;font-size:14px;font-weight:bold;">Crop Type:</td>
                          <td align="right" style="color:#1e293b;font-size:14px;">${cropType}</td>
                        </tr>
                        <tr>
                          <td style="color:#475569;font-size:14px;font-weight:bold;">Quantity:</td>
                          <td align="right" style="color:#1e293b;font-size:14px;">${quantity} ${unitType}</td>
                        </tr>
                        <tr>
                          <td style="color:#475569;font-size:14px;font-weight:bold;">Drop-off Date:</td>
                          <td align="right" style="color:#1e293b;font-size:14px;">${formattedDropOff}</td>
                        </tr>
                        <tr>
                          <td style="color:#475569;font-size:14px;font-weight:bold;">Expected Pick-up Date:</td>
                          <td align="right" style="color:#1e293b;font-size:14px;">${formattedPickUp}</td>
                        </tr>
                      </table>
                    </div>

                    <p style="color:#475569;font-size:14px;line-height:1.6;margin:0;">
                      We'll let you know when your storage period ends and your produce is ready for pick-up.
                    </p>
                  </td>
                </tr>
                <tr>
                  <td style="background-color:#f8fafc;padding:24px 40px;text-align:center;border-top:1px solid #f1f5f9;">
                    <p style="color:#94a3b8;font-size:12px;margin:0;">&copy; ${new Date().getFullYear()} AgroKeep Ecosystems. All rights reserved.</p>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
        </table>
      </body>
    </html>
  `;

  return sendEmail({
    to,
    toName,
    subject: `Your Produce Is Now In Storage [${bookingId}]`,
    htmlContent,
    textContent: `Hi ${toName}, your produce (${quantity} ${unitType} of ${cropType}) has been recorded as dropped off at ${hubName}. Booking ${bookingId}. Expected pick-up: ${formattedPickUp}.`,
  });
};

export const sendBookingCompletedEmail = async (
  to: string,
  toName: string,
  bookingId: string,
  hubName: string,
  cropType: string,
  quantity: number,
  unitType: string,
  pickUpDate: Date,
): Promise<boolean> => {
  const formattedPickUp = new Date(pickUpDate).toLocaleDateString("en-NG", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });

  const htmlContent = `
    <!DOCTYPE html>
    <html>
      <head>
        <meta charset="UTF-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1.0"/>
        <title>Booking Completed</title>
      </head>
      <body style="margin:0;padding:0;background-color:#f8fafc;font-family:Arial,sans-serif;">
        <table width="100%" cellpadding="0" cellspacing="0" style="background-color:#f8fafc;padding:40px 0;">
          <tr>
            <td align="center">
              <table width="600" cellpadding="0" cellspacing="0" style="background-color:#ffffff;border-radius:12px;overflow:hidden;box-shadow:0 4px 12px rgba(0,0,0,0.03);border:1px solid #e2e8f0;">
                <tr>
                  <td style="background-color:#15803D;padding:36px 40px;text-align:center;">
                    <h1 style="color:#ffffff;margin:0;font-size:28px;letter-spacing:1px;font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;">Agro<span style="color:#F59E0B;">Keep</span></h1>
                    <p style="color:#dcfce7;margin:6px 0 0;font-size:12px;letter-spacing:2px;text-transform:uppercase;">Storage Period Ended</p>
                  </td>
                </tr>
                <tr>
                  <td style="padding:40px;background-color:#ffffff;">
                    <h2 style="color:#1e293b;margin:0 0 16px;font-size:20px;font-weight:700;">Your Booking Is Complete ✅</h2>
                    <p style="color:#475569;font-size:15px;line-height:1.6;margin:0 0 24px;">
                      Hi <strong>${toName}</strong>, your storage period at <strong>${hubName}</strong> has ended as of your scheduled pick-up date. Thank you for storing with AgroKeep!
                    </p>

                    <div style="background-color:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:20px;margin-bottom:24px;">
                      <table width="100%" cellpadding="6" cellspacing="0">
                        <tr>
                          <td style="color:#475569;font-size:14px;font-weight:bold;">Booking ID:</td>
                          <td align="right" style="color:#15803D;font-size:15px;font-weight:bold;font-family:monospace;">${bookingId}</td>
                        </tr>
                        <tr>
                          <td style="color:#475569;font-size:14px;font-weight:bold;">Crop Type:</td>
                          <td align="right" style="color:#1e293b;font-size:14px;">${cropType}</td>
                        </tr>
                        <tr>
                          <td style="color:#475569;font-size:14px;font-weight:bold;">Quantity:</td>
                          <td align="right" style="color:#1e293b;font-size:14px;">${quantity} ${unitType}</td>
                        </tr>
                        <tr>
                          <td style="color:#475569;font-size:14px;font-weight:bold;">Pick-up Date:</td>
                          <td align="right" style="color:#1e293b;font-size:14px;">${formattedPickUp}</td>
                        </tr>
                        <tr>
                          <td style="color:#15803D;font-size:14px;font-weight:bold;">Status:</td>
                          <td align="right" style="color:#15803D;font-size:14px;font-weight:bold;">Completed</td>
                        </tr>
                      </table>
                    </div>

                    <p style="color:#475569;font-size:14px;line-height:1.6;margin:0;">
                      If you haven't collected your produce yet, please contact AgroKeep support and reference your Booking ID above.
                    </p>
                  </td>
                </tr>
                <tr>
                  <td style="background-color:#f8fafc;padding:24px 40px;text-align:center;border-top:1px solid #f1f5f9;">
                    <p style="color:#94a3b8;font-size:12px;margin:0;">&copy; ${new Date().getFullYear()} AgroKeep Ecosystems. All rights reserved.</p>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
        </table>
      </body>
    </html>
  `;

  return sendEmail({
    to,
    toName,
    subject: `Your AgroKeep Booking Is Complete [${bookingId}]`,
    htmlContent,
    textContent: `Hi ${toName}, your storage period at ${hubName} for booking ${bookingId} (${quantity} ${unitType} of ${cropType}) has ended as of ${formattedPickUp}. Thank you for storing with AgroKeep.`,
  });
};

// Escapes text an admin typed freehand before it goes into an HTML email —
// without this, a stray `<` or `&` in their message would break the
// rendered layout for the recipient.
const escapeHtml = (text: string): string =>
  text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");

// Sent from the admin dashboard's "Contact Farmer" modal — subject and body
// are whatever the admin typed or picked from a quick-template dropdown on
// the frontend (this function has no opinion on templates, it just delivers
// the message).
export const sendAdminCustomMessageEmail = async (
  to: string,
  toName: string,
  // e.g. "Booking: AK-0B4C6B" or "Storage Hub: AgroKeep Ibadan Hub" — the
  // caller supplies the full label since it differs by what's being
  // contacted about.
  referenceLabel: string,
  subject: string,
  message: string,
): Promise<boolean> => {
  const safeMessage = escapeHtml(message).replace(/\n/g, "<br>");

  const htmlContent = `
    <!DOCTYPE html>
    <html>
      <head>
        <meta charset="UTF-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1.0"/>
        <title>${escapeHtml(subject)}</title>
      </head>
      <body style="margin:0;padding:0;background-color:#f8fafc;font-family:Arial,sans-serif;">
        <table width="100%" cellpadding="0" cellspacing="0" style="background-color:#f8fafc;padding:40px 0;">
          <tr>
            <td align="center">
              <table width="600" cellpadding="0" cellspacing="0" style="background-color:#ffffff;border-radius:12px;overflow:hidden;box-shadow:0 4px 12px rgba(0,0,0,0.03);border:1px solid #e2e8f0;">
                <tr>
                  <td style="background-color:#15803D;padding:36px 40px;text-align:center;">
                    <h1 style="color:#ffffff;margin:0;font-size:28px;letter-spacing:1px;font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;">Agro<span style="color:#F59E0B;">Keep</span></h1>
                    <p style="color:#dcfce7;margin:6px 0 0;font-size:12px;letter-spacing:2px;text-transform:uppercase;">Message From AgroKeep</p>
                  </td>
                </tr>
                <tr>
                  <td style="padding:40px;background-color:#ffffff;">
                    <p style="color:#475569;font-size:15px;line-height:1.6;margin:0 0 20px;">Hi <strong>${toName}</strong>,</p>
                    <p style="color:#1e293b;font-size:15px;line-height:1.7;margin:0 0 24px;white-space:pre-wrap;">${safeMessage}</p>
                    <p style="color:#94a3b8;font-size:13px;margin:0;">Regarding <span style="font-family:monospace;color:#15803D;">${escapeHtml(referenceLabel)}</span></p>
                  </td>
                </tr>
                <tr>
                  <td style="background-color:#f8fafc;padding:24px 40px;text-align:center;border-top:1px solid #f1f5f9;">
                    <p style="color:#94a3b8;font-size:12px;margin:0;">&copy; ${new Date().getFullYear()} AgroKeep Ecosystems. All rights reserved.</p>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
        </table>
      </body>
    </html>
  `;

  return sendEmail({
    to,
    toName,
    subject,
    htmlContent,
    textContent: `Hi ${toName},\n\n${message}\n\nRegarding ${referenceLabel}`,
  });
};

export const sendPaymentSuccessEmail = async (
  to: string,
  toName: string,
  amount: number,
  reference: string,
  paymentType: "deposit" | "balance" = "deposit",
): Promise<boolean> => {
  const isBalance = paymentType === "balance";
  const htmlContent = `
    <!DOCTYPE html>
    <html>
      <head>
        <meta charset="UTF-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1.0"/>
        <title>Payment Confirmation</title>
      </head>
      <body style="margin:0;padding:0;background-color:#f8fafc;font-family:Arial,sans-serif;">
        <table width="100%" cellpadding="0" cellspacing="0" style="background-color:#f8fafc;padding:40px 0;">
          <tr>
            <td align="center">
              <table width="600" cellpadding="0" cellspacing="0" style="background-color:#ffffff;border-radius:12px;overflow:hidden;box-shadow:0 4px 12px rgba(0,0,0,0.03);border:1px solid #e2e8f0;">
                <tr>
                  <td style="background-color:#15803D;padding:36px 40px;text-align:center;">
                    <h1 style="color:#ffffff;margin:0;font-size:28px;letter-spacing:1px;font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;">Agro<span style="color:#F59E0B;">Keep</span></h1>
                    <p style="color:#dcfce7;margin:6px 0 0;font-size:12px;letter-spacing:2px;text-transform:uppercase;">Payment Confirmation</p>
                  </td>
                </tr>
                <tr>
                  <td style="padding:40px;background-color:#ffffff;">
                    <h2 style="color:#1e293b;margin:0 0 16px;font-size:20px;font-weight:700;">Payment Received! 🎉</h2>
                    <p style="color:#475569;font-size:15px;line-height:1.6;margin:0 0 24px;">
                      ${
                        isBalance
                          ? `Hi <strong>${toName}</strong>, thank you for settling your balance! Your storage booking is now fully paid.`
                          : `Hi <strong>${toName}</strong>, thank you for your deposit! We have successfully processed your payment and confirmed your storage space booking.`
                      }
                    </p>
                    
                    <div style="background-color:#f0fdf4;border:1px solid #bbf7d0;border-radius:8px;padding:20px;margin-bottom:24px;">
                      <table width="100%" cellpadding="6" cellspacing="0">
                        <tr>
                          <td style="color:#166534;font-size:14px;font-weight:bold;">Amount Paid:</td>
                          <td align="right" style="color:#15803D;font-size:16px;font-weight:bold;">₦${amount.toLocaleString()} NGN</td>
                        </tr>
                        <tr>
                          <td style="color:#166534;font-size:14px;font-weight:bold;">Transaction Reference:</td>
                          <td align="right" style="color:#334155;font-size:14px;font-family:monospace;">${reference}</td>
                        </tr>
                        <tr>
                          <td style="color:#166534;font-size:14px;font-weight:bold;">Status:</td>
                          <td align="right" style="color:#15803D;font-size:14px;font-weight:bold;">Successful</td>
                        </tr>
                      </table>
                    </div>

                    <p style="color:#475569;font-size:14px;line-height:1.6;margin:0;">
                      You can log into your AgroKeep dashboard at any time to inspect your booking details, track duration remaining, or manage drop-off dates.
                    </p>
                  </td>
                </tr>
                <tr>
                  <td style="background-color:#f8fafc;padding:24px 40px;text-align:center;border-top:1px solid #f1f5f9;">
                    <p style="color:#94a3b8;font-size:12px;margin:0;">&copy; ${new Date().getFullYear()} AgroKeep Ecosystems. All rights reserved.</p>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
        </table>
      </body>
    </html>
  `;

  return sendEmail({
    to,
    toName,
    subject: `AgroKeep Payment Confirmation [${reference}]`,
    htmlContent,
    textContent: `Hi ${toName}, your payment of ₦${amount.toLocaleString()} NGN (Ref: ${reference}) for your AgroKeep booking was confirmed successfully!`,
  });
};
