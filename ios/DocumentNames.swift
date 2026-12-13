import Foundation

enum DocumentNames {
    // Keep complete characters and allow room for the suffix and extension.
    static func clean(_ line: Substring) -> String {
        var name = ""
        var space = false
        for ch in line {
            if ch.isWhitespace {
                space = !name.isEmpty
                continue
            }
            guard ch.isLetter || ch.isWholeNumber else { continue }
            let piece = (space ? " " : "") + String(ch)
            guard name.utf8.count + piece.utf8.count <= 220 else { break }
            name += piece
            space = false
        }
        return name
    }

    static func title(_ text: String) -> String {
        clean(text.prefix { !$0.isNewline })
    }

    static func available(_ title: String, in folder: URL, keeping current: URL? = nil) -> URL {
        let manager = FileManager.default
        var index = 1
        while true {
            let name = index == 1 ? title : "\(title) \(index)"
            let candidate = folder.appendingPathComponent(name + ".md")
            if candidate == current || !manager.fileExists(atPath: candidate.path) {
                return candidate
            }
            index += 1
        }
    }

    static func rename(_ url: URL, for text: String) throws -> URL {
        let name = title(text)
        guard !name.isEmpty else { return url }
        let target = available(name, in: url.deletingLastPathComponent(), keeping: url)
        if target != url { try FileManager.default.moveItem(at: url, to: target) }
        return target
    }
}
