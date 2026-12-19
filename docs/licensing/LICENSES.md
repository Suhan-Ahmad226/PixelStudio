# AI Model & Software Licensing Audit

This document tracks the **verified license status** of AI models routed by PixelStudio and explicitly documents excluded/restricted models.

## Enabled Commercial Models (Default Runtime)

| Model | Repository | License | Commercial Use | Size | Role |
|---|---|---|---|---|---|
| **ORMBG Quantized** | `onnx-community/ormbg-ONNX` | **Apache-2.0** | Permitted | ~44.3 MB | Default fast on-device segmentation |
| **ORMBG FP16** | `onnx-community/ormbg-ONNX` | **Apache-2.0** | Permitted | ~88.1 MB | Quality 1024px on-device segmentation |
| **BiRefNet Lite 512** | `studioludens/birefnet-lite-512` (upstream `ZhengPeng7/BiRefNet`) | **MIT** | Permitted | ~92 MB | Complex objects, products, WebGPU/high-RAM |
| **MODNet** | `Xenova/modnet` (upstream `ZHKKKe/MODNet`) | **Apache-2.0** | Permitted | ~6.6 MB | Secondary portrait & hair alpha matting |
| **SAM 2** | `facebook/sam2` | **Apache-2.0** | Permitted | Optional server | On-demand interactive server adapter |

## Excluded & Restricted Models

| Package / Model | License | Policy | Reason |
|---|---|---|---|
| **BRIA RMBG 3.0** | Commercial License Required | **Blocked by default** | Must not be enabled unless a paid commercial license is obtained (`ENABLE_RMBG3_COMMERCIAL=true` server flag). |
| **`@imgly/background-removal` (npm wrapper)** | **AGPL-3.0** | **Removed from default runtime** | AGPL-3.0 copyleft applies to networked hosted apps unless a commercial license is purchased. Note: the unused package entry remains in `package.json` solely for compatibility until explicitly uninstalled during dependency cleanup. |
| **PramaLLC/BEN2 (Enterprise)** | Proprietary / Commercial | **Not enabled** | Only base open-source checkpoints carry MIT licensing; verify exact checkpoint weights before any future adoption. |

## Dataset Attribution Note
While the model code and distributed weights above carry **MIT** or **Apache-2.0** licenses, operators redistributing self-hosted model bundles or commercial SaaS derivatives should review upstream training dataset citations and notices (e.g., DIS5K / P3M-10k / DUTS / HRSOD) as applicable in their jurisdiction.

*This document is an engineering license inventory, not formal legal advice.*
