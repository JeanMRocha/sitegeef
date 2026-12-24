import { describe, expect, it } from 'vitest';
import { assertMutationSucceeded } from '@/lib/admin/mutation-result';
describe('admin mutation result', () => {
  for (const result of [null, false, { success: false }]) {
    it('rejects explicit failure: '+JSON.stringify(result), () => expect(() => assertMutationSucceeded(result)).toThrow());
  }
  for (const result of [undefined, true, { success: true }, { id: 'test' }]) {
    it('allows valid or void result: '+JSON.stringify(result), () => expect(() => assertMutationSucceeded(result)).not.toThrow());
  }
});
