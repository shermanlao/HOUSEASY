export interface ErrorMessageProps {
  message: string;
  /** Optional. Default uses standard form error spacing. */
  style?: React.CSSProperties;
}

export function ErrorMessage({ message, style }: ErrorMessageProps) {
  return (
    <div
      style={{
        padding: '0.5rem',
        marginBottom: '1rem',
        background: '#fef2f2',
        color: 'var(--error)',
        borderRadius: '6px',
        ...style,
      }}
    >
      {message}
    </div>
  );
}
