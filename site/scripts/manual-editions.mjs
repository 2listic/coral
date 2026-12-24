import catalog from '../src/data/manual.json' with { type: 'json' }

export const editions = [
  {
    id: 'coral-manual',
    title: 'Complete Coral manual',
    sections: catalog.sections,
  },
  ...catalog.sections
    .filter(({ id }) => id !== 'start')
    .map((section) => ({
      id: section.id,
      title: section.label,
      sections: [section],
    })),
]
