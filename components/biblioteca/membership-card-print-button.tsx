'use client';

export function MembershipCardPrintButton({ label = 'Imprimir carteirinha' }: { label?: string } = {}) {
  return <button type="button" className="profile-form-btn profile-form-btn-primary" onClick={() => window.print()}>{label}</button>;
}
