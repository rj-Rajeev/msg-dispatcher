/**
 * Normalizes user-entered phone numbers toward E.164 for Twilio.
 * Prefer storing numbers already in E.164 (+countrycode...).
 */
export function normalizePhoneToE164(phone: string): string {
  const trimmed = phone.trim().replace(/^whatsapp:/i, "");
  if (!trimmed) return trimmed;
  if (trimmed.startsWith("+")) {
    const digits = trimmed.slice(1).replace(/\D/g, "");
    return digits ? `+${digits}` : trimmed;
  }
  const digits = trimmed.replace(/\D/g, "");
  if (!digits) return trimmed;
  if (digits.length === 10) {
    return `+91${digits}`;
  }
  return `+${digits}`;
}
