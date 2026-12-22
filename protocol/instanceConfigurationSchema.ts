import * as z from 'zod/v4'

const segment = z
  .string()
  .min(1)
  .refine(
    (key) =>
      !['__extra', '__proto__', 'constructor', 'prototype'].includes(key),
    {
      message: 'Choose a configuration field name',
    }
  )
const configurationPath = z.array(segment).min(1).max(64)

export const instanceConfigurationEdit = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('set'),
    configuration_path: configurationPath,
    value: z
      .string()
      .describe('Field value in the parameter editor’s text representation'),
  }),
  z.object({
    action: z.literal('reset'),
    configuration_path: configurationPath,
  }),
])

export const instanceConfigurationEdits = z
  .array(instanceConfigurationEdit)
  .min(1)
  .max(200)

export type InstanceConfigurationEdit = z.infer<
  typeof instanceConfigurationEdit
>

export const parameterExposureEdit = z.object({
  configuration_path: configurationPath,
  input: z.boolean(),
  output: z.boolean(),
  choices: z
    .array(z.string())
    .min(1)
    .max(200)
    .nullable()
    .optional()
    .describe(
      'Custom choices for a text field. Null restores the native port type.'
    ),
})

export type ParameterExposureEdit = z.infer<typeof parameterExposureEdit>
