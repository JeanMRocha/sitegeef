'use server';

import { redirect } from 'next/navigation';
import { createServiceRoleClient } from '@/lib/supabase/service-role';
import { buildFlashNoticeUrl } from '@/lib/notificacoes/flash-notice';

export async function getDepartamentosAtivosParaCadastro() {
  try {
    const supabase = createServiceRoleClient();
    const { data, error } = await supabase
      .from('departamentos')
      .select('id, nome, codigo_feb, base_feb')
      .eq('ativo', true)
      .order('base_feb', { ascending: false })
      .order('ordem_exibicao', { ascending: true })
      .order('nome', { ascending: true });

    if (error) return [];
    return data ?? [];
  } catch {
    return [];
  }
}

export async function cadastrarTarefeiro(formData: FormData) {
  const nome = String(formData.get('nome') ?? '').trim();
  const email = String(formData.get('email') ?? '').trim().toLowerCase();
  const password = String(formData.get('password') ?? '');
  const departamentoId = String(formData.get('departamento_id') ?? '').trim();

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
  if (password.length < 8) {
    redirect(
      buildFlashNoticeUrl('/cadastro-tarefeiro', {
        variant: 'error',
        message: 'A senha precisa ter pelo menos 8 caracteres.',
      }),
    );
  }

  const supabase = createServiceRoleClient();

  const { data: createdAuth, error: authError } = await supabase.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: {
      display_name: nome,
      self_registered_tarefeiro: true,
    },
  });

  if (authError || !createdAuth.user) {
    redirect(
      buildFlashNoticeUrl('/cadastro-tarefeiro', {
        variant: 'error',
        message: 'Não foi possível criar sua conta. Verifique se o e-mail já está cadastrado.',
      }),
    );
  }

  const userId = createdAuth.user.id;

  const { data: existingAllowlist } = await supabase
    .from('pessoas_allowlist')
    .select('id')
    .ilike('email', email)
    .maybeSingle();

  let allowlistId = existingAllowlist?.id ?? null;
  if (!allowlistId) {
    const { data: newAllowlist } = await supabase
      .from('pessoas_allowlist')
      .insert({ nome, email, ativo: true })
      .select('id')
      .single();
    allowlistId = newAllowlist?.id ?? null;
  }

  if (!allowlistId) {
    redirect(
      buildFlashNoticeUrl('/cadastro-tarefeiro', {
        variant: 'error',
        message: 'Conta criada, mas não foi possível liberar o cadastro institucional.',
      }),
    );
  }

  const { data: existingPerson } = await supabase
    .from('pessoas')
    .select('id')
    .ilike('email', email)
    .maybeSingle();

  let pessoaId = existingPerson?.id ?? null;
  if (!pessoaId) {
    const { data: newPerson } = await supabase
      .from('pessoas')
      .insert({ nome, email, status: 'ativo', allowlist_id: allowlistId })
      .select('id')
      .single();
    pessoaId = newPerson?.id ?? null;
  }

  if (pessoaId) {
    await supabase
      .from('pessoa_vinculos')
      .upsert(
        { pessoa_id: pessoaId, vinculo: 'tarefeiro', desde: new Date().toISOString().slice(0, 10) },
        { onConflict: 'pessoa_id,vinculo' },
      );
  }

  await supabase.from('profiles').upsert({
    id: userId,
    nome_completo: nome,
    email,
    updated_at: new Date().toISOString(),
  });

  await supabase.from('usuarios_sistema').upsert({
    id: userId,
    pessoa_id: pessoaId,
    perfil: 'tarefeiro',
    pode_escalas: false,
    pode_biblioteca: false,
    pode_livraria: false,
    pode_financeiro: false,
    pode_pessoas: false,
    pode_publicar: false,
    pode_mediunidade: false,
    pode_atendimento: false,
    pode_apse: false,
  });

  const { data: tarefeiroRole } = await supabase
    .from('rbac_roles')
    .select('id')
    .eq('role_key', 'perfil:tarefeiro')
    .maybeSingle();

  if (tarefeiroRole?.id) {
    await supabase
      .from('rbac_user_roles')
      .upsert({ user_id: userId, role_id: tarefeiroRole.id }, { onConflict: 'user_id,role_id' });
  }

  if (departamentoId && pessoaId) {
    await supabase
      .from('departamento_membros')
      .upsert(
        {
          departamento_id: departamentoId,
          pessoa_id: pessoaId,
          cargo: 'Tarefeiro',
          desde: new Date().toISOString().slice(0, 10),
        },
        { onConflict: 'departamento_id,pessoa_id' },
      );
  }

  redirect(
    buildFlashNoticeUrl('/login', {
      variant: 'success',
      message: 'Cadastro realizado! Entre com seu e-mail e senha para acessar suas tarefas.',
    }),
  );
}
