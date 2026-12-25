'use client';

export function ConfirmSubmitButton({ className, children, message, style }: { className: string; children: React.ReactNode; message: string; style?: React.CSSProperties }) {
  return <button type="submit" className={className} style={style} onClick={(event) => {
    if (!window.confirm(message)) event.preventDefault();
  }}>{children}</button>;
}
