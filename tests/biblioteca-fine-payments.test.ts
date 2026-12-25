import { describe, expect, it } from 'vitest';
import { summarizeLibraryFinePayments } from '@/lib/biblioteca/fine-payments';

describe('saldo de multas da Biblioteca', () => {
  it('calcula saldo aberto após pagamentos parciais', () => {
    expect(summarizeLibraryFinePayments('5.00', [{ valor: '1.15' }, { valor: '0.35' }]))
      .toEqual({ paid: 1.5, balance: 3.5 });
  });

  it('mantém centavos exatos em várias parcelas', () => {
    expect(summarizeLibraryFinePayments(5, [{ valor: 1.15 }, { valor: 2.35 }]))
      .toEqual({ paid: 3.5, balance: 1.5 });
  });

  it('não apresenta saldo negativo se os dados históricos excederem o total', () => {
    expect(summarizeLibraryFinePayments(2, [{ valor: 3 }]))
      .toEqual({ paid: 3, balance: 0 });
  });
});
