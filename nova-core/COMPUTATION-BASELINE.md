# NOVA computational baseline V1
Refs #1491, #1492 and #176. Separate source-only workstream; existing 120 milestone IDs remain authoritative.

## Proposed workload ownership (planning weights, not measured compute)
Python 35%, Rust 30%, SQL 10%, C++ 8%, CUDA/Triton 7%, TypeScript/JavaScript/Go 5%, Julia/R 3%, Lean/OpenQASM 2%. Sum 100%. These are proposed engineering allocation weights only. No actual CPU/GPU utilisation, production throughput, quantum execution, or vendor internal percentages are claimed. Swift and Kotlin are client workstreams; WebAssembly and bindings are delivery mechanisms, not independently counted compute. GPU and quantum hardware remain disabled without qualification and budget approval.

## Reproduce on an existing qualified local toolchain
From nova-core:
- python3 fixtures/benchmark_spend.py --test
- python3 fixtures/benchmark_spend.py
- cargo test --locked --offline
- cargo run --release --locked --offline -p nova-analytics --example benchmark_spend

Both benchmarks use 1,000 synthetic quantity/price pairs, 100 checked repetitions per sample, 31 samples after warmup. Compare same machine, compiler/interpreter versions and power conditions; repeat in alternating order. Median and nearest-rank p95 are elapsed wall nanoseconds per batch, not production compute share. Compiler optimisations, interpreter overhead and assertion overhead are included; do not treat this microbenchmark as a general language ranking. No data rights or production authority is granted.

## Future measured attribution
Record exclusive CPU core-seconds by actual executing runtime, GPU device-seconds separately, database compute separately where available, and external model latency/tokens/cost separately. Never double count Python dispatch and native kernel execution. Record sample coverage, hardware, workload IDs, version, and failures. Keep zero or unmeasured distinct. Do not combine incompatible units into one percentage. Admission requires correctness parity, boundary/overflow tests, reproducible performance evidence, independent review, and existing security/release gates.

No new dependency, cloud resource, data ingestion, deployment, spending or permission changes. Preserve #1467/#495 and all existing checks. Parent #1492 must be independently accepted before protected promotion.
