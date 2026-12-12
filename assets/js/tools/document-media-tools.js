(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else {
    root.MuhtawaaMediaTools = root.MuhtawaaMediaTools || {};
    for (const slug of ['pdf-to-jpg', 'heic-to-jpg', 'pdf-compressor', 'pdf-to-word', 'arabic-ocr', 'video-to-mp3']) root.MuhtawaaMediaTools[slug] = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const limits = {
    'pdf-to-jpg': { bytes: 50 * 1024 * 1024, pages: 50, label: 'PDF' },
    'heic-to-jpg': { bytes: 50 * 1024 * 1024, pages: 1, label: 'HEIC' },
    'pdf-compressor': { bytes: 30 * 1024 * 1024, pages: 30, label: 'PDF' },
    'pdf-to-word': { bytes: 30 * 1024 * 1024, pages: 150, label: 'PDF' },
    'arabic-ocr': { bytes: 15 * 1024 * 1024, pages: 5, label: 'ملف' },
    'video-to-mp3': { bytes: 150 * 1024 * 1024, seconds: 600, label: 'فيديو' }
  };
  const pdfSlugs = new Set(['pdf-to-jpg', 'pdf-compressor', 'pdf-to-word', 'arabic-ocr']);
  const typeRules = {
    pdf: { mime: 'application/pdf', extensions: ['pdf'] },
    heic: { mime: 'image/heic', extensions: ['heic', 'heif'] },
    image: { mime: 'image/', extensions: ['jpg', 'jpeg', 'png', 'webp'] },
    video: { mime: 'video/', extensions: ['mp4', 'webm', 'mov', 'ogv', 'ogg', 'm4v'] }
  };

  function safeQuality(value, fallback = 0.8) {
    const number = Number(value);
    return Number.isFinite(number) ? Math.min(0.95, Math.max(0.35, number)) : fallback;
  }

  function basename(name) {
    const part = String(name || 'file').split(/[\\/]/u).pop().replace(/\.[^.]*$/u, '');
    const safe = part.replace(/[^\p{L}\p{N}._-]+/gu, '-').replace(/^-+|-+$/gu, '').slice(0, 80);
    return safe || 'muhtawaa-file';
  }

  function extension(file) {
    return String(file?.name || '').split('.').pop().toLowerCase();
  }

  function isType(file, rule) {
    if (!file || !rule) return false;
    const mime = String(file.type || '').toLowerCase();
    const ext = extension(file);
    return (rule.mime.endsWith('/') ? mime.startsWith(rule.mime) : mime === rule.mime) || rule.extensions.includes(ext);
  }

  function validateFile(file, kind, maxBytes) {
    if (!file || typeof file.size !== 'number' || file.size <= 0) return 'اختر ملفًا غير فارغ.';
    if (file.size > maxBytes) return `حجم الملف أكبر من الحد المسموح (${formatBytes(maxBytes)}). اختر نسخة أصغر.`;
    if (!isType(file, typeRules[kind])) {
      const formats = { pdf: 'PDF', heic: 'HEIC أو HEIF', image: 'JPG أو PNG أو WebP', video: 'MP4 أو WebM أو MOV أو OGV' };
      return `صيغة الملف غير مدعومة. اختر ملف ${formats[kind]}.`;
    }
    return '';
  }

  function formatBytes(bytes) {
    if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(0)} ميغابايت`;
    return `${Math.ceil(bytes / 1024)} كيلوبايت`;
  }

  function validatePageCount(pageCount, maxPages) {
    return Number.isInteger(pageCount) && pageCount > 0 && pageCount <= maxPages;
  }

  function videoDurationAllowed(seconds) {
    return Number.isFinite(seconds) && seconds > 0 && seconds <= limits['video-to-mp3'].seconds;
  }

  function groupPdfText(items, tolerance = 3) {
    const lines = [];
    for (const item of (items || []).filter(part => typeof part.str === 'string' && part.str.trim())) {
      const transform = item.transform || [];
      const x = Number(transform[4]) || 0;
      const y = Number(transform[5]) || 0;
      let line = lines.find(candidate => Math.abs(candidate.y - y) <= tolerance);
      if (!line) { line = { y, items: [] }; lines.push(line); }
      line.items.push({ x, width: Number(item.width) || 0, text: item.str.trim() });
    }
    lines.sort((a, b) => b.y - a.y);
    return lines.map(line => line.items.sort((a, b) => b.x - a.x).map(part => part.text).join(' ').replace(/\s+/gu, ' ').trim()).filter(Boolean);
  }

  function floatToPcm16(value) {
    const sample = Math.max(-1, Math.min(1, Number(value) || 0));
    return sample < 0 ? Math.round(sample * 32768) : Math.round(sample * 32767);
  }

  function xmlEscape(value) {
    return String(value).replace(/&/gu, '&amp;').replace(/</gu, '&lt;').replace(/>/gu, '&gt;').replace(/"/gu, '&quot;').replace(/'/gu, '&apos;');
  }

  const crcTable = (() => {
    const table = new Uint32Array(256);
    for (let n = 0; n < 256; n += 1) {
      let c = n;
      for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      table[n] = c >>> 0;
    }
    return table;
  })();

  function crc32(bytes) {
    let crc = 0xffffffff;
    for (const value of bytes) crc = crcTable[(crc ^ value) & 0xff] ^ (crc >>> 8);
    return (crc ^ 0xffffffff) >>> 0;
  }

  function makeStoredZip(files) {
    const encoder = new TextEncoder();
    const entries = Object.entries(files).map(([name, content]) => {
      const nameBytes = encoder.encode(name);
      const data = typeof content === 'string' ? encoder.encode(content) : new Uint8Array(content);
      return { nameBytes, data, crc: crc32(data), offset: 0 };
    });
    const localSize = entries.reduce((sum, item) => sum + 30 + item.nameBytes.length + item.data.length, 0);
    const centralSize = entries.reduce((sum, item) => sum + 46 + item.nameBytes.length, 0);
    const output = new Uint8Array(localSize + centralSize + 22);
    const view = new DataView(output.buffer);
    let offset = 0;
    for (const item of entries) {
      item.offset = offset;
      view.setUint32(offset, 0x04034b50, true);
      view.setUint16(offset + 4, 20, true);
      view.setUint16(offset + 6, 0x0800, true);
      view.setUint16(offset + 8, 0, true);
      view.setUint32(offset + 14, item.crc, true);
      view.setUint32(offset + 18, item.data.length, true);
      view.setUint32(offset + 22, item.data.length, true);
      view.setUint16(offset + 26, item.nameBytes.length, true);
      output.set(item.nameBytes, offset + 30);
      output.set(item.data, offset + 30 + item.nameBytes.length);
      offset += 30 + item.nameBytes.length + item.data.length;
    }
    const centralOffset = offset;
    for (const item of entries) {
      view.setUint32(offset, 0x02014b50, true);
      view.setUint16(offset + 4, 20, true);
      view.setUint16(offset + 6, 20, true);
      view.setUint16(offset + 8, 0x0800, true);
      view.setUint16(offset + 10, 0, true);
      view.setUint32(offset + 16, item.crc, true);
      view.setUint32(offset + 20, item.data.length, true);
      view.setUint32(offset + 24, item.data.length, true);
      view.setUint16(offset + 28, item.nameBytes.length, true);
      view.setUint32(offset + 42, item.offset, true);
      output.set(item.nameBytes, offset + 46);
      offset += 46 + item.nameBytes.length;
    }
    const centralLength = offset - centralOffset;
    view.setUint32(offset, 0x06054b50, true);
    view.setUint16(offset + 8, entries.length, true);
    view.setUint16(offset + 10, entries.length, true);
    view.setUint32(offset + 12, centralLength, true);
    view.setUint32(offset + 16, centralOffset, true);
    return output;
  }

  function makeDocx(textPages) {
    const pageXml = textPages.map((page, index) => {
      const content = page.length ? page.map(line => `<w:p><w:r><w:t xml:space="preserve">${xmlEscape(line)}</w:t></w:r></w:p>`).join('') : `<w:p><w:r><w:t>لا يوجد نص قابل للاستخراج في هذه الصفحة</w:t></w:r></w:p>`;
      const heading = `<w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>الصفحة ${index + 1}</w:t></w:r></w:p>`;
      return `${heading}${content}${index < textPages.length - 1 ? '<w:p><w:r><w:br w:type="page"/></w:r></w:p>' : ''}`;
    }).join('');
    const document = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${pageXml}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134"/></w:sectPr></w:body></w:document>`;
    const files = {
      '[Content_Types].xml': '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>',
      '_rels/.rels': '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',
      'word/document.xml': document,
      'word/styles.xml': '<?xml version="1.0" encoding="UTF-8"?><w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial"/><w:sz w:val="24"/></w:rPr></w:style><w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:rPr><w:b/><w:sz w:val="30"/></w:rPr></w:style></w:styles>'
    };
    return makeStoredZip(files);
  }

  function pdfEngine() {
    const engine = typeof window !== 'undefined' ? window.pdfjsLib : null;
    if (!engine) throw new Error('تعذر تحميل مكتبة قراءة PDF المحلية. حدّث الصفحة وحاول مرة أخرى.');
    engine.GlobalWorkerOptions.workerSrc = '/assets/vendor/pdfjs/pdf.worker.min.js';
    return engine;
  }

  function pdfLib() {
    const library = typeof window !== 'undefined' ? window.PDFLib : null;
    if (!library) throw new Error('تعذر تحميل مكتبة PDF المحلية. حدّث الصفحة وحاول مرة أخرى.');
    return library;
  }

  async function openPdf(file) {
    const error = validateFile(file, 'pdf', 50 * 1024 * 1024);
    if (error) throw new Error(error);
    const task = pdfEngine().getDocument({ data: new Uint8Array(await file.arrayBuffer()), isEvalSupported: false });
    return task.promise;
  }

  function canvasBlob(canvas, mime, quality) {
    return new Promise((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('تعذر تجهيز الصورة الناتجة. جرّب صيغة أخرى أو دقة أقل.')), mime, quality));
  }

  function createCanvas(width, height) {
    if (width * height > 24_000_000) throw new Error('دقة الصفحة عالية جدًا للمعالجة الآمنة في المتصفح. اختر دقة أقل.');
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d', { alpha: false });
    if (!context) throw new Error('لم يتمكن المتصفح من إنشاء لوحة الرسم لهذه الصفحة.');
    return { canvas, context };
  }

  function renderPdfForm(slug) {
    if (slug === 'pdf-to-jpg') return `<form class="tool-form" id="media-form"><div class="form-field"><label for="media-file">ملف PDF</label><input id="media-file" type="file" accept="application/pdf,.pdf" required><small>حتى 50 ميغابايت و50 صفحة. اختر JPG أو PNG وحدد دقة مناسبة.</small></div><div class="form-grid"><div class="form-field"><label for="image-format">الصيغة</label><select id="image-format"><option value="image/jpeg">JPG أصغر حجمًا</option><option value="image/png">PNG أوضح للنصوص</option></select></div><div class="form-field"><label for="image-scale">دقة الصورة</label><select id="image-scale"><option value="1">عادية</option><option value="1.5" selected>متوسطة (1.5×)</option><option value="2">عالية (2×)</option></select></div></div><p class="tool-note">تُعرض الصفحات داخل متصفحك وتُجهّز الصور على جهازك. لا يتم رفع ملف PDF إلى خادم.</p><div class="action-row"><button class="button-primary" type="submit">حوّل الصفحات إلى صور</button><button class="button-quiet" type="reset">مسح</button></div><div class="result-box" id="media-result" aria-live="polite"></div></form>`;
    if (slug === 'pdf-compressor') return `<form class="tool-form" id="media-form"><div class="form-field"><label for="media-file">ملف PDF</label><input id="media-file" type="file" accept="application/pdf,.pdf" required><small>حتى 30 ميغابايت و30 صفحة.</small></div><div class="form-field"><label for="compress-quality">جودة الصور في الملف الناتج: <span id="quality-label">70</span>%</label><input id="compress-quality" type="range" min="35" max="95" value="70"><small>القيمة الأقل تنتج عادة ملفًا أصغر، وقد تقلل وضوح التفاصيل.</small></div><p class="tool-note">لخفض الحجم، تُحوّل صفحات الملف إلى صور JPG داخل PDF جديد. النص والروابط القابلة للتحديد ستتحول إلى صورة. المعالجة محلية دون رفع الملف.</p><div class="action-row"><button class="button-primary" type="submit">اضغط ملف PDF</button><button class="button-quiet" type="reset">مسح</button></div><div class="result-box" id="media-result" aria-live="polite"></div></form>`;
    if (slug === 'pdf-to-word') return `<form class="tool-form" id="media-form"><div class="form-field"><label for="media-file">ملف PDF نصّي</label><input id="media-file" type="file" accept="application/pdf,.pdf" required><small>حتى 30 ميغابايت و150 صفحة. يدعم استخراج النص القابل للتحديد.</small></div><p class="tool-note">يُنشأ ملف DOCX بترتيب النص والصفحات قدر الإمكان. لا تنتقل الصور أو الجداول أو التنسيقات الأصلية. إذا كان PDF ممسوحًا كصور، استخدم أداة استخراج OCR العربية أولًا.</p><div class="action-row"><button class="button-primary" type="submit">حوّل إلى Word</button><button class="button-quiet" type="reset">مسح</button></div><div class="result-box" id="media-result" aria-live="polite"></div></form>`;
    return '';
  }

  function renderMarkup(slug) {
    if (['pdf-to-jpg', 'pdf-compressor', 'pdf-to-word'].includes(slug)) return renderPdfForm(slug);
    if (slug === 'heic-to-jpg') return `<form class="tool-form" id="media-form"><div class="form-field"><label for="media-file">صورة HEIC أو HEIF</label><input id="media-file" type="file" accept="image/heic,image/heif,.heic,.heif" required><small>حتى 50 ميغابايت. تُحوّل الصورة إلى JPG مع خيار جودة من 35% إلى 95%.</small></div><div class="form-field"><label for="heic-quality">جودة JPG: <span id="quality-label">88</span>%</label><input id="heic-quality" type="range" min="35" max="95" value="88"></div><p class="tool-note">تتم القراءة والتحويل داخل المتصفح باستخدام مكتبة محلية. صيغة JPG لا تحفظ الشفافية أو بيانات الحركة؛ احتفظ بالملف الأصلي.</p><div class="action-row"><button class="button-primary" type="submit">حوّل الصورة إلى JPG</button><button class="button-quiet" type="reset">مسح</button></div><div class="result-box" id="media-result" aria-live="polite"></div></form>`;
    if (slug === 'arabic-ocr') return `<form class="tool-form" id="media-form"><div class="form-field"><label for="media-file">صورة أو PDF ممسوح</label><input id="media-file" type="file" accept="image/jpeg,image/png,image/webp,application/pdf,.jpg,.jpeg,.png,.webp,.pdf" required><small>صورة حتى 15 ميغابايت، أو PDF حتى 5 صفحات. الصيغ المقبولة: JPG وPNG وWebP وPDF.</small></div><p class="tool-note">يتعرف محرك OCR العربي داخل جهازك، وقد يخطئ في الأرقام أو الحركات أو النص منخفض الدقة. راجع النتيجة يدويًا. تُحمّل ملفات المحرك واللغة من الموقع نفسه ولا يُرسل المستند خارجيًا.</p><div class="action-row"><button class="button-primary" type="submit">استخرج النص العربي</button><button class="button-quiet" type="reset">مسح</button></div><div class="result-box" id="media-result" aria-live="polite"></div></form>`;
    if (slug === 'video-to-mp3') return `<form class="tool-form" id="media-form"><div class="form-field"><label for="media-file">ملف فيديو</label><input id="media-file" type="file" accept="video/mp4,video/webm,video/quicktime,video/ogg,.mp4,.webm,.mov,.ogv,.m4v" required><small>حتى 150 ميغابايت و10 دقائق. يدعم الملف الذي يستطيع متصفحك تشغيله.</small></div><p class="tool-note">يستخرج الصوت أثناء تشغيل الفيديو في المتصفح ويحوّله إلى MP3 محليًا. تستغرق المعالجة وقت التشغيل تقريبًا. يتطلب المتصفح دعم صيغة الفيديو وصوتها؛ لن يُرفع الملف. يستخدم الترميز المحلي lamejs (LGPL-3.0).</p><div class="action-row"><button class="button-primary" type="submit">استخرج الصوت إلى MP3</button><button class="button-quiet" type="reset">مسح</button></div><div class="result-box" id="media-result" aria-live="polite"></div></form>`;
    return '';
  }

  function mount(rootElement) {
    const slug = rootElement.dataset.tool;
    if (!limits[slug]) return;
    rootElement.innerHTML = renderMarkup(slug);
    const form = rootElement.querySelector('#media-form');
    const fileInput = rootElement.querySelector('#media-file');
    const result = rootElement.querySelector('#media-result');
    const submit = form.querySelector('button[type="submit"]');
    const activeUrls = new Set();
    let activeWorker = null;
    let activeVideo = null;
    let activeContext = null;
    let activeProcessor = null;
    let activeSource = null;
    let activeGain = null;

    function clearResult() {
      activeUrls.forEach(url => URL.revokeObjectURL(url));
      activeUrls.clear();
      result.replaceChildren();
      result.classList.remove('visible', 'error-message');
    }
    function message(text, isError = false) {
      clearResult();
      result.textContent = text;
      result.classList.add('visible');
      result.classList.toggle('error-message', isError);
    }
    function setBusy(value) { submit.disabled = value; }
    function addDownload(blob, filename, label = `تنزيل ${filename}`) {
      const url = URL.createObjectURL(blob);
      activeUrls.add(url);
      const item = document.createElement('li');
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = filename;
      anchor.textContent = label;
      item.append(anchor);
      return item;
    }
    function addDownloads(blobs, leadText) {
      clearResult();
      const lead = document.createElement('p');
      lead.textContent = leadText;
      const list = document.createElement('ul');
      for (const item of blobs) list.append(addDownload(item.blob, item.name));
      result.append(lead, list);
      result.classList.add('visible');
    }
    function acceptedFile(file, kind, maxBytes) {
      const reason = validateFile(file, kind, maxBytes);
      if (reason) throw new Error(reason);
    }
    function cleanMedia() {
      if (activeVideo) {
        activeVideo.pause();
        activeVideo.removeAttribute('src');
        activeVideo.load();
        if (activeVideo.dataset.objectUrl) URL.revokeObjectURL(activeVideo.dataset.objectUrl);
        activeVideo.remove();
        activeVideo = null;
      }
      try { activeProcessor?.disconnect(); } catch {}
      try { activeSource?.disconnect(); } catch {}
      try { activeGain?.disconnect(); } catch {}
      activeProcessor = null; activeSource = null; activeGain = null;
      if (activeWorker) { activeWorker.terminate(); activeWorker = null; }
      if (activeContext) { activeContext.close().catch(() => {}); activeContext = null; }
      setBusy(false);
    }

    form.addEventListener('reset', () => { setTimeout(() => { cleanMedia(); clearResult(); }, 0); });
    rootElement.querySelector('#compress-quality')?.addEventListener('input', event => { rootElement.querySelector('#quality-label').textContent = event.target.value; });
    rootElement.querySelector('#heic-quality')?.addEventListener('input', event => { rootElement.querySelector('#quality-label').textContent = event.target.value; });
    form.addEventListener('submit', async event => {
      event.preventDefault();
      clearResult();
      cleanMedia();
      const file = fileInput.files?.[0];
      if (!file) return message('اختر ملفًا أولًا.', true);
      setBusy(true);
      try {
        if (slug === 'pdf-to-jpg') await runPdfImages(file);
        else if (slug === 'pdf-compressor') await runPdfCompression(file);
        else if (slug === 'pdf-to-word') await runPdfToWord(file);
        else if (slug === 'heic-to-jpg') await runHeic(file);
        else if (slug === 'arabic-ocr') await runOcr(file);
        else if (slug === 'video-to-mp3') await runVideo(file);
      } catch (error) {
        message(error instanceof Error ? error.message : 'تعذرت معالجة الملف. تحقق من صيغته وحاول مجددًا.', true);
        cleanMedia();
      } finally {
        setBusy(false);
      }
    });

    async function runPdfImages(file) {
      acceptedFile(file, 'pdf', limits[slug].bytes);
      message('جارٍ فتح PDF محليًا…');
      const pdf = await openPdf(file);
      if (!validatePageCount(pdf.numPages, limits[slug].pages)) throw new Error('عدد الصفحات يتجاوز الحد وهو 50 صفحة.');
      const mime = rootElement.querySelector('#image-format').value;
      const scale = Number(rootElement.querySelector('#image-scale').value);
      const quality = 0.9;
      const base = basename(file.name);
      const images = [];
      for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
        message(`جارٍ تحويل الصفحة ${pageNumber} من ${pdf.numPages}…`);
        const page = await pdf.getPage(pageNumber);
        const viewport = page.getViewport({ scale });
        const { canvas, context } = createCanvas(Math.ceil(viewport.width), Math.ceil(viewport.height));
        await page.render({ canvasContext: context, viewport }).promise;
        const blob = await canvasBlob(canvas, mime, quality);
        const extension = mime === 'image/png' ? 'png' : 'jpg';
        images.push({ blob, name: `${base}-page-${String(pageNumber).padStart(3, '0')}.${extension}` });
        canvas.width = 0; canvas.height = 0;
        page.cleanup();
      }
      addDownloads(images, `اكتمل تحويل ${images.length} صفحة محليًا. نزّل الصور المطلوبة:`);
      await pdf.destroy();
    }

    async function runPdfCompression(file) {
      acceptedFile(file, 'pdf', limits[slug].bytes);
      message('جارٍ قراءة صفحات PDF محليًا…');
      const pdf = await openPdf(file);
      if (!validatePageCount(pdf.numPages, limits[slug].pages)) throw new Error('ضغط PDF متاح حتى 30 صفحة في الملف الواحد.');
      const quality = safeQuality(Number(rootElement.querySelector('#compress-quality').value) / 100);
      const PDFLib = pdfLib();
      const output = await PDFLib.PDFDocument.create();
      for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
        message(`جارٍ ضغط الصفحة ${pageNumber} من ${pdf.numPages}…`);
        const page = await pdf.getPage(pageNumber);
        const viewport = page.getViewport({ scale: 1 });
        const ratio = Math.min(1, Math.sqrt(18_000_000 / (viewport.width * viewport.height)));
        const scaled = page.getViewport({ scale: ratio });
        const { canvas, context } = createCanvas(Math.ceil(scaled.width), Math.ceil(scaled.height));
        await page.render({ canvasContext: context, viewport: scaled }).promise;
        const jpeg = await canvasBlob(canvas, 'image/jpeg', quality);
        const embedded = await output.embedJpg(new Uint8Array(await jpeg.arrayBuffer()));
        const outPage = output.addPage([viewport.width, viewport.height]);
        outPage.drawImage(embedded, { x: 0, y: 0, width: viewport.width, height: viewport.height });
        canvas.width = 0; canvas.height = 0;
        page.cleanup();
      }
      const bytes = await output.save({ useObjectStreams: true });
      addDownloads([{ blob: new Blob([bytes], { type: 'application/pdf' }), name: `${basename(file.name)}-compressed.pdf` }], 'اكتمل إنشاء PDF مضغوط محليًا. تحقق من وضوح الصفحات قبل استخدامه.');
      await pdf.destroy();
    }

    async function runPdfToWord(file) {
      acceptedFile(file, 'pdf', limits[slug].bytes);
      message('جارٍ استخراج النص من PDF…');
      const pdf = await openPdf(file);
      if (!validatePageCount(pdf.numPages, limits[slug].pages)) throw new Error('الحد الأقصى للتحويل هو 150 صفحة.');
      const pages = [];
      let total = 0;
      for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
        message(`جارٍ استخراج الصفحة ${pageNumber} من ${pdf.numPages}…`);
        const page = await pdf.getPage(pageNumber);
        const content = await page.getTextContent({ includeMarkedContent: false });
        const lines = groupPdfText(content.items);
        total += lines.join(' ').length;
        pages.push(lines);
        page.cleanup();
      }
      await pdf.destroy();
      if (total < 10) throw new Error('لم يظهر نص قابل للاستخراج. يبدو أن الملف ممسوح كصور؛ استخدم أداة OCR العربية ثم انسخ النص إلى Word.');
      const docx = makeDocx(pages);
      addDownloads([{ blob: new Blob([docx], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }), name: `${basename(file.name)}.docx` }], 'اكتمل إنشاء ملف Word. راجع ترتيب النص والتنسيق قبل الاعتماد عليه.');
    }

    async function runHeic(file) {
      acceptedFile(file, 'heic', limits[slug].bytes);
      if (typeof window.heic2any !== 'function') throw new Error('تعذر تحميل محول HEIC المحلي. حدّث الصفحة وحاول مرة أخرى.');
      message('جارٍ تحويل الصورة داخل المتصفح…');
      const quality = safeQuality(Number(rootElement.querySelector('#heic-quality').value / 100), 0.88);
      const converted = await window.heic2any({ blob: file, toType: 'image/jpeg', quality });
      const blobs = Array.isArray(converted) ? converted : [converted];
      const files = blobs.map((blob, index) => ({ blob, name: `${basename(file.name)}${blobs.length > 1 ? `-${index + 1}` : ''}.jpg` }));
      addDownloads(files, 'اكتمل التحويل محليًا. احتفظ بالأصل إذا احتجت الشفافية أو بيانات الحركة.');
    }

    async function getOcrWorker() {
      if (!window.Tesseract?.createWorker) throw new Error('تعذر تحميل محرك OCR العربي المحلي. حدّث الصفحة وحاول مرة أخرى.');
      return window.Tesseract.createWorker('ara', window.Tesseract.OEM.LSTM_ONLY, {
        workerPath: '/assets/vendor/tesseract/worker.min.js',
        corePath: '/assets/vendor/tesseract/tesseract-core-simd-lstm.js',
        langPath: '/assets/vendor/tessdata',
        gzip: true,
        logger: event => {
          if (event.status && event.status.includes('recogn')) {
            const percent = Number.isFinite(event.progress) ? ` ${Math.round(event.progress * 100)}%` : '';
            result.textContent = `محرك OCR العربي يعمل محليًا${percent}…`;
          }
        }
      });
    }

    async function runOcr(file) {
      const isPdf = isType(file, typeRules.pdf);
      acceptedFile(file, isPdf ? 'pdf' : 'image', limits[slug].bytes);
      message('جارٍ تجهيز محرك OCR العربي المحلي؛ قد يستغرق التحميل الأول قليلًا…');
      const worker = await getOcrWorker();
      activeWorker = worker;
      const texts = [];
      try {
        if (isPdf) {
          const pdf = await openPdf(file);
          if (!validatePageCount(pdf.numPages, limits[slug].pages)) throw new Error('استخراج النص من PDF متاح حتى 5 صفحات في العملية الواحدة.');
          for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
            result.textContent = `جارٍ التعرف على الصفحة ${pageNumber} من ${pdf.numPages}…`;
            const page = await pdf.getPage(pageNumber);
            const base = page.getViewport({ scale: 1.5 });
            const factor = Math.min(1, Math.sqrt(12_000_000 / (base.width * base.height)));
            const viewport = page.getViewport({ scale: 1.5 * factor });
            const { canvas, context } = createCanvas(Math.ceil(viewport.width), Math.ceil(viewport.height));
            await page.render({ canvasContext: context, viewport }).promise;
            const recognized = await worker.recognize(canvas);
            texts.push(recognized.data.text.trim());
            canvas.width = 0; canvas.height = 0;
            page.cleanup();
          }
          await pdf.destroy();
        } else {
          result.textContent = 'جارٍ التعرف على النص العربي في الصورة…';
          const recognized = await worker.recognize(file);
          texts.push(recognized.data.text.trim());
        }
      } finally {
        await worker.terminate();
        activeWorker = null;
      }
      const text = texts.map((part, index) => part ? `${isPdf ? `— الصفحة ${index + 1} —\n` : ''}${part}` : '').filter(Boolean).join('\n\n');
      clearResult();
      if (!text) { result.textContent = 'لم يُعثر على نص واضح. جرّب صورة أعلى دقة أو تحقق من أن النص ظاهر وغير مائل.'; result.classList.add('visible'); return; }
      const label = document.createElement('p');
      label.textContent = 'النص المستخرج — راجعه وصحح الأرقام والأسماء قبل استخدامه:';
      const area = document.createElement('textarea');
      area.value = text;
      area.rows = 12;
      area.setAttribute('aria-label', 'النص العربي المستخرج');
      const actions = document.createElement('div');
      actions.className = 'action-row';
      const copy = document.createElement('button');
      copy.type = 'button'; copy.className = 'button-quiet'; copy.textContent = 'نسخ النص';
      copy.addEventListener('click', async () => {
        try { await navigator.clipboard.writeText(area.value); copy.textContent = 'نُسخ النص'; }
        catch { area.focus(); area.select(); copy.textContent = 'حدّد النص وانسخه'; }
      });
      const download = addDownload(new Blob([text], { type: 'text/plain;charset=utf-8' }), `${basename(file.name)}-ocr.txt`, 'تنزيل النص TXT');
      actions.append(copy, download.querySelector('a'));
      result.append(label, area, actions);
      result.classList.add('visible');
    }

    async function runVideo(file) {
      acceptedFile(file, 'video', limits[slug].bytes);
      if (!window.AudioContext && !window.webkitAudioContext) throw new Error('المتصفح لا يدعم معالجة الصوت المحلية اللازمة لهذه الأداة. جرّب متصفحًا حديثًا.');
      const video = document.createElement('video');
      video.preload = 'metadata';
      video.playsInline = true;
      video.controls = false;
      video.style.position = 'absolute';
      video.style.width = '1px'; video.style.height = '1px'; video.style.opacity = '0';
      video.dataset.objectUrl = URL.createObjectURL(file);
      activeVideo = video;
      video.src = video.dataset.objectUrl;
      document.body.append(video);
      await new Promise((resolve, reject) => {
        video.onloadedmetadata = resolve;
        video.onerror = () => reject(new Error('تعذر على هذا المتصفح قراءة الفيديو. جرّب MP4 أو WebM مدعومًا في جهازك.'));
      });
      if (!videoDurationAllowed(video.duration)) throw new Error('مدة الفيديو يجب أن تكون أكثر من صفر ولا تتجاوز 10 دقائق.');
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      try { activeContext = new AudioContextClass({ sampleRate: 44100 }); }
      catch { activeContext = new AudioContextClass(); }
      if (activeContext.sampleRate !== 44100) throw new Error('تعذر ضبط معدل الصوت المحلي على 44.1 كيلوهرتز في هذا المتصفح.');
      await activeContext.resume();
      activeWorker = new Worker('/assets/js/tools/video-mp3-worker.js');
      const chunks = [];
      let failed = null;
      activeWorker.onmessage = event => {
        if (event.data?.type === 'data') chunks.push(new Uint8Array(event.data.buffer));
        if (event.data?.type === 'error') failed = new Error(event.data.message || 'تعذر ترميز الصوت.');
      };
      activeWorker.onerror = () => { failed = new Error('تعطل عامل ترميز MP3 المحلي. حدّث الصفحة وحاول مرة أخرى.'); };
      activeWorker.postMessage({ type: 'init', sampleRate: activeContext.sampleRate, channels: 2, bitrate: 128 });
      const source = activeContext.createMediaElementSource(video);
      const processor = activeContext.createScriptProcessor(4096, 2, 2);
      const silence = activeContext.createGain();
      silence.gain.value = 0;
      activeSource = source; activeProcessor = processor; activeGain = silence;
      let sampleCount = 0;
      let hasSignal = false;
      processor.onaudioprocess = event => {
        const input = event.inputBuffer;
        const left = new Float32Array(input.getChannelData(0));
        const right = input.numberOfChannels > 1 ? new Float32Array(input.getChannelData(1)) : new Float32Array(left);
        sampleCount += left.length;
        if (!hasSignal) hasSignal = left.some(sample => Math.abs(sample) > 0.00001) || right.some(sample => Math.abs(sample) > 0.00001);
        activeWorker?.postMessage({ type: 'chunk', left: left.buffer, right: right.buffer }, [left.buffer, right.buffer]);
        if (Math.floor(video.currentTime) % 3 === 0) result.textContent = `جارٍ استخراج الصوت محليًا… ${Math.min(100, Math.floor(video.currentTime / video.duration * 100))}%`;
      };
      source.connect(processor);
      processor.connect(silence);
      silence.connect(activeContext.destination);
      message('جارٍ تشغيل الملف في المتصفح واستخراج مساره الصوتي…');
      const ended = new Promise((resolve, reject) => {
        video.onended = () => resolve();
        video.onerror = () => reject(new Error('توقف تشغيل الفيديو قبل اكتمال استخراج الصوت.'));
      });
      await video.play();
      await ended;
      await new Promise(resolve => setTimeout(resolve, 250));
      if (failed) throw failed;
      if (sampleCount === 0 || !hasSignal) throw new Error('لم يستطع المتصفح قراءة صوت مسموع من الفيديو. تحقق من وجود مسار صوت ومن دعم صيغة الملف.');
      const finish = new Promise((resolve, reject) => {
        const previous = activeWorker.onmessage;
        activeWorker.onmessage = event => {
          previous?.(event);
          if (event.data?.type === 'done') resolve();
          if (event.data?.type === 'error') reject(new Error(event.data.message || 'تعذر إنهاء ملف MP3.'));
        };
        setTimeout(() => reject(new Error('انتهت مهلة ترميز MP3.')), 30_000);
      });
      activeWorker.postMessage({ type: 'finish' });
      await finish;
      if (chunks.length === 0) throw new Error('لم ينتج ترميز الصوت ملف MP3.');
      addDownloads([{ blob: new Blob(chunks, { type: 'audio/mpeg' }), name: `${basename(file.name)}.mp3` }], 'اكتمل استخراج MP3 محليًا. شغّل الملف الناتج للتأكد من الصوت.');
      cleanMedia();
    }
  }

  return { mount, algorithms: { basename, safeQuality, isType, validateFile, validatePageCount, videoDurationAllowed, groupPdfText, floatToPcm16, crc32, makeStoredZip, makeDocx, renderMarkup, limits } };
});
