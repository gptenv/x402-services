import { z } from 'zod';

const id = z.string().min(1).max(80);

export default {
  slug: "archive-custody-replay",
  name: "Archive Custody Replay",
  category: "Archive operations",
  description: "Reconcile archive handoff offers with receiver acknowledgments and flag disputes and items awaiting acceptance.",
  schema: z.object({
    holdings: z.array(z.object({ item: id, custodian: id }).strict()).max(200),
    entries: z.array(z.discriminatedUnion('action', [
      z.object({ action: z.literal('offer'), event: id, item: id, from: id, to: id }).strict(),
      z.object({ action: z.literal('accept'), event: id, offer: id, by: id }).strict(),
      z.object({ action: z.literal('cancel'), event: id, offer: id, by: id }).strict(),
    ])).max(400),
  }).strict(),
  example: {
    holdings: [{ item: 'folio', custodian: 'archive' }],
    entries: [
      { action: 'offer', event: 'T1', item: 'folio', from: 'archive', to: 'studio' },
      { action: 'accept', event: 'T2', offer: 'T1', by: 'photo' },
      { action: 'accept', event: 'T3', offer: 'T1', by: 'studio' },
      { action: 'offer', event: 'T4', item: 'folio', from: 'studio', to: 'vault' },
    ],
  },
  expected: {
    holdings: [{ item: 'folio', custodian: 'studio' }],
    accepted: [{ offer: 'T1', acknowledgment: 'T3' }],
    pending: [{ offer: 'T4', item: 'folio', from: 'studio', to: 'vault' }],
    issues: [{ event: 'T2', reason: 'unexpected_actor', expected_actor: 'studio' }],
  },
  run({ holdings, entries }) {
    const current = new Map(holdings.map(holding => [holding.item, holding.custodian]));
    if (current.size !== holdings.length || new Set(entries.map(entry => entry.event)).size !== entries.length) {
      throw new Error('Initial item IDs and event IDs must each be unique.');
    }
    const open = new Map();
    const offeredItems = new Set();
    const accepted = [];
    const issues = [];
    for (const entry of entries) {
      const { event, action } = entry;
      if (action === 'offer') {
        const { item, from, to } = entry;
        const expected_actor = current.get(item);
        if (!expected_actor) issues.push({ event, reason: 'unknown_item' });
        else if (from !== expected_actor) issues.push({ event, reason: 'unexpected_actor', expected_actor });
        else if (from === to) issues.push({ event, reason: 'no_custodian_change' });
        else if (offeredItems.has(item)) issues.push({ event, reason: 'item_already_offered' });
        else {
          open.set(event, { offer: event, item, from, to });
          offeredItems.add(item);
        }
        continue;
      }
      const offer = open.get(entry.offer);
      if (!offer) {
        issues.push({ event, reason: 'no_open_offer' });
        continue;
      }
      const expected_actor = action === 'accept' ? offer.to : offer.from;
      if (entry.by !== expected_actor) {
        issues.push({ event, reason: 'unexpected_actor', expected_actor });
        continue;
      }
      open.delete(entry.offer);
      offeredItems.delete(offer.item);
      if (action === 'accept') {
        current.set(offer.item, offer.to);
        accepted.push({ offer: entry.offer, acknowledgment: event });
      }
    }
    return { holdings: [...current].map(([item, custodian]) => ({ item, custodian })), accepted, pending: [...open.values()], issues };
  },
};
