'use client';

export function ConfirmSubmitButton({ className, children, message }: { className: string; children: React.ReactNode; message: string }) {
  return <button type="submit" className={className} onClick={(event) => {
    if (!window.confirm(message)) event.preventDefault();
  }}>{children}</button>;
}
