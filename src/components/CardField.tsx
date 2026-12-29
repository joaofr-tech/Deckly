import type { ComponentProps } from 'react';

interface CardFieldProps extends Omit<ComponentProps<'textarea'>, 'value' | 'onChange'> {
  value: string;
  onChange: (value: string) => void;
}

/** A field that looks like the text of a card: in the middle, and as tall as what is written in it. */
export default function CardField({ value, onChange, className = '', ...field }: CardFieldProps) {
  return (
    <div className={`w-full grid grid-cols-1 text-center ${className}`}>
      {/* The same text, invisible, gives the field its height. The space at the end keeps a new line open. */}
      <span aria-hidden="true" className="[grid-area:1/1] invisible whitespace-pre-wrap [text-wrap:wrap] break-words">
        {value || field.placeholder}{' '}
      </span>
      <textarea
        rows={1}
        value={value}
        onChange={e => onChange(e.target.value)}
        className="[grid-area:1/1] w-full resize-none overflow-hidden bg-transparent text-center [text-wrap:wrap] break-words placeholder:text-muted placeholder:opacity-100 focus:outline-none"
        {...field}
      />
    </div>
  );
}
