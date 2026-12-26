import { test, expect, TEST_USER, loginButton, logoutButton } from './fixtures'

test.describe('Auth', () => {
  test('login button advertises the login action when logged out', async ({
    unauthedPage: page,
  }) => {
    await expect(loginButton(page)).toHaveAttribute('title', 'Login')
    await expect(loginButton(page)).toBeEnabled()
  })

  test('user can log in with valid credentials', async ({
    unauthedPage: page,
  }) => {
    await loginButton(page).click()

    await expect(page.locator('#login-username')).toBeVisible()
    await page.locator('#login-username').fill(TEST_USER.username)
    await page.locator('#login-password').fill(TEST_USER.password)
    await page
      .locator('[data-testid="login-form"] button[type="submit"]')
      .click()

    await expect(logoutButton(page)).toHaveAttribute(
      'title',
      `Log out (${TEST_USER.username})`,
      { timeout: 10_000 }
    )
  })

  test('user can log out', async ({ authedPage: page }) => {
    await expect(logoutButton(page)).toHaveAttribute(
      'title',
      `Log out (${TEST_USER.username})`
    )

    await logoutButton(page).click()
    await expect(page.locator('.confirmation-modal')).toBeVisible()
    await page
      .locator('.confirmation-modal')
      .getByRole('button', { name: 'Logout' })
      .click()

    await expect(loginButton(page)).toHaveAttribute('title', 'Login', {
      timeout: 10_000,
    })
  })
})
