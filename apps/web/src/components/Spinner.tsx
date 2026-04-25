interface SpinnerProps {
  size?: 'sm' | 'md' | 'lg';
  variant?: 'light' | 'dark';
  className?: string;
}

export function Spinner({ size = 'md', variant = 'dark', className = '' }: SpinnerProps) {
  return (
    <span
      className={`spinner spinner--${size} spinner--${variant} ${className}`}
      role="status"
      aria-label="Loading"
    />
  );
}
