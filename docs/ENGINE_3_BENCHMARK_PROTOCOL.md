# PixelStudio Background Removal Benchmark Protocol

## Purpose

Compare model/backend combinations fairly using identical source images and reviewed alpha ground-truth masks. This benchmark measures segmentation quality and performance; it does not assume a particular model will win.

## Dataset rules

- Use images owned by the project, explicitly licensed for this use, or supplied with documented permission.
- Do not commit customer images, private photos, or images with unclear rights.
- Store large image fixtures outside Git if repository size becomes a concern. Keep a stable manifest with source URL/license/attribution and SHA-256.
- Ground-truth masks must be reviewed by a human. Mask convention: grayscale PNG, white = foreground/opaque, black = background/transparent, gray = partial alpha.
- Preserve paired source and mask dimensions and document any crop/orientation operation.
- Split by subject/source, not by near-duplicate files, to avoid leakage.

## Required categories

1. Portrait and fine hair.
2. Ecommerce products with fine edges.
3. Animals and fur.
4. Translucent objects (glass, plastic, veil); score separately because some models do not estimate physically correct transparency.
5. Complex silhouettes and cluttered backgrounds.
6. Multiple foreground objects.
7. Low-light, blur and difficult contrast.
8. Landscape, portrait and near-square aspect ratios.

Initial target: at least 10 reviewed pairs per category before publishing category-level comparisons. More is preferable. This target is not an existing dataset.

## Model/backend matrix

Run only models whose exact weights and commercial rights have been reviewed:
- ORMBG INT8
- ORMBG FP16
- BiRefNet Lite 512
- MODNet only on portrait-specific cases
- U²-Net only after a separate artifact/license/integration review

For each eligible model, test WebGPU and WASM where supported. Do not compare different image resizing policies without recording them.

## Metrics

Use `evaluateMatteQuality` for MAE, IoU, precision, recall and Boundary F1. Also record cold model download time, warm inference time, preprocessing/post-processing time, total elapsed time, peak memory if reliably measurable, output dimensions, backend, errors, cancellations and fallback counts.

Run at least 10 warm repetitions per device/model/image when practical. Report median and p95. Keep cold-start measurements separate.

## Result CSV schema

`timestamp,fixture_id,category,source_sha256,mask_sha256,model_id,model_revision,backend,device_class,device_model,browser,os,image_width,image_height,cold_download_ms,preprocess_ms,inference_ms,postprocess_ms,total_ms,peak_memory_mb,mae,iou,precision,recall,boundary_f1,success,error_code`

Do not put personal information or original filenames into public benchmark reports.

## Reproducibility

- Record app commit SHA and benchmark runner version.
- Record model repository revision and model file SHA-256.
- Record browser version, OS version and device class.
- Warm up the model before warm runs.
- Keep browser tab foregrounded and avoid concurrent heavy workloads.
- Repeat tests after a browser/runtime update.
- Publish raw CSV plus a summary; never publish only the best run.

## Acceptance

A candidate may become the default only if it passes license/artifact checks, has no critical correctness regressions, improves quality in its target category without unacceptable regressions elsewhere, fits device memory/performance limits, and has working fallback/cancellation paths.
