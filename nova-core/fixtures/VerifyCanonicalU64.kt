import java.io.File

// Offline reference only: no runtime, source-rights or financial authority.
fun parseCanonicalU64(input: String): String {
    if (input.isEmpty() || input.any { it !in '0'..'9' } ||
        (input.length > 1 && input[0] == '0')) return "INVALID"
    if (input.length > 20) return "OVERFLOW"
    return input.toULongOrNull()?.toString() ?: "OVERFLOW"
}

fun main(args: Array<String>) {
    val rows = File(args.single()).readLines(Charsets.UTF_8)
    check(rows.first() == "case\tinput\texpected")
    for (row in rows.drop(1)) {
        val fields = row.split('\t')
        check(fields.size == 3)
        check(parseCanonicalU64(fields[1]) == fields[2]) { fields[0] }
    }
    for (invalid in listOf("1\n", "1\r", "1\t", "1\u0000", "١", " 0")) {
        check(parseCanonicalU64(invalid) == "INVALID")
    }
    println("Kotlin: ${rows.size - 1} shared vectors and 6 control cases passed")
}
