import "server-only";
import nodemailer from "nodemailer";
import { getSmtpConfig } from "@/lib/env";

export async function sendEmailOtp(params: {
  to: string;
  code: string;
  purpose: "signup" | "login";
}) {
  const smtp = getSmtpConfig();
  const transporter = nodemailer.createTransport({
    host: smtp.host,
    port: smtp.port,
    secure: smtp.secure,
    auth: {
      user: smtp.user,
      pass: smtp.pass,
    },
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
  });

  const actionLabel = params.purpose === "signup" ? "complete your TrustLend registration" : "sign in to TrustLend";

  await transporter.sendMail({
    from: smtp.from,
    to: params.to,
    subject: `TrustLend verification code: ${params.code}`,
    text: `Your TrustLend email verification code is ${params.code}. Enter this code to ${actionLabel}. It expires in 10 minutes.`,
    html: `<div style="font-family:Arial,sans-serif;max-width:480px;margin:0 auto;padding:24px;border:1px solid #e7eaf0;border-radius:12px;">
      <h2 style="color:#0b3d91;margin:0 0 12px;">TrustLend Email Verification</h2>
      <p style="color:#172033;font-size:14px;line-height:1.5;">Use the 6-digit code below to ${actionLabel}:</p>
      <div style="margin:18px 0;padding:14px;background:#f4f8ff;border-radius:8px;text-align:center;font-size:28px;font-weight:bold;letter-spacing:6px;color:#0b3d91;">${params.code}</div>
      <p style="color:#667085;font-size:12px;">This code expires in 10 minutes. If you did not request it, you can ignore this email.</p>
    </div>`,
  });
}
