// Build the MAS runtime separately from the website DMG. archive.sh signs the copy.
const { build } = require('../../package.json')
module.exports = {
  ...build,
  appId: 'com.zmlkit.markdowneditor',
  buildVersion: '5',
  extraMetadata: { version: '2.2.3' },
  directories: { output: 'dist/store/pkg' },
  mac: { ...build.mac, target: ['mas'], extendInfo: { ElectronTeamID: 'WWT3T9JUN6' } },
  mas: { identity: null }
}
