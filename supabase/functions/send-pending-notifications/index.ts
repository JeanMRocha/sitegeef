// Supabase Edge Function: send-pending-notifications
// Triggered on schedule to send pending email notifications

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { escapeHtml, sanitizeEmailSubject } from '../_shared/email-format.ts';

const supabaseUrl = Deno.env.get('SUPABASE_URL');
const supabaseKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
const resendApiKey = Deno.env.get('RESEND_API_KEY');

if (!supabaseUrl || !supabaseKey) {
  throw new Error('Missing required environment variables');
}

const supabase = createClient(supabaseUrl, supabaseKey);

interface Notificacao {
  id: string;
  pessoa_id: string;
  titulo: string;
  mensagem: string;
  tipo: string;
  canal: string;
  status: string;
  modulo_origem?: string;
}

interface Pessoa {
  id: string;
  nome: string;
  email: string;
  autoriza_notificacao: boolean | null;
}

async function sendEmailViaResend(email: string, titulo: string, mensagem: string, tipo: string) {
  if (!resendApiKey) {
    throw new Error('RESEND_API_KEY not configured');
  }

  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${resendApiKey}`,
    },
    body: JSON.stringify({
      from: 'notificacoes@geef.org',
      to: email,
      subject: `[${sanitizeEmailSubject(tipo.toUpperCase())}] ${sanitizeEmailSubject(titulo)}`,
      html: generateHtmlEmail(titulo, mensagem, tipo),
      replyTo: 'contato@geef.org',
    }),
  });

  if (!response.ok) {
    const error = await response.json();
    throw new Error(`Resend API error: ${error.message}`);
  }

  return await response.json();
}

function generateHtmlEmail(titulo: string, mensagem: string, tipo: string): string {
  const colorMap: Record<string, string> = {
    sistema: '#3b82f6',
    alerta: '#ef4444',
    sucesso: '#22c55e',
    info: '#6366f1',
  };

  const color = Object.hasOwn(colorMap, tipo) ? colorMap[tipo] : colorMap.sistema;
  const safeTitle = escapeHtml(titulo);
  const safeMessage = escapeHtml(mensagem).replace(/\n/g, '<br>');

  return `
<html>
  <body style="font-family: Arial, sans-serif; background: #f5f5f5;">
    <div style="max-width: 600px; margin: 0 auto; background: white; padding: 20px; border-radius: 8px;">
      <h2 style="color: ${color}; margin-top: 0;">${safeTitle}</h2>
      <p>${safeMessage}</p>
      <p style="color: #666; font-size: 12px; border-top: 1px solid #eee; padding-top: 20px; margin-top: 30px;">
        © 2026 GEEF - Grupo de Estudos Espíritas de Franquia<br>
        <a href="https://geef.org" style="color: #3b82f6; text-decoration: none;">geef.org</a>
      </p>
    </div>
  </body>
</html>
  `;
}

async function processPendingNotifications() {
  console.log('Processing pending notifications...');

  const { data: associationsClosed, error: associationExpiryError } = await supabase.rpc('biblioteca_encerrar_associacoes_vencidas');
  if (associationExpiryError) {
    console.error('Error closing expired library associations:', associationExpiryError);
    throw associationExpiryError;
  }
  console.log(`Expired library associations closed: ${associationsClosed ?? 0}`);

  const { data: remindersGenerated, error: reminderError } = await supabase.rpc('biblioteca_gerar_lembretes_email');
  if (reminderError) {
    console.error('Error generating library reminders:', reminderError);
    throw reminderError;
  }
  console.log(`Library reminders queued: ${remindersGenerated ?? 0}`);

  const staleClaimBefore = new Date(Date.now() - 15 * 60 * 1000).toISOString();
  const { error: recoverError } = await supabase
    .from('notificacoes')
    .update({ status: 'pendente', processando_em: null })
    .eq('canal', 'email')
    .eq('status', 'processando')
    .lt('processando_em', staleClaimBefore);
  if (recoverError) {
    console.error('Error recovering stale email claims:', recoverError);
    throw recoverError;
  }

  // Fetch pending notifications with email channel
  const { data: notificacoes, error: fetchError } = await supabase
    .from('notificacoes')
    .select('id, pessoa_id, titulo, mensagem, tipo, canal, status, modulo_origem')
    .eq('canal', 'email')
    .eq('status', 'pendente')
    .limit(50);

  if (fetchError) {
    console.error('Error fetching notifications:', fetchError);
    throw fetchError;
  }

  if (!notificacoes || notificacoes.length === 0) {
    console.log('No pending notifications to process');
    return { associationsClosed: associationsClosed ?? 0, remindersGenerated: remindersGenerated ?? 0, processed: 0, successful: 0, failed: 0 };
  }

  console.log(`Found ${notificacoes.length} pending notifications`);

  let successful = 0;
  let failed = 0;

  for (const notif of notificacoes as Notificacao[]) {
    try {
      const { data: claimed, error: claimError } = await supabase
        .from('notificacoes')
        .update({ status: 'processando', processando_em: new Date().toISOString() })
        .eq('id', notif.id)
        .eq('canal', 'email')
        .eq('status', 'pendente')
        .select('id')
        .maybeSingle();
      if (claimError) throw claimError;
      if (!claimed) continue;

      // Fetch person details
      const { data: pessoa, error: pessoaError } = await supabase
        .from('pessoas')
        .select('id, nome, email, autoriza_notificacao')
        .eq('id', notif.pessoa_id)
        .single();

      if (pessoaError || !pessoa) {
        console.error(`Person not found for notification ${notif.id}`);
        await supabase
          .from('notificacoes')
          .update({ status: 'falhou', processando_em: null })
          .eq('id', notif.id)
          .eq('status', 'processando');
        failed++;
        continue;
      }

      const pessoaData = pessoa as Pessoa;
      if (notif.modulo_origem === 'biblioteca' && pessoaData.autoriza_notificacao !== true) {
        await supabase
          .from('notificacoes')
          .update({ status: 'cancelado', processando_em: null })
          .eq('id', notif.id)
          .eq('status', 'processando');
        continue;
      }
      if (!pessoaData.email?.trim()) {
        await supabase
          .from('notificacoes')
          .update({ status: 'falhou', processando_em: null })
          .eq('id', notif.id)
          .eq('status', 'processando');
        failed++;
        continue;
      }

      // Send email via Resend
      const result = await sendEmailViaResend(
        pessoaData.email,
        notif.titulo,
        notif.mensagem,
        notif.tipo
      );

      // Update notification status to "enviado"
      const { error: updateError } = await supabase
        .from('notificacoes')
        .update({
          status: 'enviado',
          enviado_em: new Date().toISOString(),
          processando_em: null,
        })
        .eq('id', notif.id);

      if (updateError) {
        console.error(`Error updating notification ${notif.id}:`, updateError);
        failed++;
      } else {
        console.log(`Notification sent: ${notif.id}`);
        successful++;
      }
    } catch (error) {
      console.error(`Error processing notification ${notif.id}:`, error);

      // Update status to "falhou"
      const { error: failureUpdateError } = await supabase
        .from('notificacoes')
        .update({
          status: 'falhou',
          enviado_em: new Date().toISOString(),
          processando_em: null,
        })
        .eq('id', notif.id)
        .eq('status', 'processando');
      if (failureUpdateError) {
        console.error(`Error updating failed status for notification ${notif.id}:`, failureUpdateError);
      }

      failed++;
    }
  }

  const result = {
    associationsClosed: associationsClosed ?? 0,
    remindersGenerated: remindersGenerated ?? 0,
    processed: notificacoes.length,
    successful,
    failed,
  };

  console.log('Processing complete:', result);
  return result;
}

// Handle the HTTP request
Deno.serve(async (req: Request) => {
  // Verify Authorization header (optional but recommended)
  const authHeader = req.headers.get('Authorization');
  const expectedToken = Deno.env.get('NOTIFICATION_FUNCTION_SECRET');

  if (!expectedToken) {
    return new Response('Notification dispatch is not configured.', { status: 503 });
  }

  if (authHeader !== `Bearer ${expectedToken}`) {
    return new Response('Unauthorized', { status: 401 });
  }

  try {
    const result = await processPendingNotifications();
    return new Response(
      JSON.stringify({
        success: true,
        message: 'Notifications processed successfully',
        ...result,
      }),
      {
        headers: { 'Content-Type': 'application/json' },
        status: 200,
      }
    );
  } catch (error) {
    console.error('Function error:', error);
    return new Response(
      JSON.stringify({
        success: false,
        error: String(error),
      }),
      {
        headers: { 'Content-Type': 'application/json' },
        status: 500,
      }
    );
  }
});
