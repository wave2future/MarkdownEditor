# Markdown Editor for iPhone

The iPhone app opens the most recent local document in preview mode. On first launch it creates a sample with inline fractions and a four-line calculation. The folder menu creates a document or imports a UTF-8 copy. Editing saves the copy locally. Use Share in preview to export the Markdown file.

Run `npm install` from the repository root, then open `ios/MarkdownEditor.xcodeproj` in Xcode. Select the MarkdownEditor scheme and an iPhone running iOS 17 or later. For a physical device, use a development team with access to the bundle identifier or set a personal identifier.

The build copies Marked, KaTeX, fonts and the shared renderer into the app. Rendering works offline. The iPhone app does not sync with the desktop library. Mermaid diagrams appear as source code and linked local images are not imported with a document.
