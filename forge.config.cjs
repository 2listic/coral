const { FusesPlugin } = require('@electron-forge/plugin-fuses')
const { FuseV1Options, FuseVersion } = require('@electron/fuses')
const { productName: installedAppName } = require('./package.json')

// Keep existing installed package IDs and executable names independent of npm.
const linuxPackage = { name: installedAppName, bin: installedAppName }

module.exports = {
  packagerConfig: {
    asar: { unpack: '**/node-pty/**/{spawn-helper,*.dll,*.exe}' },
    // Packager visits parent directories first. Regexes retain its built-in
    // exclusions and production dependency pruning.
    ignore: [
      /^\/(?!package\.json$|(?:dist|dist-electron|node_modules|schemas|electron)(?:\/|$))/,
      /^\/electron\/(?!assets$|assets\/coral-orange\.png$)/,
      /^\/schemas\/(?!desktop$|(?:desktop\/)?[^/]+\.schema\.json$)/,
      /^\/dist-electron\/.*(?:\.test\.js|\.map)$/,
      /^\/node_modules\/\./,
      /\/\.env(?:\.|$)/,
    ],
    ...(process.platform === 'darwin' && {
      icon: './electron/assets/coral.icns',
    }),
  },
  rebuildConfig: {},
  makers: [
    {
      name: '@electron-forge/maker-squirrel',
      config: { name: installedAppName.replace(/-/g, '_') },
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
      config: {
        background: './electron/assets/coral-white.png',
        format: 'ULFO',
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
