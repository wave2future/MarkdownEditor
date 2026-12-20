# Bo Markdown 2.2.3 (3)

Both builds were uploaded to App Store Connect record 6849707922 under
`com.zmlkit.markdowneditor` on December 19, 2026. TestFlight showed Missing
Compliance for both. No review submission was made. The website DMG keeps
its separate bundle identifier.

| Platform | Annotated tag | Backup branch | Source commit |
| --- | --- | --- | --- |
| iPhone | v2.2.3 | release/v2.2.3 | 94d6555dc8c3668a3aefc129af5388f1538c42cb |
| macOS arm64 | v2.2.3-build.3-macOS | release/v2.2.3-build.3-macOS | c71c3a5ce749344ed4d8afa63826925f21a27889 |

Both branches and peeled tags were fetched independently from GitHub and
matched the commits above. The Xcode project and scripts/mas/build.cjs
specify version 2.2.3 and build 3. Neither commit contains submodules.

To restore a separate source tree, run `git fetch origin --tags`, then
`git worktree add --detach ../bo-iphone v2.2.3` or
`git worktree add --detach ../bo-mac v2.2.3-build.3-macOS`.
Install npm dependencies before building. The Mac archive script runs
with `bash scripts/mas/archive.sh` and uses the Electron MAS runtime.
Xcode distribution used automatic signing with version management disabled.

## Upload receipts

Xcode reported Upload succeeded for both builds. Times are Eastern.
Local logs under dist/store have the following SHA-256 digests.

- iPhone 20:03:16 — bo-ios-upload2.log — `6b2b5928079b99f4962eab43477240260acfb52083b866f686087350e291ccf4`
- Mac 20:16:18 — mac-upload.log — `2377a00ca3981780dc819cfb3612ae5f5da9416a60a15235617f96b8f06b8688`

The Mac upload warned about missing Electron debugging symbols.
Archives, exported installer, screenshot bundles, logs and signing keys
are separate from Git backups. The installer signing identity is in the
local login keychain. Keep private keys out of this repository.

Both platforms received five screenshots per language across eleven
localizations. Availability was set to 174 regions excluding China mainland.
