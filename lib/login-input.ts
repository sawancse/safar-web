const LOCAL_DIGITS = 10;
const ascii = (s: string) => s.replace(/[\u0966-\u096F]/g, d => String(d.charCodeAt(0) - 0x0966));

/**
 * Cleans what is typed, pasted or filled in by the phone in the "Phone number or email" box.
 * "+91 98765 43210", "098765 43210" and "98765-43210" all become 9876543210; a known country code
 * is moved to the country picker. Anything with a letter or @ is treated as an email.
 */
export function cleanLoginInput(raw: string, countryCode: string, codes: string[]): { value: string; countryCode: string } {
  const text = ascii(raw).replace(/[\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g, '').trim();
  if (/[^\d\s()+.\-\u2010-\u2015]/.test(text)) return { value: text, countryCode };   // email

  let digits = text.replace(/\D/g, '');
  if (text.startsWith('+')) {
    const code = codes.find(c => digits.startsWith(c.slice(1)));
    if (!code) return { value: `+${digits}`, countryCode };                            // still typing the code
    countryCode = code;
    digits = digits.slice(code.length - 1);
  } else if (countryCode === '+91' && digits.length === 12 && digits.startsWith('91')) {
    digits = digits.slice(2);
  }
  if (countryCode === '+91') digits = digits.replace(/^0+/, '');
  return { value: digits.slice(0, LOCAL_DIGITS), countryCode };
}

/** Why Continue is off, or '' when the number or email can be used. */
export function loginInputProblem(value: string, countryCode: string): string {
  if (!value || value.includes('@')) return '';
  if (!/^\d+$/.test(value)) return 'Enter your mobile number, or an email address with @';
  if (countryCode !== '+91') return value.length < 8 ? 'This phone number is too short' : '';
  if (!/^[6-9]/.test(value)) return 'Indian mobile numbers must start with 6, 7, 8, or 9';
  return value.length < LOCAL_DIGITS ? `Phone must be 10 digits (${LOCAL_DIGITS - value.length} more)` : '';
}
