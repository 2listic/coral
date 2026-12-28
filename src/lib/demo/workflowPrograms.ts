import schema from '../../../backends/python/configuration.schema.json'

// A view of the existing orchestrator tree for a workflow author. Machine
// settings stay private, so there is no list of host names to offer here.
const { Executables, 'Default node settings': defaults } = schema.properties
const { executable } = schema.$defs
const environments = structuredClone(executable.properties.environments)
const environmentTarget = environments.additionalProperties.properties.target
Reflect.deleteProperty(environmentTarget.properties.value, 'x-coral-keys-of')
environmentTarget.properties.value.description =
  'Enter the execution environment name.'
export const workflowProgramsSchema = {
  type: 'object',
  properties: { Executables, 'Default node settings': defaults },
  required: ['Executables'],
  additionalProperties: false,
  $defs: {
    ...schema.$defs,
    executable: {
      ...executable,
      properties: {
        ...executable.properties,
        environments,
        target: {
          ...executable.properties.target,
          properties: {
            value: {
              description: 'Enter the execution host name, for example local.',
            },
          },
        },
      },
    },
  },
}
