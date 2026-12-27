import schema from '../../../backends/python/configuration.schema.json'

// A view of the existing orchestrator tree for a workflow author. Machine
// settings stay private, so there is no list of host names to offer here.
const { Executables, Parameters } = schema.properties
const { executable } = schema.$defs
export const workflowProgramsSchema = {
  type: 'object',
  properties: { Executables, Parameters },
  required: ['Executables'],
  additionalProperties: false,
  $defs: {
    ...schema.$defs,
    executable: {
      ...executable,
      properties: {
        ...executable.properties,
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
