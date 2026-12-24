/**
 * Reads a launch setting from the environment. The `CORAL_<name>` variable
 * wins. The earlier `DEALIIX_<name>` variable is the fallback.
 *
 * @param name - Setting name without the `CORAL_` or `DEALIIX_` prefix.
 * @param env - Environment to read, `process.env` by default.
 * @returns The value, or `undefined` if neither variable is set.
 */
export function launchSetting(
  name: string,
  env: NodeJS.ProcessEnv = process.env
): string | undefined {
  return env[`CORAL_${name}`] ?? env[`DEALIIX_${name}`]
}
