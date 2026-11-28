/**
 * BhramanKaro logo — "Route b": the letter b drawn as a journey
 * (origin dot → road → destination ring).
 */

type MarkProps = {
  size?: number;
  className?: string;
  /** Tile colour behind the white route. */
  color?: string;
};

export function LogoMark({ size = 32, className, color = '#EA580C' }: MarkProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      <rect width="100" height="100" rx="26" fill={color} />
      <path
        d="M34 23 V61 A16 16 0 1 0 50 45"
        fill="none"
        stroke="#fff"
        strokeWidth="9"
        strokeLinecap="round"
      />
      <circle cx="34" cy="21" r="7" fill="#fff" />
      <circle cx="50" cy="45" r="7.5" fill="#fff" />
      <circle cx="50" cy="45" r="3" fill={color} />
    </svg>
  );
}

type LogoProps = {
  size?: number;
  className?: string;
  /** Colour of "bhraman"; "karo" uses `accentClassName`. */
  textClassName?: string;
  accentClassName?: string;
};

export default function Logo({
  size = 32,
  className = '',
  textClassName = 'text-stone-900',
  accentClassName = 'text-orange-600',
}: LogoProps) {
  return (
    <span className={`inline-flex items-center gap-2 ${className}`}>
      <LogoMark size={size} />
      <span className={`font-bold tracking-tight leading-none ${textClassName}`}>
        bhraman<span className={accentClassName}>karo</span>
      </span>
    </span>
  );
}
