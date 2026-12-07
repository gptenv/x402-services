import { z } from 'zod';

const manifest = z.object({
  permissions: z.array(z.string().min(1).max(240)).default([]),
  host_permissions: z.array(z.string().min(1).max(500)).default([]),
  optional_permissions: z.array(z.string().min(1).max(240)).default([]),
  optional_host_permissions: z.array(z.string().min(1).max(500)).default([]),
}).strict();

const sensitive = new Set(['debugger', 'nativeMessaging', 'webRequestBlocking', 'management', 'cookies', 'history', 'proxy', 'downloads']);
const broadHost = host => host === '<all_urls>' || /:\/\/\*\/\*$/.test(host) || /^\*:\/\//.test(host);

export default {
  slug: 'extension-permission-diff',
  name: 'Browser Extension Permission Diff',
  category: 'Browser extensions',
  description: 'Compare two browser extension permission manifests and classify new capabilities, broad host access and sensitive permission changes before release.',
  schema: z.object({ before: manifest, after: manifest }).strict(),
  example: {
    before: { permissions: ['storage'], host_permissions: ['https://docs.example/*'], optional_permissions: [], optional_host_permissions: [] },
    after: { permissions: ['storage', 'cookies'], host_permissions: ['<all_urls>'], optional_permissions: ['notifications'], optional_host_permissions: [] },
  },
  expected: {
    changes: [
      { scope: 'permissions', added: ['cookies'], removed: [] },
      { scope: 'host_permissions', added: ['<all_urls>'], removed: ['https://docs.example/*'] },
      { scope: 'optional_permissions', added: ['notifications'], removed: [] },
      { scope: 'optional_host_permissions', added: [], removed: [] },
    ],
    findings: [
      { type: 'broad_host_access_added', value: '<all_urls>', severity: 'high' },
      { type: 'sensitive_permission_added', value: 'cookies', severity: 'high' },
    ],
    summary: { added_count: 3, removed_count: 1, high_severity_count: 2, broad_host_access_count: 1 },
  },
  run({ before, after }) {
    const fields = ['permissions', 'host_permissions', 'optional_permissions', 'optional_host_permissions'];
    const changes = fields.map(scope => {
      const previous = new Set(before[scope]);
      const current = new Set(after[scope]);
      return { scope, added: [...current].filter(item => !previous.has(item)).sort(),
        removed: [...previous].filter(item => !current.has(item)).sort() };
    });
    const findings = [];
    for (const change of changes) for (const value of change.added) {
      if (change.scope.endsWith('host_permissions') && broadHost(value)) findings.push({ type: 'broad_host_access_added', value, severity: 'high' });
      if (!change.scope.endsWith('host_permissions') && sensitive.has(value)) findings.push({ type: 'sensitive_permission_added', value, severity: 'high' });
    }
    findings.sort((a, b) => a.type.localeCompare(b.type) || a.value.localeCompare(b.value));
    return { changes, findings, summary: {
      added_count: changes.reduce((sum, item) => sum + item.added.length, 0),
      removed_count: changes.reduce((sum, item) => sum + item.removed.length, 0),
      high_severity_count: findings.filter(item => item.severity === 'high').length,
      broad_host_access_count: findings.filter(item => item.type === 'broad_host_access_added').length,
    } };
  },
};
