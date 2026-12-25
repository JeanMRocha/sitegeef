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
import { proxy } from '@/proxy';
function findForms(node: any): any[] {
  if (Array.isArray(node)) return node.flatMap(findForms);
  if (!node || typeof node !== 'object') return [];
  // Formulários de publicação são componentes cliente (PublicacaoForm /
  // PublicacaoDeleteForm) que recebem a server action via prop `action`;
  // formulários comuns expõem a action em <form action>. Aceita os dois.
  const action = node.props?.action;
  return [...(typeof action === 'function' ? [action] : []), ...findForms(node.props?.children)];
}
const estadoInicial = () => ({
  error: null,
  values: { titulo: '', tipo: '', conteudo: '', autor_id: '', status: 'rascunho' },
});
async function detailForms() {
  const page: any = await PublicacaoPage({params:Promise.resolve({id:'qa-id'})});
  const component=page.props.children;
  return findForms(await component.type(component.props));
}
const formData=()=> {const d=new FormData();d.set('titulo','QA');d.set('tipo','noticia');d.set('conteudo','Texto digitado');d.set('autor_id','autor-qa');d.set('status','publicado');return d;};
describe('publicações e sessão',()=>{
  beforeEach(()=>{vi.clearAllMocks();mocks.pessoas.mockResolvedValue([]);mocks.get.mockResolvedValue({id:'qa-id',titulo:'QA'});});
  it('retorna sucesso após criar rascunho',async()=>{
    mocks.create.mockResolvedValue({success:true,data:{id:'qa-id'}});
    const [form]=findForms(await NovaPublicacaoPage({}));
    await expect(form(estadoInicial(),formData())).rejects.toThrow(/qa-id.*success/);
  });
  it('criação negada mostra mensagem específica e preserva o digitado, sem redirect',async()=>{
    mocks.create.mockResolvedValue({success:false,error:{code:'permissao_negada',message:'Você não tem permissão para criar publicações. O texto digitado continua nesta tela.'}});
    const [form]=findForms(await NovaPublicacaoPage({}));
    const estado=await form(estadoInicial(),formData());
    expect(estado.error.code).toBe('permissao_negada');
    expect(estado.error.message).toMatch(/permissão para criar/);
    expect(estado.values).toEqual(expect.objectContaining({
      titulo:'QA', tipo:'noticia', conteudo:'Texto digitado', autor_id:'autor-qa',
    }));
  });
  it('salva uma notícia publicada',async()=>{
    mocks.update.mockResolvedValue({success:true,data:undefined});
    const [form]=await detailForms();
    await expect(form(estadoInicial(),formData())).rejects.toThrow(/success/);
    expect(mocks.update).toHaveBeenCalledWith('qa-id',expect.objectContaining({status:'publicado'}));
  });
  it('atualização negada mostra mensagem específica e preserva o digitado, sem redirect',async()=>{
    mocks.update.mockResolvedValue({success:false,error:{code:'permissao_negada',message:'Você não tem permissão para salvar publicações. O texto digitado continua nesta tela.'}});
    const [form]=await detailForms();
    const estado=await form(estadoInicial(),formData());
    expect(estado.error.code).toBe('permissao_negada');
    expect(estado.error.message).toMatch(/permissão para salvar/);
    expect(estado.values).toEqual(expect.objectContaining({
      titulo:'QA', conteudo:'Texto digitado', status:'publicado',
    }));
  });
  it('exclusão negada mostra mensagem específica sem redirect',async()=>{
    mocks.remove.mockResolvedValue({success:false,error:{code:'permissao_negada',message:'Você não tem permissão para excluir publicações.'}});
    const [,form]=await detailForms();
    const estado=await form({error:null},new FormData());
    expect(estado.error.code).toBe('permissao_negada');
    expect(estado.error.message).toMatch(/permissão para excluir/);
  });
  it('retorna sucesso após excluir',async()=>{
    mocks.remove.mockResolvedValue({success:true,data:undefined});
    const [,form]=await detailForms();
    await expect(form({error:null},new FormData())).rejects.toThrow(/success/);
  });
  it('expira cookies na mesma resposta que redireciona ao login',async()=>{
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL','http://localhost:54321');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY','qa');
    mocks.claims.mockResolvedValue({error:new Error('Invalid Refresh Token')});
    const req=new NextRequest('http://localhost:3500/admin/comunicacao',{headers:{cookie:'sb-qa-auth-token=expired'}});
    const res=await proxy(req);
    expect(res.headers.get('location')).toContain('/login?error=session_expired');
    expect(res.headers.get('set-cookie')).toContain('sb-qa-auth-token=');
    expect(res.headers.get('set-cookie')).toContain('Max-Age=0');
    expect(res.headers.get('Cache-Control')).toBe('private, no-store');
    vi.unstubAllEnvs();
  });
});
