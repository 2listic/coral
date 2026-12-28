import { readFile, writeFile } from 'node:fs/promises'
import { format } from 'prettier'
import Ajv2020 from 'ajv/dist/2020.js'
import { frontendDefaults } from '../../electron/utils/frontendDefaults.js'
import { defaultShortcuts, shortcutSection } from '../../src/lib/shortcuts.js'

const frontend = JSON.parse(
  await readFile('schemas/desktop/frontend-settings.schema.json', 'utf8')
)
const parameters = JSON.parse(
  await readFile('schemas/parameters.schema.json', 'utf8')
)
const backend = JSON.parse(
  await readFile('backends/python/configuration.schema.json', 'utf8')
)
const defaults = frontendDefaults()
const example = { ...defaults, Shortcuts: shortcutSection(defaultShortcuts) }
const validator = new Ajv2020({ strictTypes: false }).addSchema(parameters)
const validate = validator.compile(frontend)
if (!validate(example)) throw new Error(validator.errorsText(validate.errors))

function table(headers: string[], rows: string[][]) {
  const row = (cells: string[]) =>
    '| ' +
    cells.map((cell) => cell.replaceAll('|', '&#124;')).join(' | ') +
    ' |'
  return [row(headers), row(headers.map(() => '---')), ...rows.map(row), '']
}

const frontendRows = Object.entries(frontend.properties).map(
  ([field, spec]) => {
    const { description } = spec as { description?: string }
    if ((field === 'Shortcuts' || field === 'Dashboard') && description)
      return [`\`${field}\``, 'See below', description]
    const leaf = defaults[field]
    if (
      !leaf ||
      typeof leaf !== 'object' ||
      typeof leaf.value !== 'string' ||
      typeof leaf.documentation !== 'string'
    )
      throw new Error(`Missing frontend default or help for ${field}`)
    return [
      `\`${field}\``,
      leaf.value ? `\`${leaf.value}\`` : 'Empty',
      leaf.documentation,
    ]
  }
)

const backendSections = [
  ['Root', backend],
  ['General', backend.properties.General],
  ['Directory overrides', backend.$defs.host.properties.directories],
  ['Default node settings', backend.properties['Default node settings']],
  ...['Read JSON field', 'Selection', 'Transfer'].map((name) => [
    name,
    backend.properties['Default node settings'].properties[name],
  ]),
  ...Object.entries(backend.$defs).filter(([, spec]) =>
    Object.keys((spec as { properties?: object }).properties ?? {}).some(
      (key) => key !== 'value' && key !== '__extra'
    )
  ),
] as [
  string,
  { properties: Record<string, { description?: string }>; required?: string[] },
][]

const pages = [
  {
    path: 'site/src/content/docs/manual/reference/frontend-settings.md',
    lines: [
      '---',
      'title: Frontend settings reference',
      '---',
      '',
      'These defaults apply to a fresh desktop profile. Environment variables supply initial backend values and older installations can inherit the theme and service URLs. The saved file is `frontend.config.json` in Electron’s user-data directory.',
      '',
      'Follow [desktop setup](/manual/platform/setup/) for the launch command and [configuration and profiles](/manual/platform/configuration/) for save destinations. See the [schema and example index](/manual/reference/formats/) for document structure.',
      '',
      ...table(['Setting', 'Default', 'Meaning'], frontendRows),
      '## Dashboard',
      '',
      'These preferences affect the [dashboard player](/manual/platform/dashboards/) on this device. The editor and saved workflow keep their original layout.',
      '',
      ...table(
        ['Setting', 'Default', 'Meaning'],
        Object.entries(defaults.Dashboard!).map(([name, leaf]) => [
          name,
          leaf.default_value,
          leaf.documentation,
        ])
      ),
      '## Shortcuts',
      '',
      'Mod is Command on macOS and Control on other systems. The desktop checks for conflicts with existing and reserved bindings.',
      '',
      ...table(
        ['Action', 'Default'],
        Object.entries(defaultShortcuts).map(([key, value]) => [
          key,
          `\`${value}\``,
        ])
      ),
      '## Importable example',
      '',
      'The example uses empty connection settings. Set the command and service URLs for your installation before saving. Import opens a draft for review. Each value is a string in a ParameterTree leaf. The app additionally checks command arrays, absolute paths, HTTP(S) URLs, ranges and shortcut conflicts.',
      '',
      '[Download frontend settings JSON](/manual/examples/frontend.config.json).',
      '',
    ],
  },
  {
    path: 'site/src/content/docs/manual/reference/orchestrator-settings.md',
    lines: [
      '---',
      'title: Coral orchestrator settings reference',
      '---',
      '',
      'This inventory comes from the Python orchestrator configuration schema and describes the compiled ParameterTree. See [Configure the Coral backend](/manual/backend/profiles/) for the concise source format and [SSH, Slurm and MPI](/manual/backend/remote-and-hpc/) for path ownership.',
      '',
      'Required marks structural requirements in the named section. The orchestrator also checks cross-field and runtime conditions, including host and port references. Discovery publishes the applicable schema and the configuration editor displays field help.',
      '',
      ...backendSections.flatMap(([section, spec]) => [
        '## ' + section,
        '',
        ...table(
          ['Setting', 'Required', 'Meaning'],
          Object.entries(spec.properties)
            .filter(([key]) => key !== '__extra' && key !== 'value')
            .map(([key, field]) => {
              const ref = (field as { $ref?: string }).$ref
              const description =
                field.description ??
                (ref && backend.$defs[ref.split('/').pop()!]?.description)
              if (!description)
                throw new Error(
                  `Missing orchestrator settings help for ${section}.${key}`
                )
              return [
                `\`${key}\``,
                spec.required?.includes(key) ? 'Yes' : '—',
                description,
              ]
            })
        ),
      ]),
    ],
  },
]

for (const { path, lines } of pages) {
  await publish(path, await format(lines.join('\n'), { parser: 'markdown' }))
}
await publish(
  'public/manual/examples/frontend.config.json',
  JSON.stringify(example, null, 2) + '\n'
)

async function publish(path: string, expected: string) {
  if (process.argv.includes('--check')) {
    if ((await readFile(path, 'utf8')) !== expected)
      throw new Error(`${path} is outdated. Run npm run docs:settings.`)
  } else {
    await writeFile(path, expected)
  }
}
