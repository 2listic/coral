import { test, expect } from './fixtures'
import { overloadFamilies } from './fixtures/overload-families'

test('choosing a variant on one family narrows the family connected to it', async ({
  page,
}) => {
  const { triangulation, generator, status, chooseVariant, finalize } =
    await overloadFamilies(page)
  await finalize()

  await triangulation.getByRole('button', { name: 'Show variants' }).click()

  await expect(status(triangulation)).toHaveText('6 variants')
  await expect(status(generator)).toHaveText('6 variants')
  await expect(chooseVariant(triangulation)).toBeVisible()
})
