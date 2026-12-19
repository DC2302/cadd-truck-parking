/**
 * Who outbound mail comes from.
 *
 * Resend's shared sandbox sender (onboarding@resend.dev) can only deliver to
 * the Resend account owner's own address -- everything else is refused with a
 * 403. Once caddtruckparking.com is verified at resend.com/domains, set
 * MAIL_FROM to an address on it and every send path follows, with no redeploy
 * of logic.
 */
export function mailFrom(): string {
  return process.env.MAIL_FROM || "CADD Truck Parking <onboarding@resend.dev>";
}

/**
 * Where a reply should land.
 *
 * caddtruckparking.com has no MX records, so mail sent back to the From
 * address disappears. Without this, a driver answering a booking
 * confirmation or an arrival packet is talking to nobody.
 */
export function replyTo(): string | undefined {
  const explicit = process.env.REPLY_TO;
  if (explicit) return explicit;
  // Fall back to the first owner address, which is a real monitored inbox.
  const owner = (process.env.OWNER_EMAIL || "").split(",")[0].trim();
  return owner || undefined;
}
