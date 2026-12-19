# BGPic

BGPic is a free, browser-first image editing toolkit built with React, TypeScript, Vite and Tailwind CSS. It is designed to process images locally in the browser wherever the selected feature and browser support allow it.

## Features

- Image resizing, cropping, conversion and compression
- Background removal and background replacement
- Photo editing and enhancement tools
- Passport photo and social media canvas presets
- Bulk image processing
- Image/PDF utilities, OCR and metadata tools
- Temporary editing history stored in the browser
- English and Bengali interface, light/dark themes and PWA support


## OCR capabilities and limits

The OCR utility runs Tesseract.js in the browser and uses PDF.js for local PDF processing.

- Image OCR supports the configured Tesseract language codes in the tool's language selector. Language data is downloaded on first use and cached by the browser where possible.
- Bengali printed text is available through Tesseract's `ben` traineddata; `eng+ben` is available for mixed Bengali-English documents.
- Searchable PDFs reuse their embedded text layer. Scanned PDFs are rendered and OCR-processed one page at a time.
- PDF uploads are limited to 50 MB and 100 pages per run.
- The handwriting selector currently changes Tesseract page segmentation only. It is an experimental layout preset, **not** a dedicated handwriting recognition model. Bengali handwriting and universal handwriting recognition are not claimed as supported.
- OCR output can be edited, copied, and exported as TXT or JSON.
- PDF and image processing runs locally in the browser; model and language-data downloads still contact their upstream providers.

See [OCR architecture and production gates](docs/OCR_ARCHITECTURE.md) for supported capabilities, validation requirements, privacy notes and the model integration roadmap. Do not claim universal language coverage or a measured accuracy percentage without benchmark evidence.

## Privacy and storage

The app does not require an account. Most image editing happens on the user's device. Temporary history uses IndexedDB in the current browser and is configured to expire after 24 hours. Browser storage can be unavailable, cleared by the user, or evicted by the browser.

Some features download models or language data from external providers. Those first-time downloads require an internet connection. Do not describe every feature as fully offline unless it has been tested in the target browser.

## Requirements

- Node.js 22 or newer
- npm
- A modern browser with Canvas, WebAssembly and IndexedDB support

## Local development

```bash
npm install
npm run dev
```

Vite serves the development app on port 3000.

## Validation and production build

```bash
npm run typecheck
npm run build
npm run preview
```

The `lint` script currently runs TypeScript's no-emit validation. A dedicated ESLint and automated test suite should be added separately rather than treating typechecking as linting or tests.

## Security notes

- Uploaded files are size-limited and checked using file signatures.
- SVG input is sanitized before decoding. Active content, embedded media, CSS and non-local resource references are removed.
- File processing is subject to browser memory and codec limitations. A file that is valid on one browser may not be decodable on another.

## Deployment

Deploy the Vite production output in `dist/` to any static hosting provider. Configure the host to serve `index.html` for application routes (SPA fallback). Use HTTPS so PWA installation and browser APIs work as expected.

## Project scripts

- `npm run dev`: local development server
- `npm run typecheck`: TypeScript validation
- `npm run lint`: currently an alias for TypeScript validation
- `npm run build`: production build
- `npm run preview`: preview the production build locally


## AdSense setup and publishing checklist

AdSense is optional and must remain disabled until the site is approved, real ad-unit IDs are available and the required consent setup is ready.

1. Set `VITE_ADSENSE_ENABLED=true` only after approval and consent setup. It defaults to `false`.
2. Add the real publisher ID to `VITE_ADSENSE_CLIENT_ID` (format: `ca-pub-XXXXXXXXXXXXXXXX`).
3. Add the numeric ad-unit slot IDs to `VITE_ADSENSE_TOOL_SLOT_ID` and `VITE_ADSENSE_CONTENT_SLOT_ID`.
4. Set these public build-time variables in the Vercel project and trigger a fresh production build. Do not put private credentials in `VITE_*` variables.
5. Add the publisher's real `ads.txt` record only after AdSense provides the exact publisher ID and relationship details. Never publish a placeholder record.
6. Review the Privacy Policy and the advertising providers configured in the AdSense account. For personalized ads shown to users in the EEA, UK or Switzerland, configure a Google-certified CMP integrated with the IAB TCF as required by Google's policy.
7. Keep ad placements clearly labelled, separated from tool controls, and responsive on mobile. Do not encourage users to click ads.

The application hides ad slots and does not load the AdSense script unless `VITE_ADSENSE_ENABLED=true`, a valid publisher ID and a numeric slot ID are configured. This code does not itself obtain AdSense approval or implement a consent-management platform. Check the current AdSense account and policy requirements before enabling ads.

## Content and SEO

- Every public tool route has a prerendered HTML guide, unique title and description, canonical URL, structured data and internal links.
- The About, Privacy, Terms, FAQ and Contact pages include crawlable explanatory content.
- Keep tool instructions aligned with the actual interface and update them whenever a tool's controls or limits change.
- Do not add keyword stuffing, copied descriptions, fake reviews, fabricated contact details or unsupported feature claims.
- Submit the sitemap in Google Search Console after verifying the production domain and deployment.


## Google Analytics 4

Set `VITE_GA_MEASUREMENT_ID` to the Measurement ID from Google Analytics 4 > Admin > Data Streams. The app loads the official Google tag only when this value matches a GA4 Measurement ID. The current BGPic Measurement ID is also configured as a safe public fallback. Automatic page-view sending is disabled in the tag and the app sends one page view per client-side route change to avoid duplicate SPA page views. Tool route views are also recorded as the custom `tool_page_view` event. Do not send names, email addresses, uploaded image contents, filenames, or other personally identifiable or sensitive information to Analytics. After changing this build-time variable, trigger a new production deployment.


### OCR capabilities
- Local image OCR and PDF extraction, including Bengali and mixed Bengali-English language packs.
- Best-effort script auto-detection with manual language fallback.
- Unicode DOCX export in addition to TXT and JSON.
- Optional remote English handwriting OCR with the TrOCR model. Bengali handwriting is not supported by that English checkpoint.
- See [OCR architecture and production gates](docs/OCR_ARCHITECTURE.md) and [optional inference API setup](api/inference/README.md).
