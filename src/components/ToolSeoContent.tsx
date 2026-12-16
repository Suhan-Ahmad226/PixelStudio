import React from 'react';
import {AdSenseSlot} from './AdSenseSlot';

interface ToolSeoContentProps {
  route: string;
}

const CONTENT: Record<string, {heading: string; intro: string; steps: string[]; faqs: Array<{q: string; a: string}>; related: Array<{label: string; href: string}>}> = {
  '/tools/background-remover': {
    heading: 'Remove an Image Background Online',
    intro: 'Use the free background remover to separate a person or product from its original image and prepare a clean transparent PNG. Upload a supported image, refine the result in the editor, and export the cutout. No account or watermark is required.',
    steps: ['Upload a JPG, PNG, or other supported image.', 'Open the background editing controls and remove the original background.', 'Review the edges, make any needed adjustments, and export the result as PNG.'],
    faqs: [
      {q: 'Can I make a transparent PNG?', a: 'Yes. Choose a transparent background and export the edited image as PNG.'},
      {q: 'Do I need to create an account?', a: 'No account or subscription is required to use this tool.'},
    ],
    related: [{label: 'Change photo background', href: '/tools/background-changer'}, {label: 'Free photo editor', href: '/tools/photo-editor'}],
  },
  '/tools/background-changer': {
    heading: 'Change a Photo Background',
    intro: 'Change the look of a portrait, product photo, or other image by applying a solid color, gradient, or custom background. Remove or adjust the existing background first, then choose a replacement that suits your design.',
    steps: ['Upload the photo you want to edit.', 'Open the background controls and choose a color, gradient, or image.', 'Adjust the subject placement and download the finished photo.'],
    faqs: [
      {q: 'Can I add a white background to a photo?', a: 'Yes. Choose white as the solid background color and export your edited image.'},
      {q: 'Can I use my own background image?', a: 'Yes. The editor supports a custom image background where that option is available.'},
    ],
    related: [{label: 'Remove image background', href: '/tools/background-remover'}, {label: 'Passport photo maker', href: '/tools/passport-photo-maker'}],
  },
  '/tools/image-resizer': {
    heading: 'Resize Images by Pixels, Percentage, or Print Size',
    intro: 'Resize an image online when a website, application form, or document needs exact dimensions. Set the width and height in pixels, use a percentage, or work with physical units and DPI for print-oriented output.',
    steps: ['Upload the image you want to resize.', 'Enter the required width and height and choose the sizing unit.', 'Check the preview and export the resized image.'],
    faqs: [
      {q: 'Can I resize an image to exact pixel dimensions?', a: 'Yes. Enter the required width and height in pixels before exporting.'},
      {q: 'Can I reduce file size as well?', a: 'Use the image compressor to target a file size such as 50KB or 100KB.'},
    ],
    related: [{label: 'Compress image to KB', href: '/tools/image-compressor'}, {label: 'Passport photo maker', href: '/tools/passport-photo-maker'}],
  },
  '/tools/image-compressor': {
    heading: 'Compress an Image to a Target KB Size',
    intro: 'Reduce the file size of a photo for online forms, email, websites, or uploads with a target-size image compressor. Choose a file-size goal such as 20KB, 50KB, 100KB, or 200KB and review the exported result before submitting it.',
    steps: ['Select an image from your device.', 'Choose target-size compression and enter the required KB limit.', 'Run compression, check the resulting size, and download the file.'],
    faqs: [
      {q: 'Can I compress a photo to 100KB?', a: 'Yes. Enter 100KB as the target size and export the compressed image.'},
      {q: 'Will compression always preserve the original quality?', a: 'Reducing file size can reduce image quality. Review the preview and choose a suitable target.'},
    ],
    related: [{label: 'Resize an image', href: '/tools/image-resizer'}, {label: 'Convert image formats', href: '/tools/image-converter'}],
  },
  '/tools/image-converter': {
    heading: 'Convert Images Between JPG, PNG, and WebP',
    intro: 'Convert image files into a format that works with your website, app, document, or device. The format converter supports common image output types, helping you switch between JPG, PNG, WebP, AVIF, and other available formats.',
    steps: ['Upload the image you want to convert.', 'Choose a supported output format.', 'Export the converted file and check that it opens correctly.'],
    faqs: [
      {q: 'Can I convert PNG to JPG?', a: 'Yes. Select JPG as the output format and export the converted image.'},
      {q: 'Which format should I use for transparency?', a: 'Use PNG or another supported format that preserves transparency. JPG does not support transparent pixels.'},
    ],
    related: [{label: 'Compress image', href: '/tools/image-compressor'}, {label: 'Image to PDF', href: '/tools/image-to-pdf'}],
  },
  '/tools/ai-photo-enhancer': {
    heading: 'Enhance Photo Quality and Upscale Images',
    intro: 'Improve the appearance of an image with sharpening, enhancement, and available 2x or 4x upscaling controls. Photo enhancement can help with soft details and low-resolution images, but it cannot recover every detail missing from the original.',
    steps: ['Upload a photo that needs improvement.', 'Choose the enhancement or upscale settings available in the editor.', 'Compare the result with the original and export when satisfied.'],
    faqs: [
      {q: 'Can I upscale an image to a larger resolution?', a: 'The tool provides 2x and 4x upscale options where supported.'},
      {q: 'Can enhancement fix every blurry photo?', a: 'No. Enhancement may improve visible detail, but severely blurred or missing information cannot always be restored.'},
    ],
    related: [{label: 'Free photo editor', href: '/tools/photo-editor'}, {label: 'Resize image', href: '/tools/image-resizer'}],
  },
  '/tools/photo-editor': {
    heading: 'Edit Photos Online for Free',
    intro: 'Make everyday photo adjustments in one browser-based editor. Crop and rotate images, apply filters, add text, adjust color and lighting, and export a finished image without installing desktop software.',
    steps: ['Upload a photo from your device.', 'Use crop, rotate, filters, text, or adjustment controls.', 'Preview your edits and download the result in a supported format.'],
    faqs: [
      {q: 'Can I crop and rotate a photo online?', a: 'Yes. Use the crop and rotation controls in the editor.'},
      {q: 'Does the editor add a watermark?', a: 'Exports are designed to be watermark-free.'},
    ],
    related: [{label: 'Remove background', href: '/tools/background-remover'}, {label: 'Image enhancer', href: '/tools/ai-photo-enhancer'}],
  },
  '/tools/passport-photo-maker': {
    heading: 'Create Passport and Visa Photos Online',
    intro: 'Prepare a passport or visa photo using country-specific size presets and background options. Check the selected country and document requirements carefully before using the exported image for an official application, because photo rules can change.',
    steps: ['Choose the country and document preset that matches your application.', 'Upload and position a recent front-facing photo.', 'Check the dimensions and background, then export the photo or printable sheet.'],
    faqs: [
      {q: 'Can I create a Bangladesh passport-size photo?', a: 'Choose the Bangladesh preset and verify the latest official photo requirements before submitting.'},
      {q: 'Will every exported photo be accepted by an authority?', a: 'No tool can guarantee acceptance. The issuing authority makes the final decision and may update its requirements.'},
    ],
    related: [{label: 'Change photo background', href: '/tools/background-changer'}, {label: 'Resize image', href: '/tools/image-resizer'}],
  },
  '/tools/bulk-image-editor': {
    heading: 'Resize and Compress Multiple Images in Bulk',
    intro: 'Process a group of images in one workflow instead of editing files one at a time. Bulk processing is useful for product catalogs, photo collections, and website assets that need consistent output settings.',
    steps: ['Select multiple supported image files.', 'Choose the available resize or compression settings.', 'Process the batch and download the exported files together.'],
    faqs: [
      {q: 'Can I process more than one image at once?', a: 'Yes. Add multiple supported images to the batch processor.'},
      {q: 'Can I download the processed files together?', a: 'The bulk workflow can package supported outputs into a ZIP download.'},
    ],
    related: [{label: 'Image compressor', href: '/tools/image-compressor'}, {label: 'Image resizer', href: '/tools/image-resizer'}],
  },
  '/tools/social-media-image-maker': {
    heading: 'Create Images for Social Media Sizes',
    intro: 'Prepare graphics using ready-made dimensions for popular social platforms. Select a platform and layout such as a square post, portrait post, story, reel cover, channel banner, or profile image, then create an image with the matching canvas size.',
    steps: ['Choose a social platform and the type of image you need.', 'Create or place your image on the preset canvas.', 'Export the graphic and review it on the target platform.'],
    faqs: [
      {q: 'Does it include Instagram and Facebook sizes?', a: 'Yes. The presets include common post, story, cover, and profile dimensions for supported platforms.'},
      {q: 'Can I create a YouTube thumbnail?', a: 'Yes. Choose the YouTube thumbnail preset and export your design.'},
    ],
    related: [{label: 'Free photo editor', href: '/tools/photo-editor'}, {label: 'Image resizer', href: '/tools/image-resizer'}],
  },
  '/tools/image-to-pdf': {
    heading: 'Convert JPG and PNG Images to PDF',
    intro: 'Turn one or more images into a PDF document for sharing, printing, or submitting with an online application. Add the images in the required order and check the final pages before downloading.',
    steps: ['Select one or more image files.', 'Arrange the images and choose the available page settings.', 'Create the PDF and download the document.'],
    faqs: [
      {q: 'Can I combine multiple photos into one PDF?', a: 'Yes. Add multiple images and combine them into a single PDF document.'},
      {q: 'Can I convert PNG files to PDF?', a: 'Yes. Supported image formats such as PNG and JPG can be added to the PDF workflow.'},
    ],
    related: [{label: 'Convert PDF to JPG', href: '/tools/pdf-to-jpg'}, {label: 'Image converter', href: '/tools/image-converter'}],
  },
  '/tools/pdf-to-jpg': {
    heading: 'Convert PDF Pages to JPG or PNG Images',
    intro: 'Extract individual pages from a PDF as image files. PDF-to-image conversion is useful when you need a page preview, a shareable picture, or image files for a presentation or editing workflow.',
    steps: ['Choose a PDF file from your device.', 'Select the page and available image output settings.', 'Convert the PDF page and download the JPG or PNG image.'],
    faqs: [
      {q: 'Can I convert PDF pages to JPG?', a: 'Yes. Export PDF pages as JPG where the format option is available.'},
      {q: 'Can I save pages as PNG instead?', a: 'Yes. PNG is also available as an image output format.'},
    ],
    related: [{label: 'Convert images to PDF', href: '/tools/image-to-pdf'}, {label: 'Image converter', href: '/tools/image-converter'}],
  },
  '/tools/image-to-text': {
    heading: 'Extract Text from Images with OCR',
    intro: 'Use optical character recognition (OCR) to turn text in a photo, screenshot, or scanned image into editable text. Results depend on image clarity, language support, font quality, and the layout of the original document.',
    steps: ['Upload a clear image containing readable text.', 'Run OCR and wait for text recognition to finish.', 'Review the extracted text and correct any recognition errors.'],
    faqs: [
      {q: 'Can OCR read text from a screenshot?', a: 'Yes. OCR can recognize readable text in screenshots and supported image files.'},
      {q: 'Is OCR output always exact?', a: 'No. Check names, numbers, and punctuation because OCR can make recognition mistakes.'},
    ],
    related: [{label: 'Image metadata viewer', href: '/tools/image-metadata-viewer'}, {label: 'Photo editor', href: '/tools/photo-editor'}],
  },
  '/tools/image-metadata-viewer': {
    heading: 'View and Remove Image EXIF Metadata',
    intro: 'Inspect information embedded in a photo, such as camera and image properties, and review whether location data is present. Remove private metadata from an exported image when the available export controls support it.',
    steps: ['Select a photo that may contain EXIF information.', 'Review the metadata fields shown by the viewer.', 'Use the metadata removal or clean export option when available.'],
    faqs: [
      {q: 'What is EXIF metadata?', a: 'EXIF is information stored in many image files, which can include camera settings, timestamps, and sometimes GPS coordinates.'},
      {q: 'Can image metadata reveal location?', a: 'Some photos contain GPS coordinates. Review the metadata before sharing sensitive images.'},
    ],
    related: [{label: 'Photo editor', href: '/tools/photo-editor'}, {label: 'Image converter', href: '/tools/image-converter'}],
  },
  '/tools/image-color-tools': {
    heading: 'Free Image Color and Utility Tools',
    intro: 'Use a collection of small utilities for common design and image workflows, including color selection, QR and barcode helpers, Base64 tasks, and favicon-related tools. Choose the utility that matches the output you need.',
    steps: ['Open the relevant utility tab.', 'Enter a color, text, or data value as requested by the tool.', 'Generate the result and copy or download it where supported.'],
    faqs: [
      {q: 'Can I find a color from a design?', a: 'Use the color picker and related color controls included in the utilities area.'},
      {q: 'Are QR and barcode tools included?', a: 'Yes. The utilities section includes QR and barcode-related helpers.'},
    ],
    related: [{label: 'Social media image maker', href: '/tools/social-media-image-maker'}, {label: 'Photo editor', href: '/tools/photo-editor'}],
  },
};

