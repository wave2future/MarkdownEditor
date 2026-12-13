// Run from the repository root with swiftc ios/DocumentNames.swift ios/Tests/main.swift -o /tmp/test-names && /tmp/test-names
import Foundation

precondition(DocumentNames.title("### **中文 / English**   123！✅\r\n第二行") == "中文 English 123")
precondition(DocumentNames.title("# ../目录:标题?*") == "目录标题")
precondition(DocumentNames.title("🚀 !!!\n正文") == "")
precondition(DocumentNames.title("\n# 第二行") == "")
precondition(DocumentNames.title("## Café École") == "Café École")
precondition(DocumentNames.title(String(repeating: "字", count: 100)).utf8.count <= 220)

let manager = FileManager.default
let folder = manager.temporaryDirectory.appendingPathComponent(UUID().uuidString, isDirectory: true)
try manager.createDirectory(at: folder, withIntermediateDirectories: false)
defer { try? manager.removeItem(at: folder) }
let first = folder.appendingPathComponent("周报.md")
let draft = folder.appendingPathComponent("未命名.md")
try Data("old".utf8).write(to: first)
try Data("new".utf8).write(to: draft)
let renamed = try DocumentNames.rename(draft, for: "# 周报")
precondition(renamed.lastPathComponent == "周报 2.md")
let repeated = try DocumentNames.rename(renamed, for: "# 周报\n修改正文")
precondition(repeated == renamed)
let empty = try DocumentNames.rename(repeated, for: "# !!!")
precondition(empty == renamed)
let updated = try DocumentNames.rename(empty, for: "## 月报")
precondition(updated.lastPathComponent == "月报.md")
let original = try Data(contentsOf: first)
let saved = try Data(contentsOf: updated)
precondition(original == Data("old".utf8) && saved == Data("new".utf8))
precondition(!manager.fileExists(atPath: draft.path) && !manager.fileExists(atPath: renamed.path))
print("Document name tests passed")
