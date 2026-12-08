export interface SuccessMessageProps {
  message: string;
  /** Optional. Default uses standard form spacing. */
  style?: React.CSSProperties;
}

export function SuccessMessage({ message, style }: SuccessMessageProps) {
  return (
    <div
      style={{
        padding: '0.5rem',
        marginBottom: '1rem',
        background: '#f0fdf4',
        color: 'var(--success)',
        borderRadius: '6px',
        ...style,
      }}
    >
      {message}
    </div>
  );
}
