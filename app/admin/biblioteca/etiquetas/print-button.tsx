'use client';

export function PrintLabelsButton() {
  return <button type="button" className="profile-form-btn profile-form-btn-primary library-label-print-button" onClick={() => window.print()}>Imprimir etiquetas</button>;
}
