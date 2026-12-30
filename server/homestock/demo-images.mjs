// Self-hosted real store product photos for the demo items (added 29 Dec 2026 at Kelvin's request).
// Pure data, no imports, so migrations.mjs can use it without a cycle. Keep ';' and
// single quotes out of the URLs: the migration splits SQL on ';' and quotes them.
// SPEC.md records the photo and source page for each row.

export const slugify = (name) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
export const demoId = (name) => `demo_${slugify(name)}`

export const DEMO_IMAGES = {
  'Rolled oats (Uncle Tobys 1 kg)': '/homestock-photos/rolled-oats-uncle-tobys-1-kg.webp',
  'Spaghetti (San Remo 500 g)': '/homestock-photos/spaghetti-san-remo-500-g.webp',
  'Full cream milk 2 L': '/homestock-photos/full-cream-milk-2-l.webp',
  'Free range eggs 12 pack': '/homestock-photos/free-range-eggs-12-pack.webp',
  'Frozen peas 1 kg': '/homestock-photos/frozen-peas-1-kg.webp',
  'Quilton toilet paper 48 pack':
    '/homestock-photos/quilton-toilet-paper-48-pack.webp',
  'Colgate Total toothpaste 110 g': '/homestock-photos/colgate-total-toothpaste-110-g.webp',
  'Huggies Ultra Dry nappies size 4 (112)': '/homestock-photos/huggies-ultra-dry-nappies-size-4-112.webp',
  'Huggies baby wipes 3 x 80':
    '/homestock-photos/huggies-baby-wipes-3-x-80.webp',
  'Finish Quantum dishwasher tabs 80':
    '/homestock-photos/finish-quantum-dishwasher-tabs-80.webp',
  'OMO laundry liquid 4 L': '/homestock-photos/omo-laundry-liquid-4-l.webp',
  'Glad kitchen tidy bin bags 50':
    '/homestock-photos/glad-kitchen-tidy-bin-bags-50.webp',
  'Energizer AAA batteries 24 pack':
    '/homestock-photos/energizer-aaa-batteries-24-pack.webp',
}
