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
