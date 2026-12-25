'use client';

export function PrintReportButton() {
  return <button type="button" className="profile-form-btn profile-form-btn-primary library-report-print-actions" onClick={() => window.print()}>Imprimir ou salvar em PDF</button>;
}
