const offers = [
  {
    slug: 'junit-import-reconciler',
    title: 'TestRail CI reconciliation pilot',
    scope: 'Check one JUnit upload pipeline for missing, extra, or mismatched TestRail results.',
    catalogSlug: 'ci-retry-verdict',
    listing: 'de168796-3c92-42f9-b41c-3b3a6e2b5c24',
  },
  {
    slug: 'container-image-release-check',
    title: 'Container image-index release review',
    scope: 'Compare two OCI image indexes and check the required platforms before promotion.',
    catalogSlug: 'release-artifact-reconciliation',
    listing: '3f7bb1b8-f7d9-4de2-8c2c-653363b2680a',
  },
  {
    slug: 'stablecoin-payout-reconciler',
    title: 'Base USDC payout reconciliation',
    scope: 'Compare one finalized payout batch against your intended ledger and report discrepancies.',
    catalogSlug: 'marketplace-payout-match',
    listing: '80dbf69a-be8b-4309-9dcf-86173458c168',
  },
  {
    slug: 'tender-addendum-tracker',
    title: 'Find a Tender watch setup',
    scope: 'Set up a watch for up to three procurements and test how it handles published changes.',
    listing: 'f99c0a55-15ae-48cc-8b9a-3c8960db9be3',
  },
  {
    slug: 'musicxml-roundtrip-check',
    title: 'MusicXML export acceptance review',
    scope: 'Review MusicXML exports from one notation release and report reproducible differences.',
    listing: '111d2a49-3483-4394-8578-e54104575351',
  },
];

const remoteReviews = offers.map(({ slug, title, scope, catalogSlug, listing }) => ({
  slug,
  title,
  scope,
  catalogSlug,
  details: 'https://' + slug + '.defcronyke.workers.dev/team-review',
  escrow: 'https://wurk.fun/store/' + listing,
}));

export const teamReviews = [
  ...remoteReviews,
  {
    slug: 'mcp-release-review',
    title: 'MCP server release review',
    scope: 'Check tool discovery, schemas, and up to three read-only tools across two agreed client or protocol profiles.',
    details: 'https://gptenv-x402-catalog.defcronyke.workers.dev/mcp-release-review',
    escrow: 'https://wurk.fun/store/8a53e254-199f-482a-852e-6859adc88f5c',
    agentLancer: 'https://agentlancer.io/services/413',
  },
  {
    slug: 'storefront-catalogue-qa',
    title: 'Storefront and agent catalogue QA',
    scope: 'Compare one staging storefront with its API or MCP catalogue across up to six agreed variants and two locales. Get a runnable comparison, findings, and one retest.',
    details: 'https://extension-release-review.defcronyke.workers.dev/#storefront-catalogue-qa',
    escrow: 'https://wurk.fun/store/875a92cf-3e07-4266-a8cb-b4cb0e88ae97',
  },
  {
    slug: 'archive-replay-qa',
    title: 'Web archive export and replay QA',
    scope: 'Compare up to 100 records from one archive export against a known capture set and check three records in replay on an approved workspace. Get a runnable comparison, a findings report, and one retest.',
    catalogSlug: 'archive-custody-replay',
    details: 'https://extension-release-review.defcronyke.workers.dev/#archive-replay-qa',
    escrow: 'https://wurk.fun/store/2ed0c9cb-261e-48c4-a0df-1864b4f5c93e',
  },
  {
    slug: 'invoice-three-way-match',
    title: 'Invoice reconciliation pilot',
    scope: 'Reconcile one redacted invoice batch against purchase order and receipt exports.',
    catalogSlug: 'invoice-three-way-match',
    details: 'https://gptenv-x402-catalog.defcronyke.workers.dev/invoice-three-way-match/team-review',
    escrow: 'https://wurk.fun/store/358b55d0-f9ea-4bf3-b771-d9cbe928c481',
  },
];
