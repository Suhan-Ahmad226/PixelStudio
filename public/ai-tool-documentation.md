# BGPic / Pixel Studio: Search and Tool Documentation

## Product overview
Pixel Studio is a browser-based collection of image utilities hosted at https://bgpic.vercel.app/. The product is intended for common image preparation tasks such as resizing, compression, background editing, format conversion, passport photo layout, PDF conversion, OCR and metadata inspection.

## Tool reference
| Tool | Canonical URL | Primary task |
|---|---|---|
| Background remover | /tools/background-remover | Remove the source image background |
| Background changer | /tools/background-changer | Replace the image background |
| Image resizer | /tools/image-resizer | Set output width and height |
| Image compressor | /tools/image-compressor | Reduce file size to a target KB value |
| Image converter | /tools/image-converter | Convert between supported image formats |
| AI photo enhancer | /tools/ai-photo-enhancer | Enhance and upscale supported photos |
| Photo editor | /tools/photo-editor | Crop, rotate, filter and adjust photos |
| Passport photo maker | /tools/passport-photo-maker | Prepare passport and visa photo layouts |
| Bulk image editor | /tools/bulk-image-editor | Process multiple image files |
| Social media image maker | /tools/social-media-image-maker | Create platform-sized graphics |
| Image to PDF | /tools/image-to-pdf | Combine images into PDF documents |
| PDF to JPG | /tools/pdf-to-jpg | Convert PDF pages to image files |
| Image to text | /tools/image-to-text | Extract text from images using OCR |
| Image metadata viewer | /tools/image-metadata-viewer | Inspect image metadata and EXIF |
| Image color tools | /tools/image-color-tools | Use color and related utilities |

## Reliability and limitations
- Output depends on the quality and format of the source file and the selected settings.
- OCR may misread text, especially small, low-contrast or stylized text. Review extracted text before use.
- Image enhancement cannot reliably reconstruct all missing or blurred details.
- Passport and visa photo requirements are controlled by the issuing authority. Verify current dimensions, background and face-position rules before submitting.
- File format support and maximum file sizes are determined by the live tool interface.
- Never treat a generated image or OCR result as an official or guaranteed result.

## Privacy
The privacy policy at https://bgpic.vercel.app/privacy is the canonical source for current processing and third-party service disclosures. Do not infer that a tool uploads or permanently stores files unless the privacy policy and tool implementation explicitly say so.

## Search engine resources
- XML sitemap: https://bgpic.vercel.app/sitemap.xml
- Robots: https://bgpic.vercel.app/robots.txt
- AI-readable index: https://bgpic.vercel.app/llms.txt
- FAQ: https://bgpic.vercel.app/faq
- Terms: https://bgpic.vercel.app/terms
- Privacy: https://bgpic.vercel.app/privacy

## Canonical URL policy
Each public route has one canonical URL on https://bgpic.vercel.app. Old tool URLs should redirect to the corresponding current canonical path. The local editing history is noindex and is not included in the sitemap.
