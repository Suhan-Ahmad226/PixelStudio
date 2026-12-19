# AI Model & Software Licensing Inventory

Last reviewed: 2026-12-19. This is an engineering provenance inventory, not legal advice.

## Browser model artifacts

The browser model registry uses immutable Hugging Face revisions and runtime SHA-256 verification. GitHub Actions independently downloaded the exact model files and confirmed the bytes match the registered hashes. See [Engine 3.0 Model Artifact Verification](../ENGINE_3_MODEL_ARTIFACT_VERIFICATION.md) for exact hashes, tensor metadata and preprocessing.

| Model | Immutable source revision | Published license | Intended use |
|---|---|---|---|
| ORMBG INT8 / FP16 | `onnx-community/ormbg-ONNX@c491647edeccbd2729873e962c5af52aadeb8ffc` | Apache-2.0 | Human subjects and portraits |
| BiRefNet Lite 512 FP16 | `studioludens/birefnet-lite-512@962e67969ec6acec9c19fab76acee4f5e22e990c` | MIT | General objects, products, animals and complex scenes |
| MODNet INT8 | `Xenova/modnet@c61fb909bcae504ff5af27da3d1b41ef50f0416b` | Apache-2.0 | Portrait and hair refinement |

BiRefNet Lite's model card explicitly covers its ONNX weights and permits commercial use and redistribution with the MIT copyright and permission notice. Its required copyright lines are:
- Copyright (c) 2024 ZhengPeng
- Copyright (c) 2026 Studio Ludens V.O.F.

The app currently fetches model weights from their upstream Hugging Face repositories. PixelStudio does not currently mirror these weight files in its own repository. If the weights are later self-hosted, bundled, or redistributed, include the full corresponding license text and required notices with the artifacts.

## Model preprocessing and routing

- ORMBG receives RGB values scaled to [0, 1] with no mean/std normalization. Its raw output uses per-image min-max normalization. The router uses ORMBG for portrait-focused fast processing.
- BiRefNet Lite receives ImageNet-normalized RGB input and its logits are passed through sigmoid. It is preferred for known non-human object categories on capable WebGPU devices.
- MODNet receives RGB values scaled to [0, 1] and normalized with mean/std 0.5/0.5. It is a secondary portrait/hair refinement model.

These preprocessing rules follow the upstream model configuration and reference inference guidance. They do not imply a measured quality ranking for PixelStudio.

## Restricted or optional models

| Model | Published license / terms | Policy |
|---|---|---|
| BRIA RMBG 2.0 | CC BY-NC 4.0 | Excluded from commercial routing |
| BRIA RMBG 3.0 | Commercial license required | Blocked unless a valid commercial license is obtained |
| SAM 2 | Apache-2.0 | Optional server adapter is not a working interactive inference route until prompt-coordinate execution is wired and tested |
| PramaLLC/BEN2 Enterprise | Proprietary/commercial terms | Not enabled; exact checkpoint rights require separate review |

## Software dependency audit

- `@imgly/background-removal` (AGPL-3.0) was audited for static imports, dynamic imports, re-exports and `require` calls. No executable imports were found.
- The unused dependency was removed from `package.json` and `bun.lock` using Bun.
- Remaining references in the model registry and Vite configuration are policy metadata / bundler exclusions only, not executable package imports.

## Remaining production gates

1. Add the upstream Apache-2.0 and MIT license texts to the deployment's third-party notices if PixelStudio starts redistributing model weights itself.
2. Build a consent-cleared paired source-image / ground-truth matte dataset and measure MAE, IoU, precision, recall and boundary F1 by category.
3. Run repeatable WebGPU/WASM benchmarks on physical Android, iOS, Windows and macOS devices.
4. Verify actual browser inference and fallback behavior on supported browsers and target devices.
5. Link an authorized Vercel project and verify Preview and Production deployment health.

No model ranking, quality percentage, or physical-device latency claim should be published until those tests have completed.
