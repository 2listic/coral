const { readFileSync, readdirSync } = require('node:fs')
const { join } = require('node:path')
const Ajv2020 = require('ajv/dist/2020')

const directory = join(__dirname, '../../schemas')
// Register only the published contract globally. Discovery can repeat a schema ID.
const ajv = new Ajv2020({
  strictTypes: false,
  addUsedSchema: false,
}).addKeyword({
  keyword: 'x-coral-keys-of',
  type: 'string',
  schemaType: 'array',
  metaSchema: { type: 'array', items: { type: 'string' } },
  validate(path, value, _schema, context) {
    const section = path.reduce(
      (data, key) =>
        data && typeof data === 'object' && Object.hasOwn(data, key)
          ? data[key]
          : undefined,
      context.rootData
    )
    return (
      Boolean(section) &&
      typeof section === 'object' &&
      !Array.isArray(section) &&
      typeof section.value !== 'string' &&
      value !== '__extra' &&
      Object.hasOwn(section, value)
    )
  },
})
// Presentation hint only. Keep strict checking for all other keywords.
ajv.addKeyword({ keyword: 'x-coral-group', schemaType: 'string' })
const ids = new Map()
for (const name of readdirSync(directory)) {
  if (!name.endsWith('.schema.json')) continue
  const schema = JSON.parse(readFileSync(join(directory, name), 'utf8'))
  ajv.addSchema(schema)
  ids.set(name.replace('.schema.json', ''), schema.$id)
}
const desktop = JSON.parse(
  readFileSync(join(directory, 'desktop/frontend-settings.schema.json'), 'utf8')
)
ajv.addSchema(desktop)
ids.set('frontend-settings', desktop.$id)

function validator(name, fragment = '') {
  const validate = ajv.getSchema(ids.get(name) + fragment)
  if (!validate) throw new Error('Missing schema: ' + name + fragment)
  return validate
}

function configurationDiagnostic(entry) {
  if (entry?.configuration_schema === undefined) return
  const tree = validator('parameters')
  if (!tree(entry.configuration))
    return ajv.errorsText(tree.errors, { dataVar: 'configuration' })
  try {
    const schema = ajv.compile(entry.configuration_schema)
    if (!schema(entry.configuration))
      return ajv.errorsText(schema.errors, { dataVar: 'configuration' })
  } catch (error) {
    return error.message
  }
}

module.exports = {
  ajv,
  configurationDiagnostic,
  validator,
  schemaNames: [...ids.keys()],
}
