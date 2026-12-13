import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const { expo: { android } } = JSON.parse(
  readFileSync(resolve(__dirname, '../app.json'), 'utf8'),
) as { expo: { android: { permissions: string[]; blockedPermissions: string[] } } };

const qualified = (permission: string) =>
  permission.includes('.') ? permission : `android.permission.${permission}`;

describe('Android release alarm permissions', () => {
  it('keeps exact alarm access optional and blocks the Play-restricted permission', () => {
    const requested = android.permissions.map(qualified);
    const blocked = android.blockedPermissions.map(qualified);

    expect(requested).toContain('android.permission.SCHEDULE_EXACT_ALARM');
    expect(blocked).not.toContain('android.permission.SCHEDULE_EXACT_ALARM');
    expect(requested).not.toContain('android.permission.USE_EXACT_ALARM');
    expect(blocked).toContain('android.permission.USE_EXACT_ALARM');
  });
});
