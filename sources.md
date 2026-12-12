

## الدفعة الرابعة — التحويلات والحاسبات والنصوص والتواريخ

- عوامل تحويل الأطوال والمساحات والكتل والحجوم والسرعة والضغط والطاقة والزمن راجعها التنفيذ إلى جداول NIST SP 811 Appendix B: https://www.nist.gov/pml/special-publication-811/nist-guide-si-appendix-b-conversion-factors (تم التحقق 2026-11-14). الوحدات الأساسية وتعريفات SI مرجعها BIPM: https://www.bipm.org/en/measurement-units (تم التحقق 2026-11-14). النتيجة تعرض حتى 8 منازل عشرية؛ بعض الوحدات غير الدولية عواملها التقريبية موضحة في الصفحة.
- تقويم أم القرى لمقارنة التواريخ الهجرية يستخدم الجدول المحلي الموثق في القسم السابق، بنطاق 1356-01-01 إلى 1500-12-30 هـ، ومصدر التقويم الرسمي: https://www.ummulqura.org.sa/ar/calendar (تم التحقق 2026-11-14). لا تستخدم الأداة استقراءً خارج الجدول.
- عدّ الحروف المرئية يستخدم Intl.Segmenter عند دعمه؛ يعرّف MDN هذه الواجهة كتجزئة محلية للنص إلى مقاطع منها العناقيد الرسومية: https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Intl/Segmenter (تم التحقق 2026-11-14). وتعرض أدوات النص أيضًا نقاط Unicode وبايتات UTF-8 كي لا تخلط بين المقاييس.
- المتوسط والفائدة البسيطة والمركبة والنسب أدوات حسابية توضيحية؛ لا تمثل توصية مالية أو عرضًا. الفائدة البسيطة تعتمد سنة اصطلاحية 365 يومًا، والفائدة المركبة تستخدم عدد مرات الرسملة الذي يحدده المستخدم.
- الاختبارات المحلية للدفعة الرابعة تغطي الأدوات الثلاثين، ومرور مدقق الصفحات والتحقق من 55 سجلًا وملفات OG ومسارات sitemap، مع عدم تغيير سجلات الأدوات الـ25 الموجودة في main.

## أدوات المستندات والوسائط — 2026-12-12

- PDF.js 3.11.174: مصدر مكتبة العرض وترخيص Apache-2.0: https://github.com/mozilla/pdf.js وhttps://registry.npmjs.org/pdfjs-dist/-/pdfjs-dist-3.11.174.tgz. الملفات الموزعة محليًا: `assets/vendor/pdfjs/`.
- heic2any 0.0.4: مصدر المكتبة وترخيص MIT: https://github.com/alexcorvi/heic2any وhttps://registry.npmjs.org/heic2any/-/heic2any-0.0.4.tgz. الملف الموزع محليًا: `assets/vendor/heic2any.min.js`.
- Tesseract.js 6.0.1 ومحرك Tesseract.js Core 6.0.0: https://github.com/naptha/tesseract.js وhttps://registry.npmjs.org/tesseract.js/-/tesseract.js-6.0.1.tgz وhttps://registry.npmjs.org/tesseract.js-core/-/tesseract.js-core-6.0.0.tgz. كلاهما Apache-2.0؛ عُبّئت الملفات محليًا تحت `assets/vendor/tesseract/`.
- بيانات OCR العربية في حزمة `@tesseract.js-data/ara` إصدار 1.0.0، ترخيص MIT: https://github.com/naptha/tessdata وhttps://registry.npmjs.org/@tesseract.js-data/ara/-/ara-1.0.0.tgz. النسخة المستخدمة هي `4.0.0/ara.traineddata.gz`.
- lamejs 1.2.1 لترميز MP3، ترخيص LGPL-3.0: https://github.com/zhuker/lamejs وhttps://registry.npmjs.org/lamejs/-/lamejs-1.2.1.tgz. يُحمّل كملف منفصل داخل Web Worker محلي، مع تضمين نص الترخيص وإشعار المشروع.
- مراجع واجهات المتصفح المستخدمة: PDF.js https://mozilla.github.io/pdf.js/ وWeb Audio API https://developer.mozilla.org/en-US/docs/Web/API/Web_Audio_API. كل الملفات التنفيذية وبيانات OCR اللازمة تُقدّم من نطاق الموقع؛ الأدوات لا تستدعي CDN خارجيًا لمعالجة الملفات.
