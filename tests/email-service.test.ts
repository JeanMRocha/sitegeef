import { afterEach, describe, expect, it, vi } from 'vitest';
import { sendEmailNotification } from '@/lib/notificacoes/email-service';
import { escapeHtml, getSafeInternalLink, sanitizeEmailSubject } from '@/supabase/functions/_shared/email-format';

const originalApiKey = process.env.RESEND_API_KEY;
const originalFetch = globalThis.fetch;

afterEach(() => {
  if (originalApiKey === undefined) delete process.env.RESEND_API_KEY;
  else process.env.RESEND_API_KEY = originalApiKey;
  globalThis.fetch = originalFetch;
  vi.restoreAllMocks();
});

describe('sendEmailNotification', () => {
  it('escapa conteúdo HTML e remove links que não sejam caminhos internos', async () => {
    process.env.RESEND_API_KEY = 'qa-key';
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ id: 'email-qa' }),
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const result = await sendEmailNotification({
      pessoaId: 'pessoa-qa',
      email: 'leitor@example.test',
      nome: '<img src=x onerror=alert(1)>',
      titulo: '<script>alert(1)</script>\r\nBcc: atacante@example.test',
      mensagem: 'Prazo <em>vencido</em>\nConsulte o portal.',
      tipo: 'alerta',
      modulo_origem: '<svg onload=alert(1)>',
      link_acao: 'javascript:alert(1)',
    });

    expect(result.success).toBe(true);
    const body = JSON.parse(fetchMock.mock.calls[0][1].body as string);
    expect(body.html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(body.html).toContain('&lt;img src=x onerror=alert(1)&gt;');
    expect(body.html).toContain('Prazo &lt;em&gt;vencido&lt;/em&gt;<br>');
    expect(body.html).toContain('&lt;svg onload=alert(1)&gt;');
    expect(body.html).not.toContain('href="javascript:');
    expect(body.html).not.toContain('<script>alert(1)</script>');
    expect(body.html).not.toContain('<img src=x onerror=alert(1)>');
    expect(body.subject).not.toMatch(/[\r\n]/);
    expect(body.subject).toContain('Bcc: atacante@example.test');
  });

  it('mantém CTA com caminho interno codificado como atributo HTML', async () => {
    process.env.RESEND_API_KEY = 'qa-key';
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ id: 'email-qa' }),
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    await sendEmailNotification({
      pessoaId: 'pessoa-qa',
      email: 'leitor@example.test',
      nome: 'Leitor QA',
      titulo: 'Devolução próxima',
      mensagem: 'Consulte seu empréstimo.',
      tipo: 'info',
      modulo_origem: 'biblioteca',
      link_acao: '/leitor?aba=livros&item=1',
    });

    const body = JSON.parse(fetchMock.mock.calls[0][1].body as string);
    expect(body.html).toContain('href="/leitor?aba=livros&amp;item=1"');
  });
});

describe('email format safety', () => {
  it('escapes HTML, removes subject control characters and accepts only internal links', () => {
    expect(escapeHtml(`<a href="x">'&</a>`)).toBe('&lt;a href=&quot;x&quot;&gt;&#39;&amp;&lt;/a&gt;');
    expect(sanitizeEmailSubject('Aviso\r\nBcc: pessoa@example.test')).toBe('Aviso Bcc: pessoa@example.test');
    expect(getSafeInternalLink('/leitor?aba=livros&item=1')).toBe('/leitor?aba=livros&item=1');
    expect(getSafeInternalLink('//externo.example')).toBeNull();
    expect(getSafeInternalLink('javascript:alert(1)')).toBeNull();
  });
});
