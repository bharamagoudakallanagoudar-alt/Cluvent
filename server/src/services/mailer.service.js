import nodemailer from "nodemailer";
import { logServerError } from "../utils/logServerError.js";

let customTestTransport = null;

/**
 * Registers a mock transport for automated tests so real SMTP emails are never sent.
 * Pass null to restore default env-driven nodemailer behavior.
 */
export function setMailerTransportForTests(transport) {
  customTestTransport = transport || null;
}

function getSmtpConfig() {
  const host = typeof process.env.SMTP_HOST === "string" ? process.env.SMTP_HOST.trim() : "";
  const rawPort = process.env.SMTP_PORT;
  const port = rawPort ? Number(rawPort) : 587;
  const user = typeof process.env.SMTP_USER === "string" ? process.env.SMTP_USER.trim() : "";
  const pass = typeof process.env.SMTP_PASS === "string" ? process.env.SMTP_PASS : "";
  const from =
    typeof process.env.MAIL_FROM === "string" && process.env.MAIL_FROM.trim()
      ? process.env.MAIL_FROM.trim()
      : user;

  const configured = Boolean(host && !Number.isNaN(port) && port > 0 && user && pass && from);
  return {
    configured,
    host,
    port,
    secure: port === 465,
    user,
    pass,
    from,
  };
}

/**
 * Sends a transactional email using env SMTP settings or test transport.
 * Never throws: mailer failures log safely and allow neutral API responses.
 * Reset links and recipient addresses are never written to logs.
 */
export async function sendMail({ to, subject, text }) {
  const isProd = process.env.NODE_ENV === "production";

  if (customTestTransport) {
    try {
      const cfg = getSmtpConfig();
      const from = cfg.from || "no-reply@example.test";
      await customTestTransport.sendMail({ from, to, subject, text });
      return { delivered: true };
    } catch (error) {
      logServerError("mailer.sendMail", error);
      return { delivered: false };
    }
  }

  const cfg = getSmtpConfig();
  if (!cfg.configured) {
    if (isProd) {
      logServerError("mailer.sendMail", new Error("Email transport is not configured."));
    }
    return { delivered: false };
  }

  try {
    const transport = nodemailer.createTransport({
      host: cfg.host,
      port: cfg.port,
      secure: cfg.secure,
      auth: {
        user: cfg.user,
        pass: cfg.pass,
      },
    });
    await transport.sendMail({
      from: cfg.from,
      to,
      subject,
      text,
    });
    return { delivered: true };
  } catch (error) {
    logServerError("mailer.sendMail", error);
    return { delivered: false };
  }
}

/**
 * Sends password reset link email containing only link, expiry time, and ignore notice.
 */
export async function sendPasswordResetEmail({ to, resetLink, ttlMinutes }) {
  const text = [
    "Use the link below to reset your Cluvent password:",
    "",
    resetLink,
    "",
    `This link expires in ${ttlMinutes} minutes.`,
    "If this was not you, ignore this email.",
  ].join("\n");

  return sendMail({
    to,
    subject: "Cluvent Password Reset",
    text,
    devLogLink: resetLink,
  });
}

/**
 * Sends best-effort password changed confirmation email (no secrets/tokens).
 */
export async function sendPasswordChangedEmail({ to }) {
  const text = [
    "Your Cluvent password was changed.",
    "If you did not perform this change, contact your administrator immediately.",
  ].join("\n");

  return sendMail({
    to,
    subject: "Your Cluvent password was changed",
    text,
    devLogLink: null,
  });
}
