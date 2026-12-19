# AI Model & Software Licensing Inventory

Last reviewed: 2026-12-19. This is an engineering inventory, not legal advice.

Important distinction: a repository/model-card license is evidence about the published repository, but it is not a cryptographic or legal verification of the exact file currently downloaded by the app. The current browser registry uses mutable Hugging Face `resolve/main` URLs. Until each artifact is pinned to an immutable revision, hashed, and accompanied by its required notices, do not describe the binary artifacts as fully integrity-verified.

See [Engine 3.0 Model Artifact Verification](../ENGINE_3_MODEL_ARTIFACT_VERIFICATION.md) for the per-artifact checklist and outstanding work.

## Browser model candidates

| Model | Repository | Published license evidence | Runtime role | Artifact verification |
|---|---|---|---|---|
| ORMBG Quantized | `onnx-community/ormbg-ONNX` | Hugging Face model card declares Apache-2.0 | Default fast segmentation | Revision and SHA-256 not yet pinned |
| ORMBG FP16 | `onnx-community/ormbg-ONNX` | Hugging Face model card declares Apache-2.0 | Quality segmentation | Revision and SHA-256 not yet pinned |
| BiRefNet Lite 512 | `studioludens/birefnet-lite-512` | Repository README explicitly licenses ONNX weights and config under MIT; retain both copyright notices and MIT permission text | Complex-object candidate | Model-card revision observed; exact app artifact SHA-256 not yet recorded |
| MODNet | `Xenova/modnet` | Hugging Face model card declares Apache-2.0 | Portrait-specific candidate | Revision and SHA-256 not yet pinned |

The browser model router currently declares commercial-use eligibility for these candidates. Treat that declaration as a project policy based on published repository metadata, not as proof that the exact mutable bytes fetched at runtime have been pinned and audited.

## Optional server models

| Model | Published license | Actual implementation status |
|---|---|---|
| SAM 2 | Official Meta repository says code and checkpoints are Apache-2.0 | Adapter exists but explicitly reports that interactive prompt-coordinate execution is not wired. It is not a working inference option yet. |
| BRIA RMBG 3.0 | Commercial license required | Blocked by default. Do not enable without a valid license. |

## Restricted or unused software

| Package / model | License or terms | Policy |
|---|---|---|
| `@imgly/background-removal` | AGPL-3.0 for the open-source package | Not part of the default ONNX worker path. Package dependency removal is pending a complete source/import and lockfile cleanup. Do not use in a proprietary hosted deployment without an appropriate commercial license or reviewed compliance plan. |
| BRIA RMBG 2.0 | CC BY-NC 4.0 | Not permitted for commercial use under that license; excluded from commercial routing. |
| PramaLLC/BEN2 Enterprise | Proprietary/commercial terms | Not enabled. Verify the exact checkpoint license before adoption. |

## Required before production redistribution

1. Pin every model URL to an immutable upstream revision.
2. Download the exact ONNX artifact and compute its SHA-256 from the bytes.
3. Record exact filename, size, revision, checksum, license URL, and required notices.
4. Validate tensor names, dimensions, normalization, output activation, and model adapter behavior.
5. Include required notices with any self-hosted or redistributed model files.
6. Add CI checks that reject missing or changed artifact pins/checksums.
7. Keep training dataset citations and attribution notices where required.

No benchmark ranking or model quality percentage should be published until a consent-cleared paired image/ground-truth dataset and repeatable target-device runs exist.
