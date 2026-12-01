/**
 * OCR with tesseract.js: image (or PDF) -> { text, confidence }.
 *
 * One worker is created on first use and reused (creating a worker takes a
 * few seconds). The English language data (~10 MB) is downloaded once on
 * first use and cached in <repo>/.cache/tesseract.
 *
 * PDF: the first page is rendered to a PNG image (pdf-to-img), then OCR'd.
 */
const path = require('path');

let workerPromise = null;

function getWorker() {
  if (!workerPromise) {
    const { createWorker } = require('tesseract.js');
    workerPromise = createWorker('eng', 1, {
      cachePath: path.resolve(__dirname, '../../../.cache/tesseract'),
    });
  }
  return workerPromise;
}

/** confidence is 0-100: how sure tesseract is about the text it read */
async function recognizeImage(imageBuffer) {
  const worker = await getWorker();
  const { data } = await worker.recognize(imageBuffer);
  return { text: data.text || '', confidence: Math.round(data.confidence || 0) };
}

/** Render page 1 of a PDF to a PNG buffer. */
async function pdfFirstPageToPng(pdfBuffer) {
  // pdf-to-img is an ES module, so it is loaded with import()
  const { pdf } = await import('pdf-to-img');
  const document = await pdf(pdfBuffer, { scale: 2 }); // scale 2 = sharper image = better OCR
  for await (const page of document) return page; // only the first page
  throw new Error('PDF has no pages');
}

/** OCR any supported document. fileType: 'jpg' | 'png' | 'webp' | 'pdf' */
async function recognizeDocument(buffer, fileType) {
  const image = fileType === 'pdf' ? await pdfFirstPageToPng(buffer) : buffer;
  return recognizeImage(image);
}

async function terminateOcr() {
  if (workerPromise) {
    const worker = await workerPromise;
    await worker.terminate();
    workerPromise = null;
  }
}

module.exports = { recognizeImage, recognizeDocument, pdfFirstPageToPng, terminateOcr };
