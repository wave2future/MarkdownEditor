# Bo Markdown Android 签名与恢复

2026-12-19 首次发布，包名 `com.zmlkit.bomarkdown`，版本 1.0.0，versionCode 1，最低 Android 8.0。GitHub Release 使用独立标签 `android-v1.0.0`。本仓库公开，仅保存操作说明与公开指纹。

## 本地保存

- 工作目录为 `~/.android/bo-markdown-release/`，位于 WDSSD。签名库为 `upload.p12`，密码由同目录的 `password` 文件提供。PKCS12，别名 `bomarkdown`，RSA 3072。
- Mac 内置盘备份为 `~/Library/Application Support/Bo Markdown/SigningBackup/android-v1/upload.p12`。目录权限 700，文件权限 600。
- 密码独立保存在 macOS 登录钥匙串中，服务名为 `Bo Markdown Android Signing v1`，账户为 `bomarkdown`。恢复需要这台 Mac 的登录钥匙串或原密码文件。
- 证书 SHA-256 为 `c52fac1630fc3815b313fc42304b4ad4e37e735068ded4363d273c1e577bad23`。
- 签名库文件 SHA-256 为 `47efcefd6ba131f0cc75db9e302b5f1e9af2e30098f66d148bcf6ebe461edb0a`。
- 首次备份已逐字节比对，并从钥匙串读回密码，用内置盘副本重新签名临时 APK，证书指纹与发布包一致。两份文件位于不同磁盘，无异地备份。

## 恢复和更新

原件不可用时，先在用户私有目录创建新的恢复目录，使用 `umask 077`，复制内置盘的签名库并核对文件哈希。在“钥匙串访问”中查找上述服务，授权读取对应密码并保存在恢复目录的 password 文件中。不要将密码写入命令行参数、仓库、日志或 Release。用恢复目录替换下方 keys 的值。覆盖安装须沿用同一证书并递增 versionCode。

使用 JDK 17、Android SDK 36 和 Build Tools 36.0.0。在仓库根目录执行，确保 npm 依赖已安装。以下命令不会生成新密钥。

```sh
set -eu
keys="$HOME/.android/bo-markdown-release"
tools="$ANDROID_HOME/build-tools/36.0.0"
android/gradlew -p android assembleRelease
mkdir -p dist
"$tools/apksigner" sign --ks "$keys/upload.p12" --ks-key-alias bomarkdown --ks-pass "file:$keys/password" --out dist/Bo.Markdown.1.0.0.Android.apk android/build/outputs/apk/release/*unsigned.apk
"$tools/apksigner" verify --verbose --print-certs dist/Bo.Markdown.1.0.0.Android.apk
shasum -a 256 dist/Bo.Markdown.1.0.0.Android.apk
```

首次包使用本机 aapt2 覆盖 Gradle 下载项，构建参数为 `--offline -Pandroid.aapt2FromMavenOverride="$ANDROID_HOME/build-tools/36.0.0/aapt2" -x lintVitalRelease`。发布前核对证书并在设备上覆盖安装验证。只上传签名 APK 和校验值，保留桌面版 latest 指向。
