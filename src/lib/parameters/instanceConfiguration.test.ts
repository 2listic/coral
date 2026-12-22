import { describe, expect, it } from 'vitest'

import { patchInstanceConfiguration } from '../../../protocol/instanceConfiguration'
import { instanceConfigurationEdits } from '../../../protocol/instanceConfigurationSchema'
import type { ParameterLeaf } from '../types/parameterTypes'
import {
  prepareInstanceConfiguration,
  prepareParameterExposure,
} from './instanceConfiguration'

const integer = (value: string): ParameterLeaf => ({
  value,
  default_value: value,
  pattern: '[Integer]',
  pattern_description: '[Integer]',
  documentation: '',
})

describe('parameter exposure edits', () => {
  it('changes a text field into a dropdown and can restore the native type', () => {
    const parameters = {
      format: {
        ...integer('yaml'),
        pattern: '[Anything]',
        pattern_description: '[Anything]',
      },
    }
    const edit = { configuration_path: ['format'], input: true, output: false }
    const dropdown = prepareParameterExposure(parameters, [], {
      ...edit,
      choices: ['yaml', 'json'],
    })
    expect(dropdown).toEqual([
      {
        path: ['format'],
        input: true,
        output: false,
        type: 'selection',
        choices: ['yaml', 'json'],
      },
    ])
    expect(
      prepareParameterExposure(parameters, dropdown, {
        ...edit,
        choices: null,
      })
    ).toEqual([
      { path: ['format'], input: true, output: false, type: 'string' },
    ])
    expect(() =>
      prepareParameterExposure(parameters, dropdown, {
        ...edit,
        choices: ['json'],
      })
    ).toThrow('Select one of the listed choices')
    expect(parameters.format.value).toBe('yaml')
  })
})

describe('instance configuration edits', () => {
  it('resets one override, keeps its sibling, and restores the inherited value', () => {
    const inherited = {
      mesh: { dimension: integer('3'), cells: integer('10') },
    }
    const overrides = { mesh: { dimension: 2, cells: '20' } }
    const effective = {
      mesh: { dimension: integer('2'), cells: integer('20') },
    }

    const proposal = prepareInstanceConfiguration(
      overrides,
      inherited,
      effective,
      [],
      [{ action: 'reset', configuration_path: ['mesh', 'dimension'] }],
      []
    )

    expect(proposal.overrides).toEqual({ mesh: { cells: '20' } })
    expect(proposal.effective).toEqual({
      mesh: {
        dimension: inherited.mesh.dimension,
        cells: effective.mesh.cells,
      },
    })
    expect(overrides.mesh.dimension).toBe(2)
    expect(effective.mesh.dimension.value).toBe('2')

    expect(
      patchInstanceConfiguration(proposal.overrides, [
        { action: 'reset', configuration_path: ['mesh', 'cells'] },
      ])
    ).toEqual({})
  })

  it('rejects occupied fields and section replacement without changing the original', () => {
    const overrides = { mesh: { dimension: '2' } }
    const effective = { mesh: { dimension: integer('2') } }
    const edit = {
      action: 'set' as const,
      configuration_path: ['mesh', 'dimension'],
      value: '3',
    }
    expect(() =>
      prepareInstanceConfiguration(
        overrides,
        {},
        effective,
        [edit.configuration_path],
        [edit],
        []
      )
    ).toThrow('This field receives its value through a graph input')
    expect(() =>
      patchInstanceConfiguration(overrides, [
        { ...edit, configuration_path: ['mesh', 'cells'] },
        { ...edit, configuration_path: ['mesh'] },
      ])
    ).toThrow('Select a field inside this section')
    expect(overrides).toEqual({ mesh: { dimension: '2' } })
    expect(
      instanceConfigurationEdits.safeParse([
        { ...edit, configuration_path: ['__extra'] },
      ]).success
    ).toBe(false)
  })
})
