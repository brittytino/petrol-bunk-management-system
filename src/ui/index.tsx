import { clsx } from 'clsx';
import { AlertTriangle, ChevronLeft, Loader2, X } from 'lucide-react';
import {
  createContext, useContext, useEffect, useId, useRef, useState,
  type ButtonHTMLAttributes, type ComponentProps, type FormEvent, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes,
} from 'react';
import { Link, type LinkProps } from 'react-router-dom';
import type { ApiError } from '@/lib/api';
import type { OrderStatus } from '@/lib/types';
import { statusLabel } from '@/lib/format';
import { Spot, type SpotName } from '@/art/Spot';

export { clsx as cx };

/* Buttons */

type Variant = 'primary' | 'secondary' | 'danger' | 'ghost' | 'signal';
type Size = 'sm' | 'md' | 'lg';
const variants: Record<Variant, string> = {
  primary: 'bg-cobalt text-white hover:bg-cobalt-dark',
  secondary: 'border border-ink-3/60 bg-white text-ink hover:bg-ground',
  danger: 'bg-bad text-white hover:bg-[#96190f]',
  ghost: 'text-cobalt hover:bg-cobalt-soft',
  signal: 'bg-signal text-ink hover:bg-[#e6a600]',
};
const sizes: Record<Size, string> = { sm: 'h-9 px-3.5 text-[0.9375rem]', md: 'h-11 px-5', lg: 'h-13 px-7 text-lg' };
export const buttonClass = (variant: Variant = 'primary', size: Size = 'md', extra = '') =>
  clsx('inline-flex shrink-0 items-center justify-center gap-2 rounded-full font-semibold whitespace-nowrap transition-[background-color,border-color,transform] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50', variants[variant], sizes[size], extra);

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> { variant?: Variant; size?: Size; busy?: boolean }
export function Button({ variant, size, busy, className, children, disabled, type = 'button', ...rest }: ButtonProps) {
  return (
    <button type={type} className={buttonClass(variant, size, className)} disabled={disabled || busy} {...rest}>
      {busy && <Loader2 className="size-5 animate-spin" aria-hidden />}
      {children}
    </button>
  );
}
export const ButtonLink = ({ variant, size, className, ...rest }: LinkProps & { variant?: Variant; size?: Size }) => (
  <Link className={buttonClass(variant, size, className as string)} {...rest} />
);

/* Form fields */

const FieldContext = createContext<{ id: string; hintId?: string }>({ id: '' });

export function Field({ label, hint, optional, children, className }: { label: string; hint?: ReactNode; optional?: boolean; children: ReactNode; className?: string }) {
  const id = useId();
  const hintId = hint ? `${id}-hint` : undefined;
  return (
    <FieldContext.Provider value={{ id, hintId }}>
      <div className={clsx('min-w-0', className)}>
        <label htmlFor={id} className="mb-1 block text-[0.9375rem] font-medium">
          {label}
          {optional && <span className="font-normal text-ink-3"> (optional)</span>}
        </label>
        {children}
        {hint && <p id={hintId} className="mt-1 text-sm text-ink-2">{hint}</p>}
      </div>
    </FieldContext.Provider>
  );
}

export function Input({ className, ...rest }: InputHTMLAttributes<HTMLInputElement>) {
  const { id, hintId } = useContext(FieldContext);
  return <input id={id || undefined} aria-describedby={hintId} className={clsx('input', className)} {...rest} />;
}

export function Textarea({ className, ...rest }: ComponentProps<'textarea'>) {
  const { id, hintId } = useContext(FieldContext);
  return <textarea id={id || undefined} aria-describedby={hintId} className={clsx('input', className)} {...rest} />;
}

export function Select({ className, children, ...rest }: SelectHTMLAttributes<HTMLSelectElement>) {
  const { id, hintId } = useContext(FieldContext);
  return <select id={id || undefined} aria-describedby={hintId} className={clsx('input', className)} {...rest}>{children}</select>;
}

/**
 * A decimal typed by a person, kept as a scaled integer (paise with scale 100,
 * millilitres with scale 1000). null means empty or not a number.
 */
