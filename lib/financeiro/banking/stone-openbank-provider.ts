import https from 'node:https';
import type {
  BankingAccountBalance,
  BankingProvider,
  BankingStatementEntry,
  PixChargeRequest,
  PixChargeResult,
} from './types';

export interface StoneOpenBankConfig {
  baseUrl: string;
  tokenUrl?: string;
  clientId: string;
  accountId: string;
  privateKeyPem?: string;
  clientCertPem?: string;
}

function readEnvConfig(): StoneOpenBankConfig | null {
  const baseUrl = process.env.STONE_OPENBANK_BASE_URL?.trim();
  const clientId = process.env.STONE_OPENBANK_CLIENT_ID?.trim();
  const accountId = process.env.STONE_OPENBANK_ACCOUNT_ID?.trim();
  const privateKeyPem = process.env.STONE_OPENBANK_PRIVATE_KEY_PEM?.trim();
  const clientCertPem = process.env.STONE_OPENBANK_CLIENT_CERT_PEM?.trim();
  const tokenUrl = process.env.STONE_OPENBANK_TOKEN_URL?.trim();

  if (!baseUrl || !clientId || !accountId) {
    return null;
  }

  return {
    baseUrl: baseUrl.replace(/\/+$/, ''),
    tokenUrl,
    clientId,
    accountId,
    privateKeyPem,
    clientCertPem,
  };
}

function assertHttpsUrl(rawUrl: string): URL {
  const parsed = new URL(rawUrl);
  if (parsed.protocol !== 'https:') {
    throw new Error('STONE_OPENBANK_BASE_URL deve utilizar HTTPS.');
  }
  return parsed;
}

async function performMtlsRequest(
  url: URL,
  options: {
    method: 'GET' | 'POST';
    headers: Record<string, string>;
    body?: string;
    cert?: string;
    key?: string;
  },
): Promise<{ status: number; body: string }> {
  return new Promise((resolve, reject) => {
    const req = https.request(
      url,
      {
        method: options.method,
        headers: options.headers,
        cert: options.cert,
        key: options.key,
        timeout: 15_000,
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk: Buffer) => chunks.push(chunk));
        res.on('end', () => {
          resolve({
            status: res.statusCode ?? 0,
            body: Buffer.concat(chunks).toString('utf8'),
          });
        });
      },
    );

    req.on('timeout', () => {
      req.destroy(new Error('Tempo limite excedido ao comunicar com a API Stone OpenBank.'));
    });
    req.on('error', reject);
    if (options.body) req.write(options.body);
    req.end();
  });
}

export class StoneOpenBankProvider implements BankingProvider {
  private readonly config: StoneOpenBankConfig | null;

  constructor(config?: StoneOpenBankConfig | null) {
    this.config = config === undefined ? readEnvConfig() : config;
  }

  getMode() {
    return 'stone_openbank' as const;
  }

  isConfigured(): boolean {
    return Boolean(
      this.config?.baseUrl
        && this.config?.clientId
        && this.config?.accountId
        && this.config?.privateKeyPem,
    );
  }

  private requireConfig(): StoneOpenBankConfig {
    if (!this.isConfigured() || !this.config) {
      throw new Error(
        'Stone OpenBank não configurado. Defina STONE_OPENBANK_BASE_URL, STONE_OPENBANK_CLIENT_ID, STONE_OPENBANK_ACCOUNT_ID e STONE_OPENBANK_PRIVATE_KEY_PEM.',
      );
    }
    return this.config;
  }

