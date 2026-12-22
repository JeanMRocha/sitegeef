import { beforeEach, describe, expect, it, vi } from 'vitest';

const { requireModuleAccess, createClient, revalidatePath } = vi.hoisted(() => ({
  requireModuleAccess: vi.fn(),
  createClient: vi.fn(),
  revalidatePath: vi.fn(),
}));

vi.mock('@/lib/auth/permissions', () => ({ requireModuleAccess }));
vi.mock('@/lib/supabase/server', () => ({ createClient }));
vi.mock('next/cache', () => ({ revalidatePath }));

import { POST } from '@/app/api/admin/biblioteca/associados/importar/route';

function request(action: string, csv = 'member_email,register_date,expire_date\nqa@example.org,2026-01-01,2026-12-31') {
  const form = new FormData();
  form.set('arquivo', new File([csv], 'associados.csv', { type: 'text/csv' }));
  form.set('acao', action);
  return new Request('http://localhost/api/admin/biblioteca/associados/importar', { method: 'POST', body: form });
}

describe('importação administrativa de associados da Biblioteca', () => {
  const rpc = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    requireModuleAccess.mockResolvedValue(undefined);
    rpc.mockResolvedValue({ data: { total: 1, importaveis: 1, linhas: [{ linha: 2, resultado: 'importavel', status_associacao: 'ativo' }] }, error: null });
    createClient.mockResolvedValue({ rpc });
  });

  it('exige autorização antes de ler o arquivo ou consultar o banco', async () => {
    requireModuleAccess.mockRejectedValue(new Error('Access denied: pode_biblioteca required'));
    const response = await POST(request('prever'));
    expect(response.status).toBe(403);
    expect(createClient).not.toHaveBeenCalled();
  });

  it('valida o CSV e executa a prévia sem revalidar páginas', async () => {
    const response = await POST(request('prever'));
    const body = await response.json();
    expect(response.status).toBe(200);
    expect(rpc).toHaveBeenCalledWith('biblioteca_importar_associacoes', expect.objectContaining({ p_aplicar: false }));
    expect(body.result.importaveis).toBe(1);
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it('aplica a importação e revalida as páginas da Biblioteca', async () => {
    rpc.mockResolvedValue({ data: { total: 1, importadas: 1, linhas: [{ linha: 2, resultado: 'importada', status_associacao: 'ativo' }] }, error: null });
    const response = await POST(request('importar'));
    expect(response.status).toBe(200);
    expect(rpc).toHaveBeenCalledWith('biblioteca_importar_associacoes', expect.objectContaining({ p_aplicar: true }));
    expect(revalidatePath).toHaveBeenCalledWith('/admin/biblioteca/associados');
    expect(revalidatePath).toHaveBeenCalledWith('/admin/biblioteca');
  });

  it('recusa CSV inválido antes de acessar o RPC', async () => {
    const response = await POST(request('prever', 'email,inicio_em,fim_em\nqa@example.org,31/12/2026,2027-01-01'));
    expect(response.status).toBe(400);
    expect(rpc).not.toHaveBeenCalled();
  });

  it('preserva Pending Membership do SLiMS no payload do RPC', async () => {
    const response = await POST(request('prever', 'member_email,register_date,is_pending\nqa@example.org,2026-01-01,1'));
    expect(response.status).toBe(200);
    expect(rpc).toHaveBeenCalledWith('biblioteca_importar_associacoes', expect.objectContaining({
      p_registros: [expect.objectContaining({ email: 'qa@example.org', status_associacao: 'suspenso' })],
    }));
  });
});
