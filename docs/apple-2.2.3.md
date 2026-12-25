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

## Universal iOS build 4

Xcode uploaded 2.2.3 (4) on December 19 at 20:48:45 Eastern. This build
adds iPad to the supported device families, supports all four iPad
orientations and uses device-specific labels in the sidebar. It leaves
the macOS build unchanged. The local receipt is dist/store/ios4-upload.log
with SHA-256 `76a263b2c70feb98c478881a1c9a0ed0fda8094e0963cc042ea8a1c21d64c997`.

The independently fetched annotated tag `v2.2.3-build.4` and branch
`release/v2.2.3-build.4` both resolved to
`756db447c60decfab24239bec11fcd3d6ddae32e`. The project records version
2.2.3, build 4, with no gitlinks. After fetching tags, restore using
`git worktree add --detach ../bo-universal v2.2.3-build.4`.

The local Bo-Markdown-220.zip contains the 11-language screenshot sets
for iPhone, Mac, iPad and Duo. The manifest records each PNG's hash,
dimensions and order. Upload the iPad files at 2064 × 2752. Use the single
iPhone Duo group for both open landscape (01, 04, 05 at 2853 × 2007) and
closed portrait (02, 03 at 1398 × 2034). The archive is a local export
and does not track App Store Connect upload status.

## macOS build 5

Xcode uploaded Bo Markdown 2.2.3 (5) to 6849707922 at 21:03:08 Eastern
on December 24, 2026. The receipt in dist/mas-fix/dist/store/mac5-upload.log
has SHA-256 `631ed16415df6a534f367773bc4644da926ac3b1d26957cd5de76d7c262b2123`.
Electron symbol upload warnings remain. The archive and installer are
local files under dist/mas-fix/dist/store and are separate from source.

An independent GitHub fetch verified annotated tag `v2.2.3-build.5` and
branch `release/v2.2.3-build.5` at `bbf31840345d0211027d90e3c02f61e8497d641c`,
including the MAS version and build number. There are no gitlinks.
Restore with `git fetch origin --tags` and
`git worktree add --detach ../bo-mac5 v2.2.3-build.5`, then use the
archive procedure above.
