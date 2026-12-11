export type SelectionValue = { choices: string[]; value: string }

export function validateSelection({ choices, value }: SelectionValue): void {
  if (!choices.length || choices.some((choice) => !choice.trim()))
    throw new Error('Enter at least one choice and give every choice a name.')
  if (new Set(choices).size !== choices.length)
    throw new Error('Each choice must have a distinct name.')
  if (!choices.includes(value))
    throw new Error('Select one of the listed choices.')
}
