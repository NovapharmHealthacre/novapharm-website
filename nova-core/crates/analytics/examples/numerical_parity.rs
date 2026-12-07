//! Independent bounded signed arithmetic parity example.
fn calculate(op: &str, a: &[i64], b: &[i64]) -> Result<i64, &'static str> {
    if a.is_empty() || a.len() > 1024 || (op == "dot" && a.len() != b.len()) {
        return Err("INVALID");
    }
    let mut total = 0_i64;
    for (i, &x) in a.iter().enumerate() {
        let term = match op {
            "dot" => x.checked_mul(b[i]).ok_or("OVERFLOW")?,
            "squares" => x.checked_mul(x).ok_or("OVERFLOW")?,
            "sum" => x,
            _ => return Err("INVALID"),
        };
        total = total.checked_add(term).ok_or("OVERFLOW")?;
    }
    Ok(total)
}

fn parse_vector(s: &str) -> Vec<i64> {
    s.split(',').filter(|x| !x.is_empty()).map(|x| x.parse().unwrap()).collect()
}

fn main() {
    for row in include_str!("../../../science/numerical.tsv").lines() {
        let cols: Vec<_> = row.split('\t').collect();
        assert_eq!(cols.len(), 5);
        let actual = match calculate(cols[1], &parse_vector(cols[2]), &parse_vector(cols[3])) {
            Ok(v) => v.to_string(),
            Err(e) => e.to_string(),
        };
        assert_eq!(actual, cols[4], "{}", cols[0]);
        println!("{}\t{}", cols[0], actual);
    }
}
