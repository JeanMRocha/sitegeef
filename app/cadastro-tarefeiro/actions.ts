'use server';

import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { createServiceRoleClient } from '@/lib/supabase/service-role';
import { buildFlashNoticeUrl } from '@/lib/notificacoes/flash-notice';

export async function getOpcoesCadastroTarefeiro() {
  try {
    const supabase = createServiceRoleClient();
    const [departamentosRes, funcoesRes] = await Promise.all([
      supabase
        .from('departamentos')
        .select('id, nome, codigo_feb, base_feb')
        .eq('ativo', true)
        .order('base_feb', { ascending: false })
        .order('ordem_exibicao', { ascending: true })
        .order('nome', { ascending: true }),
      supabase
        .from('funcoes')
        .select('id, nome, descricao, escalavel')
        .eq('ativo', true)
        .order('escalavel', { ascending: false })
        .order('nome', { ascending: true }),
    ]);

    return {
      departamentos: departamentosRes.data ?? [],
      funcoes: funcoesRes.data ?? [],
    };
  } catch {
    return { departamentos: [], funcoes: [] };
  }
}

export async function enviarSolicitacaoVoluntariado(formData: FormData) {
  const nome = String(formData.get('nome') ?? '').trim();
  const email = String(formData.get('email') ?? '').trim().toLowerCase();
  const departamentoId = String(formData.get('departamento_id') ?? '').trim() || null;
  const disponibilidade = String(formData.get('disponibilidade') ?? '').trim() || null;
  const aceiteLgpd = formData.get('aceite_conduta') === 'on';
  const funcaoIds = Array.from(
    new Set(
      formData
        .getAll('funcao_ids')
        .map((value) => String(value).trim())
        .filter(Boolean),
    ),
  );

  if (nome.length < 3) {
    redirect(
      buildFlashNoticeUrl('/cadastro-tarefeiro', {
        variant: 'error',
        message: 'Informe seu nome completo (mínimo 3 caracteres).',
      }),
    );
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    redirect(
      buildFlashNoticeUrl('/cadastro-tarefeiro', {
        variant: 'error',
        message: 'Informe um e-mail válido.',
      }),
    );
  }
  if (!aceiteLgpd) {
    redirect(
      buildFlashNoticeUrl('/cadastro-tarefeiro', {
        variant: 'error',
        message: 'Marque a ciência da LGPD e das normas de voluntariado para enviar.',
      }),
    );
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc('registrar_solicitacao_voluntariado', {
    p_nome: nome,
    p_email: email,
    p_departamento_id: departamentoId,
    p_disponibilidade: disponibilidade,
    p_funcao_ids: funcaoIds,
    p_aceite_lgpd: true,
  });

  if (error) {
    redirect(
      buildFlashNoticeUrl('/cadastro-tarefeiro', {
        variant: 'error',
        message: 'Não foi possível registrar sua manifestação de interesse. Tente novamente.',
      }),
    );
  }

  redirect(
    buildFlashNoticeUrl('/participe/voluntariado', {
      variant: 'success',
      message: 'Manifestação enviada! A Presidência ou Diretoria analisará seu pedido antes de atribuir o papel de tarefeiro.',
    }),
  );
}
