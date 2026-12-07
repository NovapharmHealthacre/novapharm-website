//! Synthetic single-process wall-time baseline. Not production attribution.
use nova_analytics::spend_total;
use std::{hint::black_box, time::Instant};

const ROWS: u64 = 1000;
const REPEATS: usize = 100;
const SAMPLES: usize = 31;
const EXPECTED: u64 = 1_001_000;

fn main() {
    let lines: Vec<_> = (1..=ROWS).map(|q| (q, 2)).collect();
    assert_eq!(spend_total(&lines), Ok(EXPECTED));
    // Warm up separately; do not include allocation or startup in timings.
    for _ in 0..REPEATS {
        assert_eq!(black_box(spend_total(black_box(&lines))), Ok(EXPECTED));
    }
    let mut samples = Vec::with_capacity(SAMPLES);
    for _ in 0..SAMPLES {
        let start = Instant::now();
        for _ in 0..REPEATS {
            assert_eq!(black_box(spend_total(black_box(&lines))), Ok(EXPECTED));
        }
        samples.push(start.elapsed().as_nanos());
    }
    samples.sort_unstable();
    println!(
        "{{\"schema\":1,\"workload\":\"synthetic_spend_v1\",\"language\":\"rust\",\"metric\":\"wall_ns_per_batch\",\"rows\":{ROWS},\"repeats\":{REPEATS},\"samples\":{SAMPLES},\"expected\":{EXPECTED},\"median_ns\":{},\"p95_ns\":{}}}",
        samples[SAMPLES / 2],
        samples[(95 * SAMPLES).div_ceil(100) - 1]
    );
}
