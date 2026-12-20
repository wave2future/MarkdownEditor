# Bo Markdown for iPhone and iPad

The iPhone app opens the most recent local document in preview mode. On first launch it creates a sample with inline fractions and a four-line calculation. The folder menu creates a document or imports a UTF-8 copy. Editing saves the copy locally. Use Share in preview to export the Markdown file.

Run `npm install` from the repository root, then open `ios/MarkdownEditor.xcodeproj` in Xcode. Select the MarkdownEditor scheme and an iPhone running iOS 17 or later. For a physical device, use a development team with access to the bundle identifier or set a personal identifier.

The build copies Marked, KaTeX, fonts and the shared renderer into the app. Rendering works offline. The iPhone app does not sync with the desktop library. Mermaid diagrams render locally. Linked local images are not imported with a document.

Open a Markdown file from another app via the system Open In menu. The editor imports a local copy and previews it. Imports and saves derive the local filename from the first line, keeping letters, numbers and word spaces. An empty title keeps the existing name. Duplicate names receive a numeric suffix. The source document stays unchanged.

Run the filename tests with `swiftc ios/DocumentNames.swift ios/Tests/main.swift -o /tmp/test-names && /tmp/test-names`.

## Interface language

The app follows the system language by default. Select the globe in the sidebar or Language in the Documents menu to choose one of 30 languages. The choice persists across launches. System file and share dialogs use the system settings. Arabic and Hebrew mirror the sidebar and its resize gesture. The Welcome example stays in English. Preview paragraphs detect their own direction, while code and equations remain left to right.

To check the localization files included in a simulator build, run these commands from the repository root after installing dependencies.

```sh
xcodebuild -project ios/MarkdownEditor.xcodeproj -scheme MarkdownEditor -sdk iphonesimulator -destination 'generic/platform=iOS Simulator' -derivedDataPath /tmp/bo-ios CODE_SIGNING_ALLOWED=NO build
swiftc ios/InterfaceLanguage.swift ios/Tests/LocalizationTests.swift -o /tmp/test-languages
/tmp/test-languages /tmp/bo-ios/Build/Products/Debug-iphonesimulator/MarkdownEditor.app
```
