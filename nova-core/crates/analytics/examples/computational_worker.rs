//! Fixed synthetic worker; delegates to the existing checked arithmetic library.
use nova_analytics::spend_total;
use std::io::{self, Read};

fn main() {
    let mut request = String::new();
    if io::stdin().take(4097).read_to_string(&mut request).is_err()
        || request != r#"{"schema":1,"operation":"rust.spend.reference","mode":"synthetic-reference"}"#
    {
        std::process::exit(2);
    }
    let total = spend_total(&[(2, 150), (3, 20)]).expect("fixed reference");
    println!(r#"{{"schema":1,"operation":"rust.spend.reference","mode":"synthetic-reference","production_accepted":false,"result":{{"total_minor":{total}}}}}"#);
}
