import fs from 'node:fs';
import path from 'node:path';
import {SEO_PAGES} from '../src/data/seoPages.js';

const DIST = path.resolve('dist');
const SITE = 'https://bgpic.vercel.app';
const OG_IMAGE = `${SITE}/icon.svg`;

const pages = [
  {path:'/',title:'Free Online Image Tools: Edit, Resize & Compress | BGPic',description:'Free online image tools to remove backgrounds, resize and compress photos to exact KB, convert JPG and PNG, enhance images, and create passport photos. No sign-up.',h1:'Free Online Image Editing Tools',intro:'Edit, resize, compress, convert and enhance images directly in your browser with BGPic. Create passport photos, remove backgrounds, process multiple files and work with PDF or OCR tools without creating an account.',links:[['All image tools','/tools'],['Background remover','/tools/background-remover'],['Image compressor','/tools/image-compressor'],['Image resizer','/tools/image-resizer'],['Photo editor','/tools/photo-editor']]},
  {path:'/tools',title:'Free Online Image Editing Tools Directory | BGPic',description:'Explore free online image tools for background removal, photo editing, image compression, resizing, conversion, PDF, OCR, and passport photos.',h1:'Explore Free Online Image Tools',intro:'Choose a focused image utility for your task. Each BGPic tool runs in your browser and provides clear controls for preparing images for websites, documents, applications and social media.',links:[['Background remover','/tools/background-remover'],['Background changer','/tools/background-changer'],['Image resizer','/tools/image-resizer'],['Image compressor','/tools/image-compressor'],['Image converter','/tools/image-converter'],['AI photo enhancer','/tools/ai-photo-enhancer'],['Photo editor','/tools/photo-editor'],['Passport photo maker','/tools/passport-photo-maker'],['Bulk image editor','/tools/bulk-image-editor'],['Social media image maker','/tools/social-media-image-maker'],['Image to PDF','/tools/image-to-pdf'],['PDF to JPG','/tools/pdf-to-jpg'],['Image to text OCR','/tools/image-to-text'],['Image metadata viewer','/tools/image-metadata-viewer'],['Image color tools','/tools/image-color-tools']]},
  {path:'/tools/background-remover',title:'Free Background Remover Online | BGPic',description:'Remove image backgrounds online and create transparent PNG cutouts with a free browser-based background remover. No account or watermark.',h1:'Remove an Image Background Online',intro:'Separate a person or product from its original background and prepare a transparent PNG cutout. Upload a supported image, review the edges and export the result.',steps:['Upload a JPG, PNG or other supported image.','Run background removal and inspect the subject edges.','Make adjustments if needed and export as PNG.'],faqs:[['Can I download a transparent PNG?','Yes. Choose a transparent background and export the edited image as PNG.'],['Do I need an account?','No account or subscription is required.']]},
  {path:'/tools/background-changer',title:'Change Photo Background Online Free | BGPic',description:'Change a photo background online with solid colors, gradients, or a custom image. Edit portraits and product photos for free.',h1:'Change a Photo Background',intro:'Replace the background of a portrait, product photo or other image with a solid color, gradient or custom image. Adjust the subject placement and review the result before downloading.',steps:['Upload the photo you want to edit.','Choose a solid color, gradient or supported custom background.','Position the subject and export the finished photo.'],faqs:[['Can I add a white background?','Yes. Choose white as the solid background color.']]},
  {path:'/tools/image-resizer',title:'Image Resizer Online Free: Resize Photos by Pixels | BGPic',description:'Resize images online by pixels, percentage, centimeters, or inches. Set dimensions and DPI, then export your photo for free.',h1:'Resize Images to Exact Dimensions',intro:'Resize photos for websites, online forms, documents and print projects. Set the required width and height, choose the sizing unit and check the output before exporting.',steps:['Upload the image.','Enter the required width and height.','Preview and download the resized file.'],faqs:[['Can I resize to exact pixel dimensions?','Yes. Enter the required width and height in pixels.']]},
  {path:'/tools/image-compressor',title:'Compress Image to 50KB or 100KB Online | BGPic',description:'Compress JPG, PNG, and WebP images online to a target file size such as 20KB, 50KB, or 100KB. Free image size reducer.',h1:'Compress an Image to a Target KB Size',intro:'Reduce photo file size for online forms, email, websites and uploads. Set a target such as 20KB, 50KB, 100KB or 200KB and review the result before submitting it.',steps:['Select an image from your device.','Enter a target file size in KB.','Run compression and check the resulting file size.'],faqs:[['Can I compress a photo to 100KB?','Enter 100KB as the target size and export the compressed image.'],['Will quality stay exactly the same?','Compression can reduce image quality, so review the preview before downloading.']]},
  {path:'/tools/image-converter',title:'Free Image Converter: JPG, PNG, WebP & AVIF | BGPic',description:'Convert images between JPG, PNG, WebP, AVIF, and other supported formats online. Free image format conversion in your browser.',h1:'Convert Images Between JPG, PNG and WebP',intro:'Convert an image to a format that works with your website, app, document or device. Choose a supported output format and download the converted file.',steps:['Upload the image.','Choose the output format.','Export the converted file and verify it opens correctly.'],faqs:[['Can I convert PNG to JPG?','Yes. Select JPG as the output format. JPG does not preserve transparency.']]},
  {path:'/tools/ai-photo-enhancer',title:'AI Photo Enhancer & Image Upscaler Online | BGPic',description:'Enhance photos, sharpen details, reduce blur, and upscale images up to 4x with a free online photo enhancement tool.',h1:'Enhance Photo Quality and Upscale Images',intro:'Improve the appearance of a photo with available sharpening, enhancement and upscaling controls. Compare the output with the original because enhancement cannot recover every missing detail.',steps:['Upload a photo.','Choose the enhancement or upscale setting.','Compare the result and export when satisfied.'],faqs:[['Can enhancement fix every blurry photo?','No. Severely blurred or missing information cannot always be restored.']]},
  {path:'/tools/photo-editor',title:'Free Online Photo Editor: Crop, Rotate & Adjust | BGPic',description:'Edit photos online for free. Crop, rotate, apply filters, add text, adjust colors, and export without watermarks or sign-up.',h1:'Edit Photos Online for Free',intro:'Make common photo adjustments in one browser-based editor. Crop and rotate images, apply filters, add text, adjust color and lighting, then export the finished image.',steps:['Upload a photo.','Use crop, rotate, filters, text or adjustment controls.','Preview and download the result.'],faqs:[['Can I crop and rotate a photo?','Yes. Use the crop and rotation controls in the editor.']]},
  {path:'/tools/passport-photo-maker',title:'Passport Size Photo Maker Online Free | BGPic',description:'Create passport and visa photos online with country-specific sizes, background options, and printable photo sheets. Free passport photo maker.',h1:'Create Passport and Visa Photos Online',intro:'Prepare a passport or visa photo using country-specific size presets and background options. Always verify the latest requirements from the issuing authority before submitting a photo.',steps:['Choose the country and document preset.','Upload and position a recent front-facing photo.','Check dimensions and background, then export.'],faqs:[['Will every photo be accepted by an authority?','No tool can guarantee acceptance. The issuing authority makes the final decision.']]},
  {path:'/tools/bulk-image-editor',title:'Bulk Image Resizer & Compressor Online | BGPic',description:'Resize and compress multiple images in one batch, then download your processed files together as a ZIP. Free bulk image tools.',h1:'Resize and Compress Multiple Images in Bulk',intro:'Process a group of images with consistent output settings. Bulk processing is useful for product catalogs, photo collections and website assets.',steps:['Select multiple supported image files.','Choose resize or compression settings.','Process the batch and download the files.'],faqs:[['Can I process multiple images at once?','Yes. Add multiple supported files to the batch processor.']]},
  {path:'/tools/social-media-image-maker',title:'Social Media Image Maker: Post & Cover Sizes | BGPic',description:'Create correctly sized images for Instagram, Facebook, YouTube, TikTok, LinkedIn, Pinterest, and other social platforms.',h1:'Create Images for Social Media Sizes',intro:'Prepare graphics using ready-made dimensions for supported social platforms. Choose a platform and layout, then export the image at the selected canvas size.',steps:['Choose a platform and image type.','Create your design on the preset canvas.','Export and review the graphic on the target platform.'],faqs:[['Can I create a YouTube thumbnail?','Yes. Choose the YouTube thumbnail preset.']]},
  {path:'/tools/image-to-pdf',title:'JPG to PDF Converter Online Free | BGPic',description:'Convert JPG, PNG, and other images into a PDF online. Combine multiple photos into one document for free.',h1:'Convert JPG and PNG Images to PDF',intro:'Turn one or more images into a PDF document for sharing, printing or submitting with an online application. Arrange images in the required order and check the final pages.',steps:['Select one or more image files.','Arrange images and choose page settings.','Create and download the PDF.'],faqs:[['Can I combine multiple photos into one PDF?','Yes. Add multiple images to a single PDF document.']]},
  {path:'/tools/pdf-to-jpg',title:'PDF to JPG Converter Online Free | BGPic',description:'Convert PDF pages into JPG or PNG images online. Extract clear images from PDF documents with a free browser-based tool.',h1:'Convert PDF Pages to JPG or PNG Images',intro:'Extract PDF pages as image files for previews, presentations, sharing or editing. Choose the page and available output settings before downloading.',steps:['Choose a PDF file.','Select the page and output format.','Convert and download the image.'],faqs:[['Can I convert PDF pages to JPG?','Yes. Export PDF pages as JPG where the format option is available.']]},
  {path:'/tools/image-to-text',title:'Image to Text Converter (OCR) Online Free | BGPic',description:'Extract editable text from photos, screenshots, and scanned images with an online OCR text reader. Free and easy to use.',h1:'Extract Text from Images with OCR',intro:'Use optical character recognition to turn text in a photo, screenshot or scanned image into editable text. Review names, numbers and punctuation because recognition can make mistakes.',steps:['Upload a clear image containing readable text.','Run OCR and wait for recognition.','Review and correct the extracted text.'],faqs:[['Can OCR read text from screenshots?','Yes. OCR can recognize readable text in supported screenshots and image files.']]},
  {path:'/tools/image-metadata-viewer',title:'Image Metadata Viewer & EXIF Remover | BGPic',description:'View image metadata and EXIF camera details, inspect GPS information, and remove private location metadata from photos.',h1:'View Image Metadata and EXIF Details',intro:'Inspect information embedded in a photo, including camera properties, timestamps and possible GPS location data. Review metadata before sharing sensitive images.',steps:['Select a photo.','Review the metadata fields.','Use the clean export option when available.'],faqs:[['Can image metadata reveal location?','Some photos contain GPS coordinates. Review metadata before sharing.']]},
  {path:'/tools/image-color-tools',title:'Image Color Tools, QR & Barcode Utilities | BGPic',description:'Use free image utilities including color tools, QR code and barcode helpers, Base64 tools, and favicon utilities.',h1:'Free Image Color and Utility Tools',intro:'Use a collection of small utilities for common image and design workflows, including color selection, QR and barcode helpers, Base64 tasks and favicon utilities.',steps:['Open the relevant utility.','Enter a color, text or data value.','Generate and copy or download the result.'],faqs:[['Are QR and barcode tools included?','Yes. The utilities section includes QR and barcode-related helpers.']]},
  {path:'/history',title:'Temporary Image Editing History | BGPic',description:'View recent image edits stored temporarily in your browser. Your local history is private and is not a public gallery.',h1:'Your Recent Editing History',intro:'Review recent image edits stored locally in your browser. This private history is not a public gallery.',noindex:true},
  {path:'/about',title:'About BGPic: Free Privacy-First Image Tools',description:'Learn about BGPic, a free online image editing workspace for private, browser-based photo processing without sign-up.',h1:'About BGPic',intro:'BGPic brings everyday image editing and conversion tools together in one browser-based workspace. Built for students, job applicants, creators, e-commerce sellers, and general users worldwide without requiring an account or paid subscription.',links:[['Explore tools','/tools'],['Privacy policy','/privacy'],['Contact','/contact']]},
  {path:'/privacy',title:'Privacy Policy | BGPic',description:'Read the BGPic privacy policy covering browser-based image processing, Google AdSense cookies, analytics, data retention, and user privacy rights.',h1:'Privacy Policy',intro:'Read how BGPic handles temporary image processing, browser history, Google Analytics (when enabled), Google AdSense advertising cookies, device information, data retention and user rights.',links:[['About','/about'],['Terms of use','/terms'],['Contact','/contact'],['How Google uses information from partner sites','https://policies.google.com/technologies/partner-sites'],['Google Ads Settings','https://adssettings.google.com/'],['About Ads choices','https://www.aboutads.info/choices/']]},
  {path:'/terms',title:'Terms of Use | BGPic',description:'Read the terms and acceptable-use guidelines for BGPic free online image editing and conversion tools.',h1:'Terms of Use',intro:'These terms explain acceptable use, copyright, image ownership, service availability and liability limitations for BGPic online image tools. Users remain responsible for ensuring they have rights to process and export their files.',links:[['Privacy policy','/privacy'],['Contact','/contact']]},
  {path:'/faq',title:'Image Editing Tools FAQ | BGPic',description:'Find answers about image compression, target KB sizes, background removal, photo resizing, passport photos, and PDF tools.',h1:'Frequently Asked Questions',intro:'Find practical answers about image resizing, compression, format conversion, background removal, passport photos, PDF tools and OCR on BGPic.',links:[['Image compressor','/tools/image-compressor'],['Image resizer','/tools/image-resizer'],['All tools','/tools']]},
  {path:'/contact',title:'Contact & Support | BGPic',description:'Get help with BGPic image editing tools, find placeholder support contact info, report bugs, and review troubleshooting tips.',h1:'Contact and Support',intro:'For support, bug reports or feedback about BGPic image tools, use the support email placeholder (support@example.com — update with your live domain inbox before AdSense review) or the public GitHub issue tracker. Do not include sensitive images or personal details in public reports.',links:[['FAQ','/faq'],['About','/about'],['Privacy policy','/privacy'],['GitHub issue tracker','https://github.com/Suhan-Ahmad226/PixelStudio/issues']]}
];

