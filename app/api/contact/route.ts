
import { NextRequest, NextResponse } from "next/server";
import nodemailer from "nodemailer";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Body = {
  name?: string;
  email?: string;
  message?: string;
};

function escapeHtml(value: string): string {
  return String(value || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function getEmailConfig() {
  const user = process.env.SMTP_USER?.trim();
  const pass = process.env.SMTP_PASS?.replace(/\s/g, "");
  const host = process.env.SMTP_HOST?.trim() || "smtp.gmail.com";
  const port = Number(process.env.SMTP_PORT || 465);

  const ownerEmail =
    process.env.CONTACT_EMAIL?.trim() ||
    process.env.OWNER_EMAIL?.trim();

  if (!user || !pass || !ownerEmail) {
    throw new Error(
      "Missing SMTP_USER, SMTP_PASS or CONTACT_EMAIL/OWNER_EMAIL."
    );
  }

  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("Invalid SMTP_PORT.");
  }

  const from =
    process.env.SMTP_FROM?.trim() ||
    `"Deepak Khira Enterprises" <${user}>`;

  return { user, pass, host, port, ownerEmail, from };
}

function createTransporter() {
  const config = getEmailConfig();

  const transporter = nodemailer.createTransport({
    host: config.host,
    port: config.port,
    secure: config.port === 465,
    auth: {
      user: config.user,
      pass: config.pass,
    },
    connectionTimeout: 15000,
    greetingTimeout: 15000,
    socketTimeout: 20000,
  });

  return { transporter, config };
}

function createOwnerHtml(
  name: string,
  email: string,
  message: string
) {
  return `
  <div style="font-family:Arial,sans-serif;color:#0f172a;padding:28px;max-width:780px;margin:auto;background:#fff;">
    <h2 style="color:#0b5394;">📬 New Contact Form Submission</h2>
    <p><strong>Name:</strong> ${escapeHtml(name)}</p>
    <p><strong>Email:</strong> ${escapeHtml(email)}</p>
    <div style="padding:18px;background:#f1f5f9;border-left:5px solid #1e88e5;">
      <strong>Message</strong>
      <p>${escapeHtml(message).replace(/\n/g, "<br/>")}</p>
    </div>
    <p style="color:#64748b;font-size:13px;">
      Received on: ${new Date().toLocaleString("en-IN", {
        timeZone: "Asia/Kolkata",
      })}
    </p>
  </div>`;
}

function createAutoReplyHtml(
  name: string,
  message: string,
  whatsappUrl: string,
  phone: string
) {
  return `
  <div style="font-family:Arial,sans-serif;color:#0f172a;padding:28px;max-width:760px;margin:auto;background:#fff;border-radius:16px;">
    <div style="text-align:center;padding:28px 0;background:#0b5394;color:#fff;">
      <img
        src="https://res.cloudinary.com/dy5s3zplq/image/upload/v1765540082/mkiavgnlcnfqzvfglyne.png"
        width="120"
        alt="Deepak Khira Enterprises"
        style="border-radius:30px;display:block;margin:0 auto 12px;"
      />
      <h1>Thank You for Reaching Out</h1>
      <p>Deepak Khira Enterprises</p>
    </div>

    <div style="padding:26px;">
      <p>Hello <strong>${escapeHtml(name)}</strong>,</p>

      <p>
        We have received your message successfully.
        Our support team will respond within
        <strong>12–24 hours</strong>.
      </p>

      <div style="padding:18px;background:#f8fafc;border-left:5px solid #0b5394;">
        <strong>Your Message</strong>
        <p>${escapeHtml(message).replace(/\n/g, "<br/>")}</p>
      </div>

      <p>
        For urgent support:
        <a href="tel:${phone}">${phone}</a>
      </p>

      <p>
        <a href="${whatsappUrl}">WhatsApp Support</a> |
        <a href="https://instagram.com/deepakkhiraofficial/">Instagram</a> |
        <a href="https://facebook.com/deepakkhiraofficial/">Facebook</a>
      </p>

      <p style="font-size:12px;text-align:center;">
        This is an automated confirmation email. Please do not reply.
      </p>

      <p style="font-size:12px;text-align:center;">
        © ${new Date().getFullYear()} Deepak Khira Enterprises — All Rights Reserved.
      </p>
    </div>
  </div>`;
}

export async function POST(req: NextRequest) {
  try {
    let body: Body;

    try {
      const parsed: unknown = await req.json();

      if (!parsed || typeof parsed !== "object") {
        return NextResponse.json(
          { success: false, error: "Invalid request body." },
          { status: 400 }
        );
      }

      body = parsed as Body;
    } catch {
      return NextResponse.json(
        { success: false, error: "Invalid request body." },
        { status: 400 }
      );
    }

    const name =
      typeof body.name === "string" ? body.name.trim() : "";

    const email =
      typeof body.email === "string" ? body.email.trim() : "";

    const message =
      typeof body.message === "string" ? body.message.trim() : "";

    if (name.length < 2 || name.length > 100) {
      return NextResponse.json(
        { success: false, error: "Please enter a valid name." },
        { status: 400 }
      );
    }

    if (
      email.length > 254 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
    ) {
      return NextResponse.json(
        { success: false, error: "Invalid email." },
        { status: 400 }
      );
    }

    if (message.length < 5 || message.length > 5000) {
      return NextResponse.json(
        {
          success: false,
          error: "Message must be between 5 and 5000 characters.",
        },
        { status: 400 }
      );
    }

    const { transporter, config } = createTransporter();

    const safeName = name.replace(/[\r\n]+/g, " ").slice(0, 100);

    // 1. Send notification to business owner.
    await transporter.sendMail({
      from: config.from,
      replyTo: {
        name: safeName,
        address: email,
      },
      to: config.ownerEmail,
      subject: `New message from ${safeName}`,
      html: createOwnerHtml(name, email, message),
    });

    // 2. Send confirmation to customer.
    // Owner notification remains successful even if auto-reply fails.
    const rawPhone = process.env.OWNER_WHATSAPP || "";
    const phone = rawPhone.replace(/\D/g, "");
    const whatsappUrl = phone
      ? `https://wa.me/${phone}`
      : "https://wa.me/";

    let autoReplySent = true;

    try {
      await transporter.sendMail({
        from: config.from,
        to: email,
        subject: "Thank You for Contacting Us",
        html: createAutoReplyHtml(
          name,
          message,
          whatsappUrl,
          rawPhone
        ),
      });
    } catch (error) {
      autoReplySent = false;
      console.error("[CONTACT API] Auto-reply failed:", error);
    }

    return NextResponse.json({
      success: true,
      message: "Your message has been received successfully.",
      autoReplySent,
    });
  } catch (error: unknown) {
    console.error("[CONTACT API] Email delivery failed:", error);

    return NextResponse.json(
      {
        success: false,
        error: "We could not send your message right now. Please try again later.",
      },
      { status: 500 }
    );
  }
}
