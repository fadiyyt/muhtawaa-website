const assert = require('assert/strict');
const fs = require('fs');
const path = require('path');
const tools = require('../assets/js/tools/document-media-tools.js');
const { algorithms } = tools;
const root = path.resolve(__dirname, '..');

function fakeFile(name, type, size = 1024) { return { name, type, size }; }

const toolForms = {
  'pdf-to-jpg': 'image-format', 'heic-to-jpg': 'heic-quality', 'pdf-compressor': 'compress-quality',
  'pdf-to-word': 'media-form', 'arabic-ocr': 'media-form', 'video-to-mp3': 'media-form'
};
for (const [slug, marker] of Object.entries(toolForms)) {
  const markup = algorithms.renderMarkup(slug);
  assert.ok(markup.includes('<form') && markup.includes(`id="${marker}"`), `Missing interface for ${slug}`);
}
console.log('OK all six tools render a dedicated interactive form');

assert.equal(algorithms.validateFile(fakeFile('brief.pdf', 'application/pdf'), 'pdf', 50 * 1024 * 1024), '');
assert.match(algorithms.validateFile(fakeFile('brief.txt', 'text/plain'), 'pdf', 50 * 1024 * 1024), /PDF/);
assert.match(algorithms.validateFile(fakeFile('empty.pdf', 'application/pdf', 0), 'pdf', 50 * 1024 * 1024), /غير فارغ/);
assert.match(algorithms.validateFile(fakeFile('large.pdf', 'application/pdf', 51 * 1024 * 1024), 'pdf', 50 * 1024 * 1024), /أكبر من الحد/);
console.log('OK PDF type, empty-file, and maximum-size checks');

assert.equal(algorithms.validateFile(fakeFile('photo.HEIC', '', 2048), 'heic', 50 * 1024 * 1024), '');
assert.equal(algorithms.validateFile(fakeFile('photo.heif', 'image/heif'), 'heic', 50 * 1024 * 1024), '');
assert.match(algorithms.validateFile(fakeFile('photo.jpg', 'image/jpeg'), 'heic', 50 * 1024 * 1024), /HEIC أو HEIF/);
console.log('OK HEIC/HEIF acceptance and unsupported-image rejection');

assert.equal(algorithms.validateFile(fakeFile('scan.webp', 'image/webp'), 'image', 15 * 1024 * 1024), '');
assert.equal(algorithms.validateFile(fakeFile('scan.pdf', 'application/pdf'), 'pdf', 15 * 1024 * 1024), '');
assert.equal(algorithms.validatePageCount(1, 50), true);
assert.equal(algorithms.validatePageCount(50, 50), true);
assert.equal(algorithms.validatePageCount(51, 50), false);
assert.equal(algorithms.validatePageCount(5, 5), true);
assert.equal(algorithms.validatePageCount(6, 5), false);
assert.equal(algorithms.validatePageCount(0, 5), false);
console.log('OK PDF page limits and OCR five-page boundary');

assert.equal(algorithms.videoDurationAllowed(0.1), true);
assert.equal(algorithms.videoDurationAllowed(600), true);
assert.equal(algorithms.videoDurationAllowed(600.01), false);
assert.equal(algorithms.videoDurationAllowed(0), false);
assert.equal(algorithms.videoDurationAllowed(Infinity), false);
assert.equal(algorithms.validateFile(fakeFile('movie.mp4', 'video/mp4'), 'video', 150 * 1024 * 1024), '');
assert.match(algorithms.validateFile(fakeFile('movie.exe', 'application/octet-stream'), 'video', 150 * 1024 * 1024), /صيغة الملف غير مدعومة/);
console.log('OK video format, zero duration, and 10-minute limit');