// Shared canonical source for route titles, descriptions, H1s and introductions.
for (const page of pages) {
  const canonical = SEO_PAGES[page.path];
  if (!canonical) throw new Error(`Missing shared SEO metadata for ${page.path}`);
  Object.assign(page, canonical);
}

const GUIDE_SECTIONS = {
  '/tools/background-remover': [
    {heading:'Best uses', text:'Prepare transparent subject cutouts for product listings, portraits, profile pictures and design layouts.'},
    {heading:'Prepare and refine your image', bullets:['Choose a sharp photo with a clearly visible subject.','Review hair, glasses, fabric and other fine edges at a closer zoom.','Export as PNG when transparency must be preserved.']},
    {heading:'Limitations and troubleshooting', bullets:['Automatic selection may struggle with reflective, transparent or low-contrast objects.','If edges look rough, use a clearer source image and refine the selection before exporting.']},
  ],
  '/tools/background-changer': [
    {heading:'Best uses', text:'Replace a distracting background with a solid colour, gradient or supported custom image.'},
    {heading:'Step-by-step tips', bullets:['Upload a photo with the full subject visible.','Choose a background with enough contrast and adjust subject placement.','Inspect hair edges, shadows and crop before downloading.']},
    {heading:'Limitations', text:'The replacement quality depends on subject selection. A new background does not automatically make an image compliant with passport or visa rules.'},
  ],
  '/tools/image-resizer': [
    {heading:'When to resize', text:'Use exact dimensions for website uploads, application forms, profile images, product catalogues and print layouts.'},
    {heading:'How to get the right dimensions', bullets:['Check the destination width and height before editing.','Keep the aspect ratio locked to avoid stretching; use crop when a different shape is required.','Review pixel dimensions and file size after export.']},
    {heading:'Quality notes', text:'Upscaling cannot recreate details missing from the source. Print size depends on pixel dimensions and the selected DPI.'},
  ],
  '/tools/image-compressor': [
    {heading:'When to compress', text:'Reduce photos for online forms, email, websites and upload limits such as 20KB, 50KB, 100KB or 200KB.'},
    {heading:'Recommended workflow', bullets:['Check the destination size limit and accepted formats.','Try JPG or WebP for photographs; use PNG when transparency or crisp lossless edges matter.','If the target cannot be reached, reduce image dimensions and try again.','Inspect faces, text and fine details before submitting.']},
    {heading:'Why a target may not be exact', text:'A target size is not guaranteed for every format and image. Smaller files can show compression artefacts or reduced detail.'},
  ],
  '/tools/image-converter': [
    {heading:'Choose the right output format', bullets:['Use PNG when transparent pixels or crisp flat graphics matter.','Use JPG for common photographs when transparency is not needed.','Use WebP when the destination supports it and a compact web image is useful.']},
    {heading:'Conversion workflow', text:'Upload the original, choose a supported output format, export the converted file and open it once to verify the result.'},
    {heading:'Limitations', text:'JPG does not preserve transparency. Changing the format does not necessarily reduce image dimensions or file size.'},
  ],
  '/tools/ai-photo-enhancer': [
    {heading:'Best uses', text:'Improve the appearance of soft, low-resolution or slightly noisy images with the enhancement options available in the editor.'},
    {heading:'Get better results', bullets:['Start with the best original file available.','Compare the before and after result at 100% zoom.','Avoid excessive sharpening and upscale only when larger dimensions are needed.']},
    {heading:'Limitations', text:'Enhancement cannot reliably reconstruct information that is completely missing. Results vary by image, device, model availability and settings.'},
  ],
  '/tools/photo-editor': [
    {heading:'A practical editing order', bullets:['Upload the highest-quality original available.','Crop and rotate before making colour or lighting adjustments.','Apply filters or text overlays, then review the final export at its intended display size.']},
    {heading:'Design tips', text:'Keep important text and logos away from the canvas edges and maintain enough contrast for mobile viewing.'},
    {heading:'Limitations', text:'Heavy edits can reduce image quality or change the original appearance. Effects may vary across browsers and devices.'},
  ],
  '/tools/passport-photo-maker': [
    {heading:'Before creating an official photo', text:'Check the latest official dimensions, background, head position, expression and other rules for your country and document type.'},
    {heading:'Photo preparation', bullets:['Use a recent, evenly lit, front-facing photo.','Keep the full head visible and position the face centrally.','Review the background and print dimensions before export.']},
    {heading:'Important notice', text:'Presets are a convenience and may not reflect every policy change. BGPic cannot guarantee acceptance by a passport office, embassy or other authority.'},
  ],
  '/tools/bulk-image-editor': [
    {heading:'Best uses', text:'Apply consistent settings to product photos, website assets and personal image collections in one batch.'},
    {heading:'Batch workflow', bullets:['Group files that need the same output settings.','Test the settings on one representative image first.','Keep original backups and inspect the ZIP after processing.']},
    {heading:'Batch limits', text:'The current batch limit is 50 files and 100MB total. Large batches use device memory and may take longer on phones or older computers.'},
  ],
  '/tools/social-media-image-maker': [
    {heading:'Choose a platform and placement', text:'Select the intended platform and image type, such as a feed post, story, cover, profile image or thumbnail.'},
    {heading:'Design tips', bullets:['Keep important text and logos inside the safe area.','Use strong contrast and readable type at mobile size.','Check the platform’s current upload recommendations before publishing.']},
    {heading:'Limitations', text:'Social platforms can change recommended dimensions and crop previews. A correctly sized canvas cannot guarantee identical display on every platform.'},
  ],
  '/tools/image-to-pdf': [
    {heading:'Best uses', text:'Combine photos or scanned pages into one PDF for sharing, printing or online submissions.'},
    {heading:'Create a clear PDF', bullets:['Arrange source images in the required page order.','Check the recipient’s page size and orientation requirements.','Review every page and open the exported PDF before submitting.']},
    {heading:'Limitations', text:'A PDF made from images usually contains image pages, not automatically searchable text. Output size depends on the source images and page settings.'},
  ],
  '/tools/pdf-to-jpg': [
    {heading:'Best uses', text:'Export PDF pages as image files for previews, presentations, sharing or further editing.'},
    {heading:'Conversion tips', bullets:['Choose the pages and output format you actually need.','Select a resolution that balances clarity and file size.','Check small text, diagrams and page edges after conversion.']},
    {heading:'Processing limits', text:'The current workflow supports up to 30 pages and 100MB input/output. Text in a JPG or PNG export is no longer directly selectable as PDF text.'},
  ],
  '/tools/image-to-text': [
    {heading:'Best image quality for OCR', bullets:['Use a sharp, well-lit image with text facing upright.','Crop unrelated areas and avoid glare, shadows and motion blur.','Choose the correct OCR language when a language selector is available.']},
    {heading:'Proofread the result', text:'Review names, numbers, dates, punctuation and spelling manually before using or sharing extracted text.'},
    {heading:'Limitations', text:'OCR can struggle with handwriting, decorative fonts, low-resolution images and complex layouts. Recognition depends on language data and source quality.'},
  ],
  '/tools/image-metadata-viewer': [
    {heading:'What metadata can show', text:'Depending on the file, metadata may include camera model, timestamps, image dimensions, software details and GPS coordinates.'},
    {heading:'Protect location privacy', bullets:['Inspect GPS fields before sharing photos publicly.','Use a metadata-clean export option when available.','Check the exported file again if removing metadata is important.']},
    {heading:'Limitations', text:'Not every image contains EXIF or GPS information. Supported fields and removal options depend on the input format and export path.'},
  ],
  '/tools/image-color-tools': [
    {heading:'Utilities available', text:'The utilities area includes colour selection and small design helpers such as QR, barcode, Base64 and favicon-related tasks.'},
    {heading:'Use generated results safely', bullets:['Check the supplied text or data before generating a QR code or barcode.','Test QR codes with a phone camera before printing.','Use sufficient contrast between foreground and background colours.']},
    {heading:'Limitations', text:'Generated codes depend on valid input and the reader app. Available options can vary by browser and device.'},
  ],
  '/about': [
    {heading:'Our purpose and mission', text:'BGPic brings common image editing and document utilities into one browser-based workspace, without requiring a desktop installation, account or paid subscription.'},
    {heading:'Who can use BGPic', bullets:['Students and job applicants preparing compressed photos and PDF documents.','E-commerce sellers cleaning product images and resizing catalogs.','Content creators preparing thumbnails, social banners and color assets.','General users needing fast browser-based image utilities free of charge.']},
    {heading:'How processing works', text:'Most ordinary editing runs locally in your browser without uploading files to an account server. Some features may download model or language data, and selected optional features may use third-party services.'},
    {heading:'Free usage commitment & accuracy', text:'Core image editing tools are provided free to use without sign-up or watermarks. Always verify official photo requirements and review every export before submitting it.'},
  ],
  '/privacy': [
    {heading:'Temporary image processing and uploads', text:'Most ordinary editing tasks run locally inside your browser without uploading your images to a BGPic account server. Temporary history may remain in IndexedDB on your device for up to 24 hours (maximum 20 records) and is disabled in Private Mode.'},
    {heading:'Google AdSense, cookies and personalized ads', text:'Third-party vendors, including Google, use cookies to serve ads based on a user’s prior visits to BGPic or other websites. Google’s use of advertising cookies enables it and its partners to serve ads based on visits to this site and/or other sites on the Internet. Read how Google uses information from partner sites at https://policies.google.com/technologies/partner-sites and manage personalized advertising in Google Ads Settings (https://adssettings.google.com/).'},
    {heading:'Google Analytics, IP addresses and device information', text:'BGPic may use Google Analytics 4 (when configured) and Vercel Analytics / Speed Insights to measure traffic, route views and technical performance. Analytics and advertising partners may collect browser type, device characteristics, approximate region or IP-derived network data, referrer URLs and cookie identifiers. Serving personalized ads to visitors in the EEA, UK or Switzerland requires an active Google-certified Consent Management Platform (CMP).'},
    {heading:'Data retention, user rights and contact', text:'BGPic has no user accounts and stores no long-term server-side image galleries. You can clear browser cookies and IndexedDB history at any time, opt out of personalized advertising or contact us using the details on the Contact page.'},
  ],
  '/terms': [
    {heading:'Lawful use, image ownership and copyright', text:'Use BGPic only for lawful purposes. You retain ownership of your files, and you confirm you have the necessary rights to upload, edit and export them without infringing copyright, trademarks or privacy.'},
    {heading:'User responsibilities', bullets:['Verify file dimensions, quality, format and content before relying on an output.','Keep backups of important original files.','Check current official rules for passport, visa, government and exam submissions.','Do not attempt to disrupt service availability, scrape aggressively or misuse advertising integrations.']},
    {heading:'Service availability and liability limitations', text:'OCR can make mistakes, compression can reduce quality and official photo acceptance is not guaranteed. To the extent permitted by applicable law, BGPic is provided as-is without uninterrupted availability guarantees.'},
    {heading:'Third-party services', text:'Third-party analytics, hosting and advertising services are governed by their providers’ respective terms and privacy policies.'},
  ],
  '/faq': [
    {heading:'Do I need an account to use BGPic?', text:'No account or subscription is required. Open a tool from the Tools page, add a file and use the available settings.'},
    {heading:'What are the general image processing limits?', text:'The general image validation limit is 50MB per file, 12,000 pixels per dimension and 32 megapixels total. Individual tools may apply stricter limits.'},
    {heading:'What are the bulk processing and PDF limits?', text:'Bulk processing is limited to 50 files and 100MB total per batch. PDF-to-image processing is limited to 30 pages and 100MB input/output.'},
    {heading:'Why might an image not reach the exact target KB size?', text:'The achievable size depends on image dimensions, format and visual complexity. Try JPG or WebP for photographs, or reduce dimensions if the target is strict.'},
    {heading:'Does every tool work offline?', text:'Not necessarily. Some tools may need to download model or language data, and third-party features require a network connection.'},
    {heading:'How long is editing history stored?', text:'Recent history may remain in browser storage for up to 24 hours and up to 20 records. Enable Private Mode to stop new history records from being saved.'},
  ],
  '/contact': [
    {heading:'Support email (placeholder) & feedback instructions', text:'Replace the placeholder support address (support@example.com) with a real monitored domain inbox before applying for AdSense. When requesting help, describe the tool used, browser version, file format and exact error message.'},
    {heading:'Prepare a useful issue report', bullets:['Name the tool and browser you used.','List the steps that reproduce the issue and include the exact error message.','Mention the file type and approximate size. Do not attach private images, confidential documents, passwords or access tokens.']},
    {heading:'Public issue tracker', text:'Bug reports and feature requests can be submitted through the GitHub issue tracker: https://github.com/Suhan-Ahmad226/PixelStudio/issues.'},
  ],
};

