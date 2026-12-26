import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { avaliarHistoricoRemoto } from '../scripts/migration-gate-core.mjs';

const manifestoReconciliado = {
  local_files: [
    { file: '20261225010000_aplicada.sql', state: 'applied_remote' },
    { file: '20261225020000_bundle_historico.sql', state: 'legacy_bundle' },
    {
      file: '20260805010000_alias_antigo.sql',
      state: 'applied_remote',
      remote_version: '20260806001407',
    },
    { file: '20261225190000_publicacoes_escrita_editor.sql', state: 'pending' },
  ],
  remote_checkpoints: [
    { version: '20260527024607', state: 'mapped_remote' },
  ],
};

describe('gate de migrations — comparação do histórico remoto', () => {
  it('manifesto reconciliado passa com o histórico normalizado', () => {
    const resultado = avaliarHistoricoRemoto(manifestoReconciliado, [
      '20261225010000',
      '20261225020000',
      '20260805010000',
    ]);
    expect(resultado.unexpectedRemote).toEqual([]);
    expect(resultado.missingApplied).toEqual([]);
    expect(resultado.pendingJaAplicadas).toEqual([]);
    expect(resultado.unmappedRemote).toEqual([]);
  });

  it('aliases históricos são aceitos sem serem exigidos', () => {
    const resultado = avaliarHistoricoRemoto(manifestoReconciliado, [
      '20261225010000',
      '20261225020000',
      '20260806001407',
      '20260527024607',
    ]);
    expect(resultado.unexpectedRemote).toEqual([]);
    expect(resultado.missingApplied).toEqual([]);
  });

  it('aplicação com alias MCP não gera falso aviso de migration ausente', () => {
    const item = {
      file: '20261225190000_publicacoes_escrita_editor.sql',
      state: 'applied_remote',
      remote_version: '20261226031731',
    };
    const manifesto = { local_files: [item] };
    expect(avaliarHistoricoRemoto(manifesto, ['20261226031731'])).toEqual({
      unexpectedRemote: [], missingApplied: [], pendingJaAplicadas: [], unmappedRemote: [],
    });
    expect(avaliarHistoricoRemoto(manifesto, ['20261225190000']).missingApplied).toEqual([]);
    expect(avaliarHistoricoRemoto(manifesto, []).missingApplied).toEqual(['20261225190000']);
    expect(avaliarHistoricoRemoto(
      { local_files: [{ ...item, state: 'pending' }] }, ['20261226031731'],
    ).pendingJaAplicadas).toEqual(['20261225190000']);
  });

  it('versão remota desconhecida reprova', () => {
    const resultado = avaliarHistoricoRemoto(manifestoReconciliado, [
      '20261225010000',
      '20990101000000',
    ]);
    expect(resultado.unexpectedRemote).toEqual(['20990101000000']);
  });

  it('pending antiga já aplicada não bloqueia, só avisa para atualizar o manifesto', () => {
    const resultado = avaliarHistoricoRemoto(manifestoReconciliado, [
      '20261225010000',
      '20261225020000',
      '20260805010000',
      '20261225190000',
    ]);
    expect(resultado.unexpectedRemote).toEqual([]);
    expect(resultado.pendingJaAplicadas).toEqual(['20261225190000']);
  });

  it('checkpoint unmapped presente no remoto continua bloqueando', () => {
    const manifesto = {
      ...manifestoReconciliado,
      remote_checkpoints: [{ version: '20260527031336', state: 'unmapped_remote' }],
    };
    const resultado = avaliarHistoricoRemoto(manifesto, ['20260527031336']);
    expect(resultado.unmappedRemote).toEqual(['20260527031336']);
  });

  it('manifesto real registra os arquivos e a aplicação da escrita de publicações', () => {
    const manifest = JSON.parse(
      readFileSync(new URL('../supabase/MIGRATION_MANIFEST.json', import.meta.url), 'utf8'),
    );
    const arquivos = readdirSync(new URL('../supabase/migrations', import.meta.url))
      .filter((file) => file.endsWith('.sql'))
      .sort();
    expect(manifest.local_files.map((item: { file: string }) => item.file).sort()).toEqual(arquivos);
    const escrita = manifest.local_files.find(
      (item: { file: string }) =>
        item.file === '20261225190000_publicacoes_escrita_editor.sql',
    );
    expect(escrita.state).toBe('applied_remote');
    expect(escrita.remote_version).toBe('20261226031731');
  });
});
