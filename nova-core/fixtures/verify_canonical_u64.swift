import Foundation

// Offline reference only: no runtime, source-rights or financial authority.
func parseCanonicalU64(_ input: String) -> String {
    let bytes = input.utf8
    guard !bytes.isEmpty, bytes.allSatisfy({ $0 >= 48 && $0 <= 57 }),
          !(bytes.count > 1 && bytes.first == 48) else { return "INVALID" }
    guard bytes.count <= 20, let value = UInt64(input) else { return "OVERFLOW" }
    return String(value)
}

let fixture = try String(contentsOfFile: CommandLine.arguments[1], encoding: .utf8)
let rows = fixture.split(separator: "\n", omittingEmptySubsequences: true)
precondition(rows.first == "case\tinput\texpected")
for row in rows.dropFirst() {
    let fields = row.split(separator: "\t", omittingEmptySubsequences: false)
    precondition(fields.count == 3)
    precondition(parseCanonicalU64(String(fields[1])) == fields[2], String(fields[0]))
}
for invalid in ["1\n", "1\r", "1\t", "1\0", "١", " 0"] {
    precondition(parseCanonicalU64(invalid) == "INVALID")
}
print("Swift: \(rows.count - 1) shared vectors and 6 control cases passed")
