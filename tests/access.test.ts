import { describe, expect, it } from 'vitest';
import { roleAtLeast } from '@/server/auth/access';

describe('roleAtLeast', () => {
  it('ranks owner > member > viewer', () => {
    expect(roleAtLeast('owner', 'member')).toBe(true);
    expect(roleAtLeast('member', 'member')).toBe(true);
    expect(roleAtLeast('viewer', 'member')).toBe(false);
    expect(roleAtLeast('member', 'owner')).toBe(false);
    expect(roleAtLeast('viewer', 'viewer')).toBe(true);
  });
});
