import Foundation

/// Resolve strings from the selected language bundle so in-app changes also
/// apply to filenames and menus without a restart or global AppleLanguages edits.
struct InterfaceLanguage {
    let code: String
    let locale: Locale
    private let strings: Bundle

    static let supported = Bundle.main.localizations.filter { $0 != "Base" }.sorted()

    static func nativeName(_ code: String) -> String {
        let locale = Locale(identifier: code)
        return locale.localizedString(forIdentifier: code) ?? code
    }

    init(preference: String, bundle: Bundle = .main) {
        let preferred = bundle.preferredLocalizations.first ?? "en"
        let system = preference.isEmpty || !bundle.localizations.contains(preference)
        let selected = system ? preferred : preference
        code = selected
        locale = system ? .autoupdatingCurrent : Locale(identifier: selected)
        strings = bundle.url(forResource: selected, withExtension: "lproj")
            .flatMap { Bundle(url: $0) } ?? bundle
    }

    var isRTL: Bool { Locale.Language(identifier: code).characterDirection == .rightToLeft }

    func callAsFunction(_ key: String) -> String {
        strings.localizedString(forKey: key, value: key, table: nil)
    }
}
