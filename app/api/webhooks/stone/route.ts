import { NextResponse } from 'next/server';
import { createServiceRoleClient } from '@/lib/supabase/service-role';
import { centsToReais, verifyStoneWebhookSignature } from '@/lib/financeiro/banking/reconciliation';

interface StonePixWebhookPayload {
  txid?: string;
  end_to_end_id?: string;
  endToEndId?: string;
  amount_cents?: number;
  amount?: number;
  external_id?: string;
  event?: string;
}

export async function POST(request: Request) {
  const secret = process.env.STONE_OPENBANK_WEBHOOK_SECRET?.trim();
  if (!secret) {
    return NextResponse.json(
      { error: 'Webhook Stone não configurado.' },
      { status: 503 },
    );
  }

  const rawBody = await request.text();
  const signature =
    request.headers.get('x-stone-signature')
    ?? request.headers.get('x-webhook-signature');

  if (!verifyStoneWebhookSignature(rawBody, signature, secret)) {
    return NextResponse.json(
      { error: 'Assinatura do webhook inválida.' },
      { status: 401 },
    );
  }

  let payload: StonePixWebhookPayload;
  try {
    payload = JSON.parse(rawBody) as StonePixWebhookPayload;
  } catch {
    return NextResponse.json({ error: 'Payload JSON inválido.' }, { status: 400 });
  }

  const txid = payload.txid?.trim();
  const endToEndId = (payload.end_to_end_id ?? payload.endToEndId)?.trim() || null;
  const externalId = payload.external_id?.trim() || null;

  let amountReais: number | null = null;
  if (typeof payload.amount_cents === 'number' && Number.isInteger(payload.amount_cents) && payload.amount_cents > 0) {
    amountReais = centsToReais(payload.amount_cents);
  } else if (typeof payload.amount === 'number' && payload.amount > 0) {
    amountReais = Number(payload.amount.toFixed(2));
  }

  if (!txid || amountReais === null) {
    return NextResponse.json(
      { error: 'Campos obrigatórios ausentes: txid e valor pago.' },
      { status: 400 },
    );
  }

  const supabase = createServiceRoleClient();
  const { data, error } = await supabase.rpc('store_confirm_pix_payment', {
    p_txid: txid,
    p_end_to_end_id: endToEndId,
    p_valor_pago: amountReais,
    p_transacao_externa_id: externalId,
  });

  if (error || data !== true) {
    return NextResponse.json(
      { error: 'Não foi possível confirmar o pagamento Pix.' },
      { status: 422 },
    );
  }

  return NextResponse.json({ received: true, txid });
}
