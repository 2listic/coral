import { check, editors, encode, fail } from './core.mjs'
import { call, hostScript } from './machine.mjs'
import { parameterText, parsePrm, parseTemplate } from './parameters.mjs'
import { checkValues } from './values.mjs'
// The same file-side helpers run under SSH and the optional Linux sandbox.
// Only their source crosses the wire. No orchestrator is installed on the host.

async function access(t, program, root, fields) {
  const { stdout } = await call(t, [...hostScript(program + '_access'), root], {
    input: JSON.stringify(fields),
  })
  const { error, result } = JSON.parse(stdout)
  if (error) fail(error.code, error.message)
  return result
}

export async function archive(
  l,
  { operation, workflow_name, expected_revision, network }
) {
  const fields = { operation, workflow_name, expected_revision }
  if (operation === 'write_workflow') {
    fields.content = encode(network)
    if (Buffer.byteLength(fields.content) > 4 * 1024 * 1024)
      fields.content = JSON.stringify(network)
  }
  const result = await access(l.host, 'archive', l.directory, fields)
  if (operation === 'read_workflow')
    check(
      result.network.registries ? 'workflow-v1' : 'network',
      result.network,
      'invalid_network'
    )
  return result
}

export function parameterFile(t, name, template, fields = {}) {
  const root = name.startsWith('{workflowdir}/')
    ? t.workflow_directory
    : t.directory
  const parts = name.replace(/^\{(?:workdir|workflowdir)\}\//, '').split('/')
  return access(t, 'parameter', root, {
    operation: 'read_parameter_file',
    parts,
    template,
    parameter_directory:
      root === t.directory ? t.parameter_directory : undefined,
    ...fields,
  })
}

export async function parameters(t, r, file, nativeSettings) {
  const template = t.parameter_generator && r.operation === 'read_parameters'
  const { content, revision, format } = await parameterFile(
    t,
    r.resource_id,
    template
  )
  const tree = template
    ? parseTemplate(file, content).tree
    : format === 'prm'
      ? parsePrm(content)
      : JSON.parse(content)
  check('parameters', tree, 'invalid_parameters')
  if (r.operation === 'read_parameters')
    return { parameters: editors(tree), revision }
  if (revision !== r.expected_revision)
    fail('parameter_conflict', 'Parameters changed. Reopen them before saving.')
  const edited = nativeSettings(tree, r.parameters)
  checkValues(editors(edited), t.name)
  const written = await parameterFile(t, r.resource_id, false, {
    operation: 'write_parameter_file',
    expected_revision: revision,
    parameter_format: format,
    parameter_content:
      JSON.stringify(tree) === JSON.stringify(edited)
        ? content
        : parameterText(edited, format === 'prm' ? 'parameters.prm' : file),
  })
  return { revision: written.revision }
}
