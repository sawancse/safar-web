/**
 * How the two sides of a booking reach each other. The server decides: it only sends a phone or
 * email once the booking is paid, so when there is none this explains why instead.
 */
export default function ContactCard({ phone, email, closed, viewer, bare }: {
  phone?: string | null;
  email?: string | null;
  /** Finished or cancelled: contact won't open (again). */
  closed?: boolean;
  viewer: 'customer' | 'vendor' | 'host';
  /** One line of text, for lists. */
  bare?: boolean;
}) {
  if (!phone && !email) {
    const why = closed
      ? 'Contact details are closed for this booking.'
      : viewer === 'customer'
        ? 'Phone number opens after you pay the advance.'
        : viewer === 'vendor'
          ? "Customer's contact opens when the advance is paid."
          : "Guest's contact opens when the booking is confirmed.";
    return <p className="text-xs text-gray-500 mt-1">🔒 {why}</p>;
  }
  const digits = (phone ?? '').replace(/\D/g, '').replace(/^0+/, '');
  const wa = digits.length === 10 ? `91${digits}` : digits;
  if (bare) {
    return phone ? <a href={`tel:${phone}`} className="text-xs text-orange-600 hover:underline">📞 {phone}</a> : null;
  }
  return (
    <div className="mt-1 space-y-1">
      {phone && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <a href={`tel:${phone}`} className="text-sm text-orange-600 font-semibold hover:underline">📞 {phone}</a>
          <a href={`https://wa.me/${wa}`} target="_blank" rel="noopener noreferrer"
             className="text-xs text-green-600 hover:underline">💬 Chat on WhatsApp</a>
        </div>
      )}
      {email && <a href={`mailto:${email}`} className="block text-xs text-gray-600 truncate hover:underline">✉️ {email}</a>}
    </div>
  );
}
