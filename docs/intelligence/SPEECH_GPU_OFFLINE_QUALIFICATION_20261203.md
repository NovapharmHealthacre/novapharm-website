# Speech and GPU qualification references — offline only

Tracks #829 and #176; depends on #1483. The speech fixture uses four fixed synthetic token sequences with zero, one substitution, one deletion and one insertion. The edit-distance scoring oracle reports expected per-case WER of 0, 25%, 25%, 25%, and corpus WER 3/16 (18.75%). These are intentionally constructed reference scores, NOT Whisper measured accuracy. No audio recording, transcription model, external transfer or clinical data.

The GPU qualification reference computes four bounded integer matrix multiplication shapes (including partial tiles and a scalar) using direct CPU loops and tiled CPU loops; observed maximum absolute difference is zero for all four. This is not Triton execution, GPU performance, floating-point accuracy, speedup or vendor qualification.

Both calculations were directly evaluated in a local JavaScript runtime before authoring the candidate. Dedicated Node tests and full exact-head CI remain mandatory. Future approved model benchmarking needs rights-cleared speech, accents and technical-term coverage, consent and retention controls; actual GPU benchmarks need pinned hardware/runtime, numerical tolerances, independent correctness checks and budget approval. No live capability, production permission or external spending is granted.
