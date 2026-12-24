// Playwright loads the config before it creates workers. Neither a developer's
// desktop nor an earlier launch alias should decide what a test connects to.
for (const name of [
  'BACKEND_COMMAND',
  'CONFIGURATION',
  'MCP_SOCKET',
  'SETTINGS_PRESET',
  'DEFAULT_SETTINGS_PRESET',
]) {
  delete process.env[`CORAL_${name}`]
  delete process.env[`DEALIIX_${name}`]
}