export function NumberInput({ value, onChange, scale = 1, prefix, suffix, className, ...rest }: Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'prefix'> & {
  value: number | null; onChange: (value: number | null) => void; scale?: number; prefix?: string; suffix?: string;
}) {
  const { id, hintId } = useContext(FieldContext);
  const show = (v: number | null) => (v === null ? '' : String(Number((v / scale).toFixed(3))));
  const [text, setText] = useState(show(value));
  const last = useRef(value);
  // Follow changes from outside (a chip, a reset) without fighting the typing.
  if (value !== last.current) {
    last.current = value;
    setText(show(value));
  }
  const digits = Math.round(Math.log10(scale));
  const edit = (raw: string) => {
    const clean = raw.replace(/,/g, '').trim();
    if (!new RegExp(digits ? `^\\d*(\\.\\d{0,${digits}})?$` : '^\\d*$').test(clean)) return;
    setText(clean);
    const next = clean === '' || clean === '.' ? null : Math.round(Number(clean) * scale);
    last.current = next;
    onChange(next);
  };
  return (
    <div className="relative">
      {prefix && <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-ink-2">{prefix}</span>}
      <input
        id={id || undefined} aria-describedby={hintId} inputMode={digits ? 'decimal' : 'numeric'} autoComplete="off" value={text}
        onChange={(e) => edit(e.target.value)} className={clsx('input num', prefix && 'pl-8', suffix && 'pr-12', className)} {...rest}
      />
      {suffix && <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-ink-2">{suffix}</span>}
    </div>
  );
}
type NumberProps = Omit<ComponentProps<typeof NumberInput>, 'scale' | 'prefix'>;
export const MoneyInput = (props: NumberProps) => <NumberInput scale={100} prefix="₹" {...props} />;
export const QtyInput = ({ suffix = 'L', ...props }: NumberProps) => <NumberInput scale={1000} suffix={suffix} {...props} />;

export function Checkbox({ label, hint, ...rest }: { label: ReactNode; hint?: string } & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className="flex items-start gap-3 py-1">
      <input type="checkbox" className="mt-0.5 size-5 shrink-0 accent-cobalt" {...rest} />
      <span>{label}{hint && <span className="block text-sm text-ink-2">{hint}</span>}</span>
    </label>
  );
}

/** One choice from a few, as large tappable tiles. */
export function Choices<T extends string | number>({ legend, value, onChange, options, columns = 'grid-cols-2 sm:grid-cols-4' }: {
  legend: string; value: T | null; onChange: (value: T) => void; columns?: string;
  options: { value: T; label: ReactNode; detail?: ReactNode; disabled?: boolean; color?: string }[];
}) {
  const name = useId();
  return (
    <fieldset>
      <legend className="mb-1 text-[0.9375rem] font-medium">{legend}</legend>
      <div className={clsx('grid gap-2', columns)}>
        {options.map((o) => (
          <label
            key={o.value}
            className={clsx(
              'relative flex min-h-11 flex-col justify-center overflow-hidden rounded-xl border px-3.5 py-1.5 has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-cobalt',
              o.color && 'pl-5',
              o.disabled ? 'cursor-not-allowed! border-line bg-ground text-ink-3' : value === o.value ? 'border-cobalt bg-cobalt-soft ring-1 ring-cobalt' : 'border-ink-3/60 bg-white hover:bg-ground',
            )}
          >
            <input type="radio" name={name} className="sr-only" checked={value === o.value} disabled={o.disabled} onChange={() => onChange(o.value)} />
            {o.color && <span className="absolute inset-y-0 left-0 w-2" style={{ background: o.color }} aria-hidden />}
            <span className="leading-tight font-semibold">{o.label}</span>
            {o.detail && <span className="text-sm leading-tight text-ink-2">{o.detail}</span>}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export const Form = ({ onSubmit, children, className }: { onSubmit: () => void; children: ReactNode; className?: string }) => (
  <form className={clsx('space-y-4', className)} noValidate={false} onSubmit={(e: FormEvent) => { e.preventDefault(); onSubmit(); }}>{children}</form>
);

/* Layout pieces */

export function PageHeader({ title, back, children, note }: { title: ReactNode; back?: { to: string; label: string }; children?: ReactNode; note?: ReactNode }) {
  return (
    <header className="mb-5">
      {back && <Link to={back.to} className="no-print -ml-1 mb-1 inline-flex min-h-8 items-center gap-0.5 text-[0.9375rem] font-medium text-cobalt hover:underline"><ChevronLeft className="size-5" aria-hidden />{back.label}</Link>}
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
        <div>
          <h1 className="display text-[1.75rem] sm:text-4xl">{title}</h1>
          {note && <p className="mt-1 max-w-2xl text-ink-2">{note}</p>}
        </div>
        {children && <div className="no-print flex flex-wrap gap-2">{children}</div>}
      </div>
    </header>
  );
}

export const Card = ({ title, action, children, className, flush }: { title?: ReactNode; action?: ReactNode; children: ReactNode; className?: string; flush?: boolean }) => (
  <section className={clsx('card min-w-0', className)}>
    {title && (
      <div className="flex min-h-12 items-center justify-between gap-3 border-b border-line px-4 py-2">
        <h2 className="text-lg leading-tight font-semibold">{title}</h2>
        {action && <div className="no-print">{action}</div>}
      </div>
    )}
    <div className={flush ? 'overflow-x-auto' : 'p-4'}>{children}</div>
  </section>
);

export function Tabs<T extends string>({ value, onChange, tabs }: { value: T; onChange: (value: T) => void; tabs: { value: T; label: string }[] }) {
  return (
    <div className="no-print mb-5 flex gap-1 overflow-x-auto border-b border-line" role="tablist">
      {tabs.map((t) => (
        <button
          key={t.value} type="button" role="tab" aria-selected={value === t.value} onClick={() => onChange(t.value)}
          className={clsx('h-11 shrink-0 border-b-3 px-3 font-medium -outline-offset-3', value === t.value ? 'border-cobalt text-ink' : 'border-transparent text-ink-2 hover:text-ink')}
        >
          {t.label}
        </button>
      ))}
    </div>
  );
}

export const Figures = ({ children, className }: { children: ReactNode; className?: string }) => (
  <dl className={clsx('grid gap-x-6 gap-y-1.5', className)}>{children}</dl>
);
export const Figure = ({ label, children, strong }: { label: ReactNode; children: ReactNode; strong?: boolean }) => (
  <div className={clsx('flex items-baseline justify-between gap-4', strong && 'border-t border-line pt-1.5 text-lg font-semibold')}>
    <dt className={strong ? '' : 'text-ink-2'}>{label}</dt>
    <dd className="num text-right">{children}</dd>
  </div>
);

export function Stat({ label, value, detail, to }: { label: string; value: ReactNode; detail?: ReactNode; to?: string }) {
  const body = (
    <>
      <p className="text-[0.9375rem] text-ink-2">{label}</p>
      <p className="display mt-1.5 text-[1.75rem] sm:text-3xl">{value}</p>
      {detail && <p className="mt-1.5 text-sm text-ink-2">{detail}</p>}
    </>
  );
  return to ? <Link to={to} className="card block p-4 hover:border-cobalt">{body}</Link> : <div className="card p-4">{body}</div>;
}

const tones = {
  neutral: 'bg-ground text-ink-2 ring-line', good: 'bg-good-soft text-good ring-good/25', warn: 'bg-warn-soft text-warn ring-warn/25',
  bad: 'bg-bad-soft text-bad ring-bad/25', info: 'bg-cobalt-soft text-cobalt-dark ring-cobalt/25', signal: 'bg-signal text-ink ring-signal',
};
export type Tone = keyof typeof tones;
export const Badge = ({ tone = 'neutral', children }: { tone?: Tone; children: ReactNode }) => (
  <span className={clsx('inline-flex items-center rounded-full px-2.5 py-0.5 text-sm font-medium whitespace-nowrap ring-1 ring-inset', tones[tone])}>{children}</span>
);
const statusTone: Record<OrderStatus, Tone> = { pending: 'warn', accepted: 'info', arrived: 'signal', completed: 'good', rejected: 'bad', cancelled: 'neutral', expired: 'neutral' };
export const StatusBadge = ({ status }: { status: OrderStatus }) => <Badge tone={statusTone[status]}>{statusLabel[status]}</Badge>;

export const Notice = ({ tone = 'warn', children, action }: { tone?: 'warn' | 'bad' | 'info' | 'good'; children: ReactNode; action?: ReactNode }) => (
  <div className={clsx('flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl px-3.5 py-2.5 ring-1 ring-inset', tones[tone])} role={tone === 'bad' ? 'alert' : undefined}>
    {(tone === 'warn' || tone === 'bad') && <AlertTriangle className="size-5 shrink-0" aria-hidden />}
    <div className="min-w-0 flex-1 basis-52 text-ink">{children}</div>
    {action}
  </div>
);

export const Empty = ({ title, children, art = 'road' }: { title: string; children?: ReactNode; art?: SpotName }) => (
  <div className="px-4 py-8 text-center">
    <Spot name={art} className="mx-auto mb-3 h-28 w-auto" />
    <p className="font-semibold">{title}</p>
    {children && <div className="mx-auto mt-1 max-w-sm text-ink-2">{children}</div>}
  </div>
);

export const Loading = () => (
  <div className="flex items-center justify-center gap-2 py-16 text-ink-2" role="status"><Loader2 className="size-5 animate-spin" aria-hidden />Loading</div>
);

/** Shows loading and error states until a query has data. */
export function Load<T>({ query, children }: { query: { data?: T; error: ApiError | null; refetch: () => unknown }; children: (data: T) => ReactNode }) {
  if (query.data !== undefined) return <>{children(query.data)}</>;
  if (query.error) {
    return <Notice tone="bad" action={<Button variant="secondary" size="sm" onClick={() => query.refetch()}>Try again</Button>}>{query.error.message}</Notice>;
  }
  return <Loading />;
}

/** A native modal dialog: focus trap, Escape and inert background come with it. */
export function Dialog({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const dialog = ref.current!;
    if (!dialog.open) dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog
      ref={ref} aria-labelledby={titleId} onCancel={(e) => { e.preventDefault(); onClose(); }}
      className={clsx('mx-auto mt-auto mb-0 max-h-[92dvh] w-full overflow-y-auto rounded-t-3xl bg-white p-0 text-ink sm:my-auto sm:rounded-3xl', wide ? 'max-w-2xl' : 'max-w-lg')}
    >
      <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-line bg-white py-2 pr-2 pl-5">
        <h2 id={titleId} className="text-xl font-semibold">{title}</h2>
        <button type="button" onClick={onClose} aria-label="Close" className="grid size-11 place-items-center rounded-lg text-ink-2 hover:bg-ground"><X className="size-5" aria-hidden /></button>
      </div>
      <div className="p-5">{children}</div>
    </dialog>
  );
}

export function Confirm({ title, children, action, onConfirm, onClose, busy, askReason, danger = true }: {
  title: string; children?: ReactNode; action: string; onConfirm: (reason: string) => void; onClose: () => void; busy?: boolean; askReason?: string; danger?: boolean;
}) {
  const [reason, setReason] = useState('');
  return (
    <Dialog title={title} onClose={onClose}>
      <Form onSubmit={() => onConfirm(reason)}>
        {children && <div>{children}</div>}
        {askReason && <Field label={askReason}><Input value={reason} onChange={(e) => setReason(e.target.value)} required maxLength={200} autoFocus /></Field>}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>Go back</Button>
          <Button type="submit" variant={danger ? 'danger' : 'primary'} busy={busy}>{action}</Button>
        </div>
      </Form>
    </Dialog>
  );
}

/** The same start and end date for everything below it. */
export function DateRange({ from, to, onChange, children }: { from: string; to: string; onChange: (from: string, to: string) => void; children?: ReactNode }) {
  return (
    <div className="no-print mb-4 flex flex-wrap items-end gap-3">
      <Field label="From" className="w-40"><Input type="date" value={from} max={to} onChange={(e) => e.target.value && onChange(e.target.value, to)} /></Field>
      <Field label="To" className="w-40"><Input type="date" value={to} min={from} onChange={(e) => e.target.value && onChange(from, e.target.value)} /></Field>
      {children}
    </div>
  );
}
