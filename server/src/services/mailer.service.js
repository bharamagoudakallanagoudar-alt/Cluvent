import nodemailer from "nodemailer";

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
 * In non-production only, prints dev fallback link with explicit [DEV ONLY] label.
 */
export async function sendMail({ to, subject, text, devLogLink = null }) {
  const isProd = process.env.NODE_ENV === "production";

  if (customTestTransport) {
    try {
      const cfg = getSmtpConfig();
      const from = cfg.from || "no-reply@example.test";
      await customTestTransport.sendMail({ from, to, subject, text });
      return { delivered: true };
    } catch {
      if (!isProd && devLogLink) {
        console.info(`[DEV ONLY] Mailer fallback reset link: ${devLogLink}`);
      } else {
        console.error("[MAILER ERROR] Failed to deliver email notification.");
      }
      return { delivered: false };
    }
  }

  const cfg = getSmtpConfig();
  if (!cfg.configured) {
    if (!isProd && devLogLink) {
      console.info(`[DEV ONLY] SMTP not configured. Password reset link: ${devLogLink}`);
    } else if (isProd) {
      console.error("[MAILER ERROR] Email transport is not configured.");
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
  } catch {
    if (!isProd && devLogLink) {
      console.info(`[DEV ONLY] Mailer send failed. Password reset link: ${devLogLink}`);
    } else {
      console.error("[MAILER ERROR] Failed to deliver email notification.");
    }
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
