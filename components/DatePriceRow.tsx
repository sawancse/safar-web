import { formatPaise } from '@/lib/utils';

/** The weekend or muhurat extra in a price summary; nothing on an ordinary day. */
export default function DatePriceRow({ price }: { price: { dateCharge: number; dateReason: string; dateRate: number } }) {
  if (price.dateCharge <= 0) return null;
  return (
    <div className="flex justify-between text-gray-500">
      <span>{price.dateReason} price (+{price.dateRate / 100}%)</span>
      <span>+ {formatPaise(price.dateCharge)}</span>
    </div>
  );
}
