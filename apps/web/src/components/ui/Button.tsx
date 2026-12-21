import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { cn } from '../../lib/cn.js';

type Variant = 'filled' | 'tinted' | 'glass' | 'plain' | 'destructive';
type Size = 'regular' | 'large';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  loading?: boolean;
  icon?: ReactNode;
  block?: boolean;
  /** `pill` is fully rounded, for the action rows that sit beside chips and the tab bar. */
  shape?: 'rounded' | 'pill';
}

const variants: Record<Variant, string> = {
  filled:
    'bg-tint-fill text-tint-contrast font-semibold hover:bg-[color-mix(in_srgb,var(--tint-fill)_92%,var(--label))] shadow-[0_6px_16px_color-mix(in_srgb,var(--tint)_30%,transparent)]',
  tinted:
    'bg-[color-mix(in_srgb,var(--tint)_12%,transparent)] text-tint font-semibold hover:bg-[color-mix(in_srgb,var(--tint)_16%,transparent)]',
  glass: 'glass text-label font-semibold shadow-none hover:bg-glass-strong',
  plain: 'text-tint hover:bg-fill-secondary',
  destructive: 'text-destructive hover:bg-fill-secondary',
};

/** Disabled buttons turn grey instead of see-through; text-only variants keep no background. */
const disabledClass: Record<Variant, string> = {
  filled: 'bg-fill text-label-tertiary font-semibold',
  tinted: 'bg-fill text-label-tertiary font-semibold',
  glass: 'bg-fill text-label-tertiary font-semibold',
  plain: 'text-label-tertiary',
  destructive: 'text-label-tertiary',
};

export function Button({
  variant = 'plain',
  size = 'regular',
  loading = false,
  icon,
  block = false,
  shape = 'rounded',
  className,
  children,
  disabled,
  type = 'button',
  onClick,
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      // While loading the button keeps focus (native disabled would drop it to <body>) and ignores presses.
      disabled={disabled}
      aria-disabled={loading || undefined}
      aria-busy={loading || undefined}
      onClick={loading ? (e) => e.preventDefault() : onClick}
      className={cn(
        'hit-target pressable inline-flex items-center justify-center gap-1.5 px-4 text-body [--press-scale:0.96] [&>svg]:shrink-0',
        shape === 'pill' ? 'rounded-full' : size === 'large' ? 'rounded-2xl' : 'rounded-xl',
        size === 'large' && 'min-h-12 py-2 text-headline px-5',
        // An icon's ink sits inside its box, so its side needs less padding.
        Boolean((icon || loading) && children) && (size === 'large' ? 'pl-4' : 'pl-3'),
        disabled ? disabledClass[variant] : variants[variant],
        block && 'w-full',
        className,
      )}
      {...rest}
    >
      {loading ? <Spinner /> : icon}
      {children}
    </button>
  );
}

export function Spinner({ className }: { className?: string }) {
  return (
    <span
      role="status"
      aria-label="Loading"
      className={cn(
        'inline-block size-5 animate-spin rounded-full border-2 border-current border-r-transparent opacity-70',
        className,
      )}
    />
  );
}
