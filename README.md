# Pixel Studio

Pixel Studio is a free, browser-first image editing toolkit built with React, TypeScript, Vite and Tailwind CSS. It is designed to process images locally in the browser wherever the selected feature and browser support allow it.

## Features

- Image resizing, cropping, conversion and compression
- Background removal and background replacement
- Photo editing and enhancement tools
- Passport photo and social media canvas presets
- Bulk image processing
- Image/PDF utilities, OCR and metadata tools
- Temporary editing history stored in the browser
- English and Bengali interface, light/dark themes and PWA support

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