assert.equal(algorithms.safeQuality(0.7), 0.7);
assert.equal(algorithms.safeQuality(0), 0.35);
assert.equal(algorithms.safeQuality(1), 0.95);
assert.equal(algorithms.safeQuality(NaN), 0.8);
assert.equal(algorithms.basename('../../صورة سفر!.HEIC'), 'صورة-سفر');
assert.equal(algorithms.floatToPcm16(-2), -32768);
assert.equal(algorithms.floatToPcm16(2), 32767);
assert.equal(algorithms.floatToPcm16(0), 0);
console.log('OK quality bounds, safe file names, and PCM clipping');

const lines = algorithms.groupPdfText([
  { str: 'الصفحة', transform: [1, 0, 0, 1, 100, 700], width: 30 },
  { str: 'الأولى', transform: [1, 0, 0, 1, 160, 700], width: 30 },
  { str: 'سطر', transform: [1, 0, 0, 1, 100, 680], width: 20 }
]);
assert.deepEqual(lines, ['الأولى الصفحة', 'سطر']);
console.log('OK PDF text regrouping across lines and right-to-left positions');

const docx = algorithms.makeDocx([['نص أول & مراجعة'], ['صفحة ثانية']]);
assert.equal(docx[0], 0x50);
assert.equal(docx[1], 0x4b);
let offset = 0;
const zipEntries = new Map();
const view = new DataView(docx.buffer, docx.byteOffset, docx.byteLength);
while (offset + 30 < docx.length && view.getUint32(offset, true) === 0x04034b50) {
  const nameLength = view.getUint16(offset + 26, true);
  const extraLength = view.getUint16(offset + 28, true);
  const size = view.getUint32(offset + 18, true);
  const name = new TextDecoder().decode(docx.subarray(offset + 30, offset + 30 + nameLength));
  const dataStart = offset + 30 + nameLength + extraLength;
  zipEntries.set(name, new TextDecoder().decode(docx.subarray(dataStart, dataStart + size)));
  offset = dataStart + size;
}
assert.equal(zipEntries.size, 4);
assert.match(zipEntries.get('word/document.xml'), /نص أول &amp; مراجعة/);
assert.match(zipEntries.get('word/document.xml'), /w:type="page"/);
assert.ok(zipEntries.has('[Content_Types].xml'));
console.log('OK DOCX ZIP structure, Arabic XML escaping, and page breaks');

const moduleSource = fs.readFileSync(path.join(root, 'assets/js/tools/document-media-tools.js'), 'utf8');
const workerSource = fs.readFileSync(path.join(root, 'assets/js/tools/video-mp3-worker.js'), 'utf8');
const networkApiPattern = /\bfetch\s*\(|\bXMLHttpRequest\b|\bsendBeacon\s*\(|\bWebSocket\b/;
const remoteCdnPattern = /https?:\/\/(?:cdn\.jsdelivr\.net|unpkg\.com|cdnjs\.cloudflare\.com)\b/i;
assert.doesNotMatch(moduleSource, networkApiPattern);
assert.doesNotMatch(workerSource, networkApiPattern);
assert.doesNotMatch(moduleSource, remoteCdnPattern);
assert.doesNotMatch(workerSource, remoteCdnPattern);
assert.match(workerSource, /importScripts\('\/assets\/vendor\/lame\.min\.js'\)/);
assert.match(moduleSource, /workerPath: '\/assets\/vendor\/tesseract\/worker\.min\.js'/);
assert.match(moduleSource, /langPath: '\/assets\/vendor\/tessdata'/);
for (const asset of [
  'assets/vendor/pdfjs/pdf.min.js', 'assets/vendor/pdfjs/pdf.worker.min.js',
  'assets/vendor/heic2any.min.js', 'assets/vendor/tesseract/tesseract.min.js',
  'assets/vendor/tesseract/tesseract-core-simd-lstm.wasm', 'assets/vendor/tessdata/ara.traineddata.gz',
  'assets/vendor/lame.min.js'
]) assert.ok(fs.statSync(path.join(root, asset)).size > 0, `Missing local dependency ${asset}`);
console.log('OK no third-party network/upload path and required libraries are local');
console.log('All six-tool algorithm and boundary tests passed.');
