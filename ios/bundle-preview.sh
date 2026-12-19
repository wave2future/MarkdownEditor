#!/bin/sh
set -eu
cd "$SRCROOT/.."
dest="$TARGET_BUILD_DIR/$UNLOCALIZED_RESOURCES_FOLDER_PATH/Preview"
mkdir -p "$dest/fonts" "$dest/images"
cp renderer/images/jupiter.jpg "$dest/images/"
cp ios/preview.js node_modules/mermaid/dist/mermaid.min.js "$dest/"
cp node_modules/mermaid/LICENSE "$dest/Mermaid-LICENSE"
cp renderer/Welcome.md ios/preview.html renderer/markdown.js renderer/export.css node_modules/marked/lib/marked.umd.js node_modules/katex/dist/katex.min.js node_modules/katex/dist/katex.min.css "$dest/"
cp node_modules/katex/dist/fonts/*.woff2 "$dest/fonts/"
cp node_modules/katex/LICENSE "$dest/KaTeX-LICENSE"
cp node_modules/marked/LICENSE "$dest/Marked-LICENSE"
cp -R ios/Resources/*.lproj "$TARGET_BUILD_DIR/$UNLOCALIZED_RESOURCES_FOLDER_PATH/"
