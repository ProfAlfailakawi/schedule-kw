import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { windowsScheduleCard } from '../src/utils/scheduleWindowsLive';
const now = Date.parse('2026-12-16T12:00:00+03:00');
const rows = [{ status: 'returned', round: 2, updatedAt: '2026-12-16T08:00:00Z' },
  { status: 'committee', round: 2, updatedAt: '2026-12-16T08:00:00Z' }];
for (const line of readFileSync('apple/NativeTests/Fixtures/jadwal-audience-contract.tsv', 'utf8').trim().split('\n')) {
  const [role, audience] = line.split('\t');
  if (audience === 'none') assert.equal(windowsScheduleCard(role, rows, '2026-12-17', now, []), null);
}
const first = windowsScheduleCard('departmentHead', rows, '2026-12-17', now, [])!;
assert.equal(first.key, 'path:returned:2');
assert.equal(windowsScheduleCard('departmentHead', rows, '2026-12-17', now, [first.key])?.key.startsWith('inbox:'), true);
assert.equal(windowsScheduleCard('departmentHead', [{ status: 'returned', round: 3 }], '2026-12-17', now, [first.key])?.key, 'path:returned:3');
assert.equal(windowsScheduleCard('dean', rows, '2027-01-30', now, []), null);
assert.equal(windowsScheduleCard('dean', rows, '2026-12-17', now, [])?.detail, '0 / 2');
const accepted = windowsScheduleCard('standard', [{ status: 'accepted', updatedAt: new Date(now - 599000).toISOString() }], '', now, []);
assert.equal(accepted?.expiresAt, now + 1000);
const moving = windowsScheduleCard('standard', [{ status: 'committee', updatedAt: new Date(now - 21599000).toISOString() }], '', now, []);
assert.equal(moving?.expiresAt, now + 1000);
console.log('Schedule desktop live card checks passed');
