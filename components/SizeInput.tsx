'use client';

import { useEffect, useState } from 'react';
import { maxQty, type PriceUnit } from '@/lib/price-unit';

/**
 * Approximate size for a per-sq-ft / per-running-ft item. Keeps the text the customer
 * is typing (so clearing the box to type "120" works) and only reports whole numbers
 * from 1 to the unit's max.
 */
export default function SizeInput({ value, unit, onChange, label, className = '' }: {
  value: number;
  unit: PriceUnit;
  onChange: (n: number) => void;
  label: string;
  className?: string;
}) {
  const [text, setText] = useState(String(value));
  useEffect(() => { if (Number(text) !== value) setText(String(value)); /* eslint-disable-next-line */ }, [value]);
  const max = maxQty(unit);
  return (
    <input
      type="number" inputMode="numeric" min={1} max={max} step={1}
      aria-label={label}
      value={text}
      onChange={e => {
        setText(e.target.value);
        const n = Math.floor(Number(e.target.value));
        if (Number.isFinite(n) && n >= 1) onChange(Math.min(n, max));
      }}
      onBlur={() => setText(String(value))}
      className={`w-20 rounded-lg border border-orange-300 bg-white px-2 py-1 text-sm text-gray-900 ${className}`}
    />
  );
}
