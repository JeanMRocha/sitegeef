'use client';

export function PrintLoanReceiptButton() {
  return <button className="profile-form-btn profile-form-btn-primary library-receipt-print-actions" onClick={() => window.print()} type="button">Imprimir ou salvar em PDF</button>;
}
