'use client';

export function PrintMembershipCardButton() {
  return <button type="button" className="profile-form-btn profile-form-btn-primary" onClick={() => window.print()}>Imprimir carteirinha</button>;
}
