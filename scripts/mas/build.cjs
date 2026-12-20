// Build the MAS runtime separately from the website DMG. archive.sh signs the copy.
const { build } = require('../../package.json')
module.exports = {
  ...build,
  appId: 'com.zmlkit.markdowneditor',
  buildVersion: '3',
  extraMetadata: { version: '2.2.3' },
  directories: { output: 'dist/store/pkg' },
  mac: { ...build.mac, target: ['mas'] },
  mas: { identity: null }
}