  private async requestJson<T>(path: string, method: 'GET' | 'POST', payload?: unknown): Promise<T> {
    const cfg = this.requireConfig();
    const target = assertHttpsUrl(`${cfg.baseUrl}${path}`);
    const accessToken = process.env.STONE_OPENBANK_ACCESS_TOKEN?.trim();

    if (!accessToken) {
      throw new Error(
        'Token OAuth2 Stone ausente. Configure o fluxo de autenticação mTLS/OAuth2 ou STONE_OPENBANK_ACCESS_TOKEN para chamadas diretas.',
      );
    }

    const body = payload === undefined ? undefined : JSON.stringify(payload);
    const headers: Record<string, string> = {
      Accept: 'application/json',
      Authorization: `Bearer ${accessToken}`,
      ...(body ? { 'Content-Type': 'application/json', 'Content-Length': String(Buffer.byteLength(body)) } : {}),
    };

    const response = await performMtlsRequest(target, {
      method,
      headers,
      body,
      cert: cfg.clientCertPem,
      key: cfg.privateKeyPem,
    });

    if (response.status < 200 || response.status >= 300) {
      throw new Error(`API Stone OpenBank retornou HTTP ${response.status}.`);
    }

    return JSON.parse(response.body) as T;
  }

  async getBalance(): Promise<BankingAccountBalance> {
    const cfg = this.requireConfig();
    const data = await this.requestJson<{
      balance?: number;
      available_balance?: number;
      blocked_balance?: number;
    }>(`/api/v1/accounts/${encodeURIComponent(cfg.accountId)}/balance`, 'GET');

    const availableCents = Math.round((data.available_balance ?? data.balance ?? 0) * 100);
    const blockedCents = Math.round((data.blocked_balance ?? 0) * 100);

    return {
      accountId: cfg.accountId,
      availableCents,
      blockedCents,
      totalCents: availableCents + blockedCents,
      currency: 'BRL',
      syncedAt: new Date().toISOString(),
      provider: 'stone',
      mode: 'stone_openbank',
    };
  }

  async listStatement(fromIso: string, toIso: string): Promise<BankingStatementEntry[]> {
    const cfg = this.requireConfig();
    const params = new URLSearchParams({
      start_datetime: fromIso,
      end_datetime: toIso,
    });
    const data = await this.requestJson<{
      data?: Array<{
        id: string;
        end_to_end_id?: string | null;
        txid?: string | null;
        type?: string;
        operation?: string;
        amount?: number;
        created_at: string;
        description?: string;
        counterparty?: { entity?: { name?: string | null } };
      }>;
    }>(`/api/v1/accounts/${encodeURIComponent(cfg.accountId)}/statement?${params.toString()}`, 'GET');

    return (data.data ?? []).map((item) => {
      const direction = (item.operation ?? item.type ?? '').toLowerCase() === 'debit' ? 'debito' : 'credito';
      return {
        externalId: item.id,
        endToEndId: item.end_to_end_id ?? null,
        txid: item.txid ?? null,
        direction,
        amountCents: Math.abs(Math.round((item.amount ?? 0) * 100)),
        occurredAt: item.created_at,
        description: item.description?.trim() || 'Lançamento Stone',
        counterpartyName: item.counterparty?.entity?.name ?? null,
        paymentMethod: item.end_to_end_id || item.txid ? 'pix' : null,
      };
    });
  }

  async createPixCharge(request: PixChargeRequest): Promise<PixChargeResult> {
    const cfg = this.requireConfig();
    if (!Number.isInteger(request.amountCents) || request.amountCents <= 0) {
      throw new Error('Valor da cobrança Pix deve ser um inteiro positivo em centavos.');
    }

    const expiresInSeconds = Math.max(60, Math.min(86_400, request.expiresInSeconds ?? 3600));
    const data = await this.requestJson<{
      txid: string;
      emv?: string;
      copy_paste_code?: string;
      expires_at?: string;
    }>(`/api/v1/accounts/${encodeURIComponent(cfg.accountId)}/pix/charges`, 'POST', {
      external_reference: request.movementId,
      amount: Number((request.amountCents / 100).toFixed(2)),
      description: request.description.slice(0, 140),
      expires_in: expiresInSeconds,
    });

    const copyPasteCode = data.copy_paste_code ?? data.emv ?? '';
    if (!data.txid || !copyPasteCode) {
      throw new Error('Resposta incompleta ao criar cobrança Pix na Stone OpenBank.');
    }

    return {
      txid: data.txid,
      copyPasteCode,
      expiresAt: data.expires_at ?? new Date(Date.now() + expiresInSeconds * 1000).toISOString(),
      status: 'ativa',
      provider: 'stone',
      mode: 'stone_openbank',
    };
  }
}
