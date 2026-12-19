# Background removal quality benchmark

Use a small, versioned, consent-cleared benchmark set with paired source images and
hand-reviewed alpha ground-truth masks. Never commit private/customer images.

See [the reproducible benchmark protocol](../../docs/ENGINE_3_BENCHMARK_PROTOCOL.md)
and [dataset manifest template](./dataset.manifest.template.json) for the full
fixture, licensing, device and result-recording requirements.

For each fixture, run the same source through each eligible model/backend and compare
its alpha mask with ground truth using `evaluateMatteQuality`:

- MAE: lower is better; includes soft alpha differences.
- IoU: higher is better; foreground overlap at threshold 0.5.
- Precision / recall: detects background retained and subject pixels lost.
- Boundary F1: contour agreement within a configurable pixel tolerance.

Record device, browser, model revision, backend, cold/warm state, image dimensions,
download, inference and post-processing times, and peak memory when available.
Report median and p95 over at least 10 warm runs. Never mix cold download latency
with warm inference.

Cover portrait/hair, ecommerce product, animal/fur, translucent object, complex
silhouette, multi-object scenes, low-light/blur, and landscape, portrait and
near-square images.

The metric utility has deterministic synthetic unit tests. Real model quality scores
and performance claims still require paired licensed ground-truth images and target
device runs. The manifest starts empty intentionally; it is not evidence that a
real-world dataset has been assembled.
