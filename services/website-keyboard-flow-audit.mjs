import { z } from 'zod';

const control = z.object({
  id: z.string().min(1).max(120),
  role: z.enum(['button', 'link', 'textbox', 'checkbox', 'radio', 'combobox', 'menuitem', 'tab', 'other']),
  accessible_name: z.string().max(240),
  visible: z.boolean(),
  disabled: z.boolean(),
  tab_index: z.number().int().min(-1).max(32767),
}).strict();

export default {
  slug: 'website-keyboard-flow-audit',
  name: 'Website Keyboard Flow Audit',
  category: 'Accessibility QA',
  description: 'Audit a supplied interactive-control sequence for unnamed controls, positive tab indexes, unreachable focus targets and duplicate role/name pairs; returns actionable findings without fetching a site.',
  schema: z.object({ controls: z.array(control).min(1).max(500) }).strict(),
  example: { controls: [
    { id: 'menu', role: 'button', accessible_name: 'Open menu', visible: true, disabled: false, tab_index: 0 },
    { id: 'search', role: 'textbox', accessible_name: '', visible: true, disabled: false, tab_index: 0 },
    { id: 'save', role: 'button', accessible_name: 'Save', visible: false, disabled: false, tab_index: 0 },
    { id: 'help', role: 'link', accessible_name: 'Help', visible: true, disabled: false, tab_index: 5 },
  ] },
  expected: {
    summary: { control_count: 4, keyboard_reachable_count: 3, unnamed_count: 1, positive_tab_index_count: 1, unreachable_count: 1, duplicate_name_group_count: 0 },
    findings: [
      { control_id: 'help', type: 'positive_tab_index', detail: 'Positive tabindex can create an unexpected focus order.' },
      { control_id: 'save', type: 'not_keyboard_reachable', detail: 'Control is hidden, disabled, or removed from sequential keyboard focus.' },
      { control_id: 'search', type: 'missing_accessible_name', detail: 'Interactive control has no accessible name.' },
    ],
    focus_order: ['help', 'menu', 'search'],
    duplicate_name_groups: [],
  },
  run({ controls }) {
    const findings = [];
    const keys = new Map();
    const reachable = controls.filter(item => item.visible && !item.disabled && item.tab_index >= 0);
    for (const item of controls) {
      if (!item.accessible_name.trim()) findings.push({ control_id: item.id, type: 'missing_accessible_name', detail: 'Interactive control has no accessible name.' });
      if (item.tab_index > 0) findings.push({ control_id: item.id, type: 'positive_tab_index', detail: 'Positive tabindex can create an unexpected focus order.' });
      if (!item.visible || item.disabled || item.tab_index < 0) findings.push({ control_id: item.id, type: 'not_keyboard_reachable', detail: 'Control is hidden, disabled, or removed from sequential keyboard focus.' });
      if (item.accessible_name.trim()) {
        const key = `${item.role}\0${item.accessible_name.trim().toLowerCase()}`;
        keys.set(key, [...(keys.get(key) ?? []), item.id]);
      }
    }
    const duplicate_name_groups = [...keys].filter(([, ids]) => ids.length > 1)
      .map(([key, ids]) => ({ role: key.split('\0')[0], accessible_name: key.split('\0')[1], control_ids: ids }));
    duplicate_name_groups.forEach(group => group.control_ids.forEach(id => findings.push({ control_id: id,
      type: 'duplicate_role_name', detail: `Shares role and accessible name with ${group.control_ids.filter(other => other !== id).join(', ')}.` })));
    findings.sort((a, b) => a.control_id.localeCompare(b.control_id) || a.type.localeCompare(b.type));
    const focus_order = [...reachable.filter(item => item.tab_index > 0).sort((a, b) => a.tab_index - b.tab_index),
      ...reachable.filter(item => item.tab_index === 0)].map(item => item.id);
    return { summary: { control_count: controls.length, keyboard_reachable_count: reachable.length,
      unnamed_count: controls.filter(item => !item.accessible_name.trim()).length,
      positive_tab_index_count: controls.filter(item => item.tab_index > 0).length,
      unreachable_count: controls.filter(item => !item.visible || item.disabled || item.tab_index < 0).length,
      duplicate_name_group_count: duplicate_name_groups.length }, findings, focus_order, duplicate_name_groups };
  },
};
