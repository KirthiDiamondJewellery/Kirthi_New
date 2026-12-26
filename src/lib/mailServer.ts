/** A mail server on this computer is there for a trial. What it hears leaves the computer no further. */
const HERE = /^(localhost|127\.0\.0\.1|::1)$/

/**
 * How the mail server is spoken to. The password and what customers write go over the line in code or not at all: on port
 * 465 from the first word, on any other as soon as the server has answered. A server that cannot do that gets no mail, and
 * the admin says that it was not sent. A server that is slow or gone is given up within seconds.
 */
export const mailServer = (settings: Record<string, string | undefined>) => ({
  host: settings.SMTP_HOST, port: Number(settings.SMTP_PORT || 587), auth: { user: settings.SMTP_USER, pass: settings.SMTP_PASS }, requireTLS: !HERE.test(settings.SMTP_HOST ?? ''),
  connectionTimeout: 10_000, greetingTimeout: 10_000, socketTimeout: 20_000,
})
