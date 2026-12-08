import nodemailer, { type Transporter } from 'nodemailer';

export type MailConfig = { host: string; port: number; user?: string; pass?: string; to: string; from: string };

/** SMTP settings from the environment, or null when the contact form is not set up here. */
export function mailConfig(env: NodeJS.ProcessEnv = process.env): MailConfig | null {
  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, CONTACT_TO, CONTACT_FROM } = env;
  if (!SMTP_HOST || !CONTACT_TO || !CONTACT_FROM) return null;
  const port = Number(SMTP_PORT || 587);
  if (!Number.isInteger(port) || port <= 0) return null;
  return { host: SMTP_HOST, port, user: SMTP_USER || undefined, pass: SMTP_PASS || undefined, to: CONTACT_TO, from: CONTACT_FROM };
}

let transporter: Transporter | undefined;

/** One reused SMTP transport per instance. Port 465 uses TLS from the start; others upgrade with STARTTLS. */
function getTransporter(config: MailConfig) {
  transporter ??= nodemailer.createTransport({
    host: config.host,
    port: config.port,
    secure: config.port === 465,
    requireTLS: config.port !== 465,
    auth: config.user ? { user: config.user, pass: config.pass } : undefined,
    connectionTimeout: 10_000,
    socketTimeout: 15_000,
  });
  return transporter;
}

export type ContactMessage = { name: string; email: string; phone?: string; message: string };

/** Sends a contact-form message as plain text, with the visitor's address as Reply-To. */
export async function sendContactMail(config: MailConfig, msg: ContactMessage) {
  const lines = [`Όνομα: ${msg.name}`, `Email: ${msg.email}`];
  if (msg.phone) lines.push(`Τηλέφωνο: ${msg.phone}`);
  lines.push('', msg.message);
  await getTransporter(config).sendMail({
    from: config.from,
    to: config.to,
    replyTo: { name: msg.name, address: msg.email },
    subject: `Μήνυμα από την ιστοσελίδα: ${msg.name}`,
    text: lines.join('\n'),
  });
}
