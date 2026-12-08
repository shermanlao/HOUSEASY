export interface LoadingUIProps {
  /** 'full' = centered 60vh (route loading). 'inline' = compact for sections/forms. */
  variant?: 'full' | 'inline';
  /** Custom text. Default: 載入中... */
  text?: string;
}

export function LoadingUI({
  variant = 'full',
  text = '載入中...',
}: LoadingUIProps) {
  if (variant === 'inline') {
    return (
      <div style={{ padding: '1rem' }}>
        <p style={{ color: 'var(--muted)', margin: 0 }}>{text}</p>
      </div>
    );
  }

  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        minHeight: '60vh',
        width: '100%',
      }}
    >
      <p style={{ color: 'var(--muted)', fontSize: '1.5rem', margin: 0 }}>{text}</p>
    </div>
  );
}
