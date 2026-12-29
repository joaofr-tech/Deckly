import type { ComponentProps } from 'react';

interface ButtonProps extends ComponentProps<'button'> {
  look?: 'main' | 'plain' | 'danger';
}

const LOOK = {
  main: 'bg-accent hover:bg-accent-hover text-white shadow-sm',
  plain: 'bg-surface border border-line hover:border-line-strong text-ink shadow-sm',
  danger: 'bg-danger hover:opacity-90 text-white shadow-sm',
};

/** The large buttons. The size comes from where they are used. */
export default function Button({ look = 'plain', className = '', ...props }: ButtonProps) {
  return (
    <button
      type="button"
      className={`inline-flex items-center justify-center gap-2 rounded-lg text-sm font-medium active:scale-[0.98] transition disabled:opacity-40 disabled:pointer-events-none ${LOOK[look]} ${className}`}
      {...props}
    />
  );
}
