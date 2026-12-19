import React, {useEffect, useState} from 'react';

interface NumericInputProps {
  value: number | '' | null | undefined;
  onChange: (next: number | null) => void;
  min?: number;
  max?: number;
  step?: number;
  integer?: boolean;
  allowEmpty?: boolean;
  fallback?: number;
  placeholder?: string;
  className?: string;
  'aria-label'?: string;
  id?: string;
}

/**
 * Controlled numeric input that allows free typing, selecting, and clearing
 * without injecting stuck fallback digits (e.g. "1") mid-edit. Values are
 * clamped to [min, max] cleanly on blur while still emitting valid live updates.
 */
export const NumericInput: React.FC<NumericInputProps> = ({
  value,
  onChange,
  min = 1,
  max = Number.MAX_SAFE_INTEGER,
  step = 1,
  integer = true,
  allowEmpty = false,
  fallback,
  placeholder,
  className,
  'aria-label': ariaLabel,
  id,
}) => {
  const formatPropValue = (v: number | '' | null | undefined): string =>
    v === '' || v === null || v === undefined || Number.isNaN(v) ? '' : String(v);

  const [draft, setDraft] = useState<string>(() => formatPropValue(value));
  const [isFocused, setIsFocused] = useState(false);

  useEffect(() => {
    if (!isFocused) {
      setDraft(formatPropValue(value));
    }
  }, [value, isFocused]);

  const parseAndNormalize = (num: number): number => {
    const clamped = Math.min(max, Math.max(min, num));
    return integer ? Math.round(clamped) : Number(clamped.toFixed(2));
  };

  return (
    <input
      id={id}
      type="number"
      inputMode={integer ? 'numeric' : 'decimal'}
      min={min}
      max={max}
      step={step}
      placeholder={placeholder}
      aria-label={ariaLabel}
      value={draft}
      onFocus={() => setIsFocused(true)}
      onWheel={(e) => e.currentTarget.blur()}
      onChange={(e) => {
        const raw = e.target.value;
        setDraft(raw);

        if (raw.trim() === '') {
          if (allowEmpty) {
            onChange(null);
          }
          return;
        }

        const parsed = Number(raw);
        if (!Number.isFinite(parsed)) return;

        if (parsed >= min && parsed <= max) {
          onChange(integer ? Math.round(parsed) : parsed);
        }
      }}
      onBlur={() => {
        setIsFocused(false);
        const trimmed = draft.trim();
        if (trimmed === '') {
          if (allowEmpty) {
            setDraft('');
            onChange(null);
            return;
          }
          const resolved = parseAndNormalize(fallback ?? min);
          setDraft(String(resolved));
          onChange(resolved);
          return;
        }

        const parsed = Number(trimmed);
        if (!Number.isFinite(parsed)) {
          const resolved = allowEmpty ? null : parseAndNormalize(fallback ?? min);
          setDraft(resolved === null ? '' : String(resolved));
          onChange(resolved);
          return;
        }

        const normalized = parseAndNormalize(parsed);
        setDraft(String(normalized));
        onChange(normalized);
      }}
      className={className}
    />
  );
};