export const ToolSeoContent: React.FC<ToolSeoContentProps> = ({route}) => {
  const content = CONTENT[route];
  if (!content) return null;

  return (
    <section className="mx-auto w-full max-w-5xl px-4 pb-12 pt-4 sm:px-6 lg:px-8" aria-labelledby="tool-seo-heading">
      <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-7 dark:border-slate-800 dark:bg-slate-900">
        <h2 id="tool-seo-heading" className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">
          {content.heading}
        </h2>
        <p className="mt-3 max-w-3xl text-sm leading-7 text-slate-600 dark:text-slate-300">{content.intro}</p>

        <h3 className="mt-6 text-base font-semibold text-slate-900 dark:text-white">How to use this tool</h3>
        <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm leading-6 text-slate-600 dark:text-slate-300">
          {content.steps.map((step) => <li key={step}>{step}</li>)}
        </ol>

        <h3 className="mt-6 text-base font-semibold text-slate-900 dark:text-white">Frequently asked questions</h3>
        <div className="mt-3 divide-y divide-slate-200 dark:divide-slate-800">
          {content.faqs.map((faq) => (
            <details key={faq.q} className="py-3">
              <summary className="cursor-pointer text-sm font-semibold text-slate-800 dark:text-slate-100">{faq.q}</summary>
              <p className="mt-2 text-sm leading-6 text-slate-600 dark:text-slate-300">{faq.a}</p>
            </details>
          ))}
        </div>

        <AdSenseSlot slot={import.meta.env.VITE_ADSENSE_TOOL_SLOT_ID as string | undefined} />

        <nav className="mt-6 flex flex-wrap gap-x-4 gap-y-2 border-t border-slate-200 pt-4 text-sm dark:border-slate-800" aria-label="Related image tools">
          {content.related.map((link) => (
            <a key={link.href} href={link.href} className="font-medium text-blue-700 underline-offset-4 hover:underline dark:text-blue-400">
              {link.label}
            </a>
          ))}
        </nav>
      </div>
    </section>
  );
};
