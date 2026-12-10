import { Search } from 'lucide-react';

export const Field = ({ label, htmlFor, errorId, hint, error, required, children, className = '' }) => (
  <div className={className}>
    {label && (
      <label htmlFor={htmlFor} className="label">
        {label} {required && <span className="text-rose-500">*</span>}
      </label>
    )}
    {children}
    {hint && !error && <p className="mt-1.5 text-[11.5px] text-ink-500">{hint}</p>}
    {error && <p id={errorId} className="mt-1.5 text-[11.5px] font-medium text-rose-500">{error}</p>}
  </div>
);

export const Input = ({ error, className = '', ...props }) => (
  <input className={`field ${error ? 'field-error' : ''} ${className}`} {...props} />
);

export const SearchInput = ({ className = 'mb-4 max-w-md', ...props }) => (
  <div className={`relative ${className}`}>
    <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400" />
    <Input className="pl-10" {...props} />
  </div>
);

export const Textarea = ({ error, className = '', rows = 3, ...props }) => (
  <textarea rows={rows} className={`field resize-y ${error ? 'field-error' : ''} ${className}`} {...props} />
);

export const Select = ({ error, className = '', children, ...props }) => (
  <select className={`field cursor-pointer ${error ? 'field-error' : ''} ${className}`} {...props}>
    {children}
  </select>
);
