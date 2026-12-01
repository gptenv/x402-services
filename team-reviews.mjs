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

export const teamReviews = offers.map(({ slug, title, scope, catalogSlug, listing }) => ({
  title,
  scope,
  catalogSlug,
  details: 'https://' + slug + '.defcronyke.workers.dev/team-review',
  escrow: 'https://wurk.fun/store/' + listing,
}));
