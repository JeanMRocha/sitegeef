import { describe, expect, it } from 'vitest';
import { resolveLocalMigrationMap } from '../scripts/local-migration-map.mjs';

describe('mapa local persistente de migrations', () => {
  it('preserva versões existentes e anexa novos arquivos mesmo se forem retrodatados', () => {
    const result = resolveLocalMigrationMap(
      ['20261201_old.sql', '20261230_new.sql', '20261210_existing.sql'],
      [
        { source_file: '20261210_existing.sql', local_version: '20261220000001' },
        { source_file: '20261230_new.sql', local_version: '20261220000002' },
      ],
    );
    expect(result).toEqual([
      { source_file: '20261210_existing.sql', local_version: '20261220000001' },
      { source_file: '20261230_new.sql', local_version: '20261220000002' },
      { source_file: '20261201_old.sql', local_version: '20261220000003' },
    ]);
  });

  it('atribui sequência reproduzível ao primeiro bootstrap', () => {
    expect(resolveLocalMigrationMap(['b.sql', 'a.sql'])).toEqual([
      { source_file: 'b.sql', local_version: '20261220000000' },
      { source_file: 'a.sql', local_version: '20261220000001' },
    ]);
  });

  it('falha em nomes removidos, arquivos repetidos e versões duplicadas', () => {
    expect(() => resolveLocalMigrationMap(['a.sql'], [{ source_file: 'removed.sql', local_version: '20261220000000' }])).toThrow('não existe mais');
    expect(() => resolveLocalMigrationMap(['a.sql', 'a.sql'])).toThrow('repetidos');
    expect(() => resolveLocalMigrationMap(['a.sql', 'b.sql'], [
      { source_file: 'a.sql', local_version: '20261220000000' },
      { source_file: 'b.sql', local_version: '20261220000000' },
    ])).toThrow('repetidos');
  });
});
