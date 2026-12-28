const { join } = require('node:path')
const { existsSync } = require('node:fs')
const { execFileSync } = require('node:child_process')
const { FusesPlugin } = require('@electron-forge/plugin-fuses')
const { FuseV1Options, FuseVersion } = require('@electron/fuses')
const { name, productName, build } = require('./package.json')

// Linux packages expose /usr/bin/coral and point it at the case-sensitive binary.
const linuxPackage = { name, bin: productName }

const backend = join(__dirname, 'dist-electron', 'node-backend')
const keychainProfile = process.env.CORAL_MAC_NOTARY_PROFILE

module.exports = {
  hooks: {
    prePackage: async (_config, platform, arch) => {
      if (platform !== process.platform || arch !== process.arch)
        throw new Error(
          'Package Coral on the target platform and architecture.'
        )
      if (!existsSync(join(backend, 'LICENSE.node')))
        throw new Error(
          'Run npm run build with an official Node distribution before packaging.'
        )
    },
  },
  packagerConfig: {
    appBundleId: build.appId,
    // Detached workers use the bundled Node executable outside app.asar.
    extraResource: [backend],
    asar: { unpack: '**/node-pty/**/{spawn-helper,*.dll,*.exe}' },
    // Packager visits parent directories first. Regexes retain its built-in
    // exclusions and production dependency pruning.
    ignore: [
      /^\/dist-electron\/node-backend(?:\/|$)/,
      /^\/(?!package\.json$|(?:dist|dist-electron|node_modules|schemas|electron)(?:\/|$))/,
      /^\/electron\/(?!assets$|assets\/coral-orange\.png$)/,
      /^\/schemas\/(?!desktop$|(?:desktop\/)?[^/]+\.schema\.json$)/,
      /^\/dist-electron\/.*(?:\.test\.js|\.map)$/,
      /^\/node_modules\/\./,
      /\/\.env(?:\.|$)/,
    ],
    ...(process.platform === 'darwin' && {
      icon: './electron/assets/coral.icns',
      // Sign after Packager renames Electron and writes Coral's final plist.
      osxSign: {
        continueOnError: false,
        // A notary profile selects Forge's Developer ID and hardened runtime defaults.
        ...(!keychainProfile && {
          identity: '-',
          identityValidation: false,
          optionsForFile: () => ({ timestamp: 'none', hardenedRuntime: false }),
        }),
      },
      ...(keychainProfile && { osxNotarize: { keychainProfile } }),
    }),
  },
  rebuildConfig: {},
  makers: [
    {
      name: '@electron-forge/maker-squirrel',
      config: { name },
    },
    {
      name: '@electron-forge/maker-zip',
      platforms: ['darwin'],
    },
    {
      name: '@electron-forge/maker-deb',
      config: {
        options: {
          ...linuxPackage,
          icon: './electron/assets/coral-orange.png',
        },
      },
    },
    {
      name: '@electron-forge/maker-rpm',
      config: { options: linuxPackage },
    },
    {
      name: '@electron-forge/maker-dmg',
      config: () => {
        const background = join(__dirname, 'out', 'dmg-background.png')
        execFileSync('swift', ['scripts/dmg-background.swift', background], {
          stdio: 'inherit',
        })
        return { background, format: 'ULFO' }
      },
    },
  ],
  plugins: [
    {
      name: '@electron-forge/plugin-auto-unpack-natives',
      config: {},
    },
    // Fuses are used to enable/disable various Electron functionality
    // at package time, before code signing the application
    new FusesPlugin({
      version: FuseVersion.V1,
      [FuseV1Options.RunAsNode]: false,
      [FuseV1Options.EnableCookieEncryption]: true,
      [FuseV1Options.EnableNodeOptionsEnvironmentVariable]: false,
      [FuseV1Options.EnableNodeCliInspectArguments]: false,
      [FuseV1Options.EnableEmbeddedAsarIntegrityValidation]: true,
      [FuseV1Options.OnlyLoadAppFromAsar]: true,
    }),
  ],
}
