import React from "react";
vi.stubGlobal("React", React);
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
const mocks = vi.hoisted(() => ({
  create: vi.fn(), update: vi.fn(), remove: vi.fn(),
  get: vi.fn(), pessoas: vi.fn(), claims: vi.fn(),
}));
vi.mock('@/app/admin/comunicacao/actions', () => ({
  createPublicacao: mocks.create, updatePublicacao: mocks.update,
  deletePublicacao: mocks.remove, getPublicacaoById: mocks.get,
  getPessoasDisponiveis: mocks.pessoas,
}));
vi.mock('@supabase/ssr', () => ({ createServerClient: () => ({auth:{getClaims:mocks.claims}}) }));
vi.mock('next/navigation', () => ({
  redirect: (url: string) => { throw Object.assign(new Error(url), { navigation: true }); },
  notFound: () => { throw new Error('not-found'); },
  unstable_rethrow: (error: unknown) => { if ((error as {navigation?: boolean})?.navigation) throw error; },
}));
import NovaPublicacaoPage from '@/app/admin/comunicacao/nova-publicacao/page';
import PublicacaoPage from '@/app/admin/comunicacao/[id]/page';
import { updateSession } from '@/lib/supabase/middleware';
function findForms(node: any): any[] {
  if (Array.isArray(node)) return node.flatMap(findForms);
  if (!node || typeof node !== 'object') return [];
  return [...(node.type === 'form' ? [node.props.action] : []), ...findForms(node.props?.children)];
}
async function detailForms() {
  const page: any = await PublicacaoPage({params:Promise.resolve({id:'qa-id'})});
  const component=page.props.children;
  return findForms(await component.type(component.props));
}
const formData=()=> {const d=new FormData();d.set('titulo','QA');d.set('status','publicado');return d;};
describe('publicações e sessão',()=>{
  beforeEach(()=>{vi.clearAllMocks();mocks.pessoas.mockResolvedValue([]);mocks.get.mockResolvedValue({id:'qa-id',titulo:'QA'});});
  it('retorna sucesso após criar rascunho',async()=>{
    mocks.create.mockResolvedValue({id:'qa-id'});
    const [form]=findForms(await NovaPublicacaoPage({}));
    await expect(form(formData())).rejects.toThrow(/qa-id.*success/);
  });
  it('não indica sucesso quando criação falha',async()=>{
    mocks.create.mockResolvedValue(null);
    const [form]=findForms(await NovaPublicacaoPage({}));
    await expect(form(formData())).rejects.toThrow(/error/);
  });
  it('salva uma notícia publicada',async()=>{
    mocks.update.mockResolvedValue({success:true});
    const [form]=await detailForms();
    await expect(form(formData())).rejects.toThrow(/success/);
    expect(mocks.update).toHaveBeenCalledWith('qa-id',expect.objectContaining({status:'publicado'}));
  });
  it('não indica sucesso quando atualização falha',async()=>{
    mocks.update.mockResolvedValue({success:false});
    const [form]=await detailForms();
    await expect(form(formData())).rejects.toThrow(/error/);
  });
  it('não indica sucesso quando exclusão falha',async()=>{
    mocks.remove.mockResolvedValue({success:false});
    const [,form]=await detailForms();
    await expect(form()).rejects.toThrow(/error/);
  });
  it('expira cookies na mesma resposta que redireciona ao login',async()=>{
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL','http://localhost:54321');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY','qa');
    mocks.claims.mockResolvedValue({error:new Error('Invalid Refresh Token')});
    const req=new NextRequest('http://localhost:3500/admin/comunicacao',{headers:{cookie:'sb-qa-auth-token=expired'}});
    const res=await updateSession(req);
    expect(res.headers.get('location')).toContain('/login?error=session_expired');
    expect(res.headers.get('set-cookie')).toContain('sb-qa-auth-token=');
    expect(res.headers.get('set-cookie')).toContain('Max-Age=0');
    expect(res.headers.get('Cache-Control')).toBe('private, no-store');
    vi.unstubAllEnvs();
  });
});
