#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/../.."
node_modules/.bin/electron-builder --mac mas --arm64 --config scripts/mas/build.cjs
archive="dist/store/Mac.xcarchive"
app="$archive/Products/Applications/Bo Markdown.app"
if [[ -e "$archive" ]]; then echo "Move existing archive first"; exit 1; fi
mkdir -p "$archive/Products/Applications"
ditto "dist/store/pkg/mas-arm64/Bo Markdown.app" "$app"
identity="${MAC_SIGN_IDENTITY:-Apple Development}"
sign() { codesign --force --sign "$identity" --timestamp=none "$@"; }
frameworks="$app/Contents/Frameworks"
find "$frameworks" -type f -name '*.dylib' -exec codesign --force --sign "$identity" --timestamp=none {} \;
for item in "$frameworks"/*.framework; do sign "$item"; done
for item in "$frameworks"/*.app "$app"/Contents/Library/LoginItems/*.app; do sign --entitlements scripts/mas/inherit.plist "$item"; done
sign --entitlements scripts/mas/entitlements.plist "$app"
codesign --verify --deep --strict "$app"
python3 - "$archive" "$app" <<'PY'
import datetime, pathlib, plistlib, sys
archive,app=map(pathlib.Path,sys.argv[1:])
info=plistlib.loads((app/'Contents/Info.plist').read_bytes())
props={k:info[k] for k in ['CFBundleIdentifier','CFBundleShortVersionString','CFBundleVersion']}
props.update(ApplicationPath='Applications/'+app.name,Architectures=['arm64'],Team='WWT3T9JUN6',SigningIdentity='Apple Development')
(archive/'Info.plist').write_bytes(plistlib.dumps(dict(ApplicationProperties=props,ArchiveVersion=2,CreationDate=datetime.datetime.utcnow(),Name=app.stem,SchemeName=app.stem)))
PY