const FAQ_STRUCTURED_DATA = [
  ['Do I need an account to use BGPic?', 'No account or subscription is required. Open a tool from the Tools page, add a file and use the available settings.'],
  ['What are the general image processing limits?', 'The general image validation limit is 50MB per file, 12,000 pixels per dimension and 32 megapixels total. Individual tools may apply stricter limits.'],
  ['What are the bulk processing and PDF limits?', 'Bulk processing is limited to 50 files and 100MB total per batch. PDF-to-image processing is limited to 30 pages and 100MB input/output.'],
  ['Why might an image not reach the exact target KB size?', 'The achievable size depends on dimensions, format and image complexity. Try JPG or WebP for photographs, or reduce image dimensions if the target is strict.'],
  ['Does every tool work offline?', 'Not necessarily. Some tools may need to download model or language data, and third-party features require a network connection.'],
  ['How long is editing history stored?', 'Recent history may remain in browser storage for up to 24 hours and up to 20 records. Enable Private Mode to stop new history records from being saved.'],
];

const escapeHtml = (value = '') => String(value).replace(/[&<>"']/g, (char) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const makeGuideSections = (sections = []) => sections.length
  ? '<div class="guide-details">' + sections.map((section) =>
      '<section class="mt-6 border-t border-slate-200 pt-5">' +
      '<h2 class="text-lg font-semibold">' + escapeHtml(section.heading) + '</h2>' +
      (section.text ? '<p class="mt-2 text-sm leading-7">' + escapeHtml(section.text) + '</p>' : '') +
      (section.bullets ? '<ul class="mt-2 list-disc space-y-2 pl-5 text-sm leading-7">' + section.bullets.map((item) => '<li>' + escapeHtml(item) + '</li>').join('') + '</ul>' : '') +
      '</section>'
    ).join('') + '</div>'
  : '';

const absolute = (route) => `${SITE}${route === '/' ? '/' : route}`;
const makeLinks = (links = []) => links.length ? `<nav aria-label="Related pages"><h2>Explore related tools and pages</h2><ul>${links.map(([label, href]) => `<li><a href="${escapeHtml(href)}">${escapeHtml(label)}</a></li>`).join('')}</ul></nav>` : '';
const makeSteps = (steps = []) => steps.length ? `<h2>How to use this tool</h2><ol>${steps.map((step) => `<li>${escapeHtml(step)}</li>`).join('')}</ol>` : '';
const makeFaq = (faqs = []) => faqs.length ? `<section aria-labelledby="prerender-faq"><h2 id="prerender-faq">Frequently asked questions</h2>${faqs.map(([q,a]) => `<details><summary>${escapeHtml(q)}</summary><p>${escapeHtml(a)}</p></details>`).join('')}</section>` : '';

function buildHtml(template, page) {
  const canonical = page.canonical === false ? null : absolute(page.path);
  const robots = page.noindex ? 'noindex, nofollow' : 'index, follow';
  const segments = page.path.split('/').filter(Boolean);
  const breadcrumbs = !canonical
    ? []
    : page.path === '/'
      ? [{name:'Home',url:canonical}]
      : [
          {name:'Home',url:absolute('/')},
          ...segments.map((seg, idx) => ({
            name: seg.replace(/-/g, ' '),
            url: absolute(`/${segments.slice(0, idx + 1).join('/')}`),
          })),
        ];
  const schema = canonical ? [
    {'@context':'https://schema.org','@type':'WebPage','name':page.title,'description':page.description,'url':canonical,'inLanguage':'en'},
    {'@context':'https://schema.org','@type':'BreadcrumbList','itemListElement':breadcrumbs.map((item,index)=>({'@type':'ListItem','position':index+1,'name':item.name,'item':item.url}))}
  ] : [];
  if (canonical && page.path === '/') schema.push({'@context':'https://schema.org','@type':'WebSite','name':'BGPic','url':canonical,'inLanguage':'en'});
  if (canonical && page.path.startsWith('/tools/')) schema.push({'@context':'https://schema.org','@type':'SoftwareApplication','name':page.h1,'applicationCategory':'MultimediaApplication','operatingSystem':'Any','url':canonical,'description':page.description,'isAccessibleForFree':true,'offers':{'@type':'Offer','price':'0','priceCurrency':'USD'}});
  const faqItems = page.faqs?.length ? page.faqs : page.path === '/faq' ? FAQ_STRUCTURED_DATA : [];
  const faqSchema = faqItems.length ? {'@context':'https://schema.org','@type':'FAQPage','mainEntity':faqItems.map(([q,a])=>({'@type':'Question','name':q,'acceptedAnswer':{'@type':'Answer','text':a}}))} : null;
  if (faqSchema) schema.push(faqSchema);
  const tags = [
    ['meta[name="description"]','name','description',page.description],
    ['meta[name="robots"]','name','robots',robots],
    ['meta[property="og:title"]','property','og:title',page.title],
    ['meta[property="og:description"]','property','og:description',page.description],
    ['meta[property="og:type"]','property','og:type','website'],
    ['meta[property="og:site_name"]','property','og:site_name','BGPic'],
    ['meta[property="og:url"]','property','og:url',canonical || `${SITE}/404.html`],
    ['meta[property="og:image"]','property','og:image',OG_IMAGE],
    ['meta[property="og:image:alt"]','property','og:image:alt','BGPic free online image editing tools'],
    ['meta[name="twitter:card"]','name','twitter:card','summary_large_image'],
    ['meta[name="twitter:title"]','name','twitter:title',page.title],
    ['meta[name="twitter:description"]','name','twitter:description',page.description],
    ['meta[name="twitter:image"]','name','twitter:image',OG_IMAGE]
  ];
  let html = template.replace(/<title>[^<]*<\/title>/i, `<title>${escapeHtml(page.title)}</title>`);
  for (const [, attr, key, value] of tags) {
    const re = new RegExp(`<meta[^>]*${attr}=["']${key}["'][^>]*>`, 'i');
    const element = `<meta ${attr}="${key}" content="${escapeHtml(value)}" />`;
    html = re.test(html) ? html.replace(re, element) : html.replace('</head>', `  ${element}\n  </head>`);
  }
  if (page.noindex) {
    html = html
      .replace(/<meta[^>]*name=["']google-adsense-account["'][^>]*>\s*/gi, '')
      .replace(/<script[^>]*id=["']google-adsense-script["'][^>]*><\/script>\s*/gi, '')
      .replace(/<script[^>]*pagead2\.googlesyndication\.com\/pagead\/js\/adsbygoogle\.js[^>]*><\/script>\s*/gi, '');
  }
  const canonicalTag = canonical ? `<link rel="canonical" href="${escapeHtml(canonical)}" />` : '';
  if (canonical) {
    html = /<link[^>]+rel=["']canonical["']/i.test(html) ? html.replace(/<link[^>]+rel=["']canonical["'][^>]*>/i, canonicalTag) : html.replace('</head>', `  ${canonicalTag}\n  </head>`);
  } else {
    html = html.replace(/<link[^>]+rel=["']canonical["'][^>]*>/i, '');
  }
  const jsonLd = schema.map((item) => `<script type="application/ld+json">${JSON.stringify(item).replace(/</g,'\\u003c')}</script>`).join('\n    ');
  html = html.replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>/i, '');
  html = html.replace('</head>', `  ${jsonLd}\n  </head>`);
  const content = `<main id="prerendered-content"><article><h1>${escapeHtml(page.h1)}</h1><p>${escapeHtml(page.intro)}</p>${makeSteps(page.steps)}${makeFaq(page.faqs)}${makeGuideSections(GUIDE_SECTIONS[page.path])}${makeLinks(page.links)}</article></main>`;
  html = html.replace('<div id="root"></div>', `<div id="root">${content}</div>`);
  return html;
}

if (!fs.existsSync(path.join(DIST, 'index.html'))) throw new Error('Vite build output dist/index.html was not found.');
const template = fs.readFileSync(path.join(DIST, 'index.html'), 'utf8');
for (const page of pages) {
  const relative = page.path === '/' ? 'index.html' : path.join(page.path.slice(1), 'index.html');
  const output = path.join(DIST, relative);
  fs.mkdirSync(path.dirname(output), {recursive:true});
  fs.writeFileSync(output, buildHtml(template, page));
}

const notFoundPage = {
  path: '/404.html',
  canonical: false,
  noindex: true,
  title: 'Page Not Found | BGPic',
  description: 'The page you are looking for could not be found.',
  h1: 'Page not found',
  intro: 'The address may be incorrect, or the page may have moved. Return to the homepage or explore the available image tools.',
  links: [['Home','/'],['All image tools','/tools']],
};
fs.writeFileSync(path.join(DIST, '404.html'), buildHtml(template, notFoundPage));
console.log(`Pre-rendered ${pages.length} route HTML files and a custom 404 page.`);
