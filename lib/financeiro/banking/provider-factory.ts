import { MockStoneProvider } from './mock-stone-provider';
import { StoneOpenBankProvider } from './stone-openbank-provider';
import type { BankingProvider, BankingProviderMode } from './types';

export function resolveStoneProviderMode(rawMode?: string | null): BankingProviderMode {
  const normalized = rawMode?.trim().toLowerCase();
  if (normalized === 'stone_openbank') return 'stone_openbank';
  return 'mock';
}

export function getBankingProvider(rawMode?: string | null): BankingProvider {
  const mode = resolveStoneProviderMode(rawMode ?? process.env.STONE_PROVIDER_MODE);
  if (mode === 'stone_openbank') {
    return new StoneOpenBankProvider();
  }
  return new MockStoneProvider();
}
