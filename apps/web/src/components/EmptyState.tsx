interface EmptyStateProps {
  icon?: string;
  title: string;
  message?: string;
  action?: React.ReactNode;
}

export function EmptyState({ icon = '📭', title, message, action }: EmptyStateProps) {
  return (
    <div className="state-container">
      <div className="state-container__icon">{icon}</div>
      <div className="state-container__title">{title}</div>
      {message && <div className="state-container__message">{message}</div>}
      {action}
    </div>
  );
}
