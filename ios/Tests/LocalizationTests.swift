import Foundation

@main
enum LocalizationTests {
    static func main() throws {
        let bundle = Bundle(path: CommandLine.arguments[1])!
        let languages = "en zh-Hans zh-Hant ja ko fr de es pt-BR it ru hi id vi tr ar th pl nl uk ms sv da nb fi cs ro hu he el"
            .split(separator: " ").map(String.init)
        precondition(Set(bundle.localizations) == Set(languages))
        for preference in ["", "unsupported"] {
            precondition(InterfaceLanguage(preference: preference, bundle: bundle).code == bundle.preferredLocalizations.first)
        }

        func translations(_ language: String) throws -> [String: String] {
            let url = bundle.bundleURL.appendingPathComponent("\(language).lproj/Localizable.strings")
            return try PropertyListSerialization.propertyList(from: Data(contentsOf: url), format: nil) as! [String: String]
        }

        let english = try translations("en")
        precondition(!english.isEmpty)
        for code in languages {
            let language = InterfaceLanguage(preference: code, bundle: bundle)
            precondition(language.code == code && language.isRTL == ["ar", "he"].contains(code))
            precondition(InterfaceLanguage.nativeName(code) != code)
            let table = try translations(code)
            precondition(table.keys == english.keys, code)
            for (key, value) in table {
                precondition(!value.isEmpty && language(key) == value, "\(code) / \(key)")
            }
        }
        print("Verified \(languages.count) languages, \(english.count) strings each.")
    }
}
