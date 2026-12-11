import { expect, it } from 'vitest'
import { conditionFields, validateRunCondition } from './runCondition'

const text = (value: string, pattern = '[Anything]') => ({
  value,
  default_value: value,
  documentation: '',
  pattern,
  pattern_description: pattern,
})

it('keeps configuration keys intact and uses the domain of the effective input', () => {
  const path = ['parameters', 'run.mode']
  const fields = conditionFields(
    {
      parameters: { 'run.mode': text('pilot'), __extra: true },
      other: { 'run.mode': text('true', '[Bool]') },
    },
    [
      {
        path,
        type: 'selection',
        choices: ['pilot', 'full run'],
        input: true,
        output: false,
      },
    ]
  )
  expect(fields).toEqual([
    { path, value: 'pilot', choices: ['pilot', 'full run'] },
    { path: ['other', 'run.mode'], value: 'true', choices: ['true', 'false'] },
  ])
  expect(() =>
    validateRunCondition({ path, equals: 'full run' }, fields)
  ).not.toThrow()
  expect(() =>
    validateRunCondition({ path, equals: 'removed choice' }, fields)
  ).toThrow('accepted value')
  expect(() =>
    validateRunCondition({ path: ['run', 'mode'], equals: 'pilot' }, fields)
  ).toThrow('existing')
})

it('preserves exact strings, including an empty comparison value', () => {
  const fields = conditionFields({ tag: text('untitled') }, [])
  expect(() =>
    validateRunCondition({ path: ['tag'], equals: '' }, fields)
  ).not.toThrow()
})
