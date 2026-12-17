// Makes the 3 sample files used in the video (a lesson PDF, an exam PDF, a photo of notes).
// Run: node docs/video-kit/make-samples.cjs   (then capture.mjs imports them)
const { createRequire } = require('node:module');
const { writeFileSync } = require('node:fs');
const { join } = require('node:path');
const PDFDocument = require(createRequire(join(process.cwd(), 'package.json')).resolve('pdfkit'));
const out = join(__dirname, 'assets');
function pdf(name, title, paragraphs) {
  return new Promise((resolve) => {
    const doc = new PDFDocument({ size: 'A4', margin: 56 });
    const chunks = [];
    doc.on('data', (c) => chunks.push(c));
    doc.on('end', () => { writeFileSync(join(out, name), Buffer.concat(chunks)); resolve(); });
    doc.font('Helvetica-Bold').fontSize(22).text(title);
    for (const p of paragraphs) doc.moveDown(0.9).font('Helvetica').fontSize(13).text(p, { lineGap: 3 });
    doc.end();
  });
}
(async () => {
  await pdf('lesson-volcanoes.pdf', 'Volcanoes', [
    "A volcano is an opening in the Earth's crust. Melted rock, called magma, rises from deep under the ground through this opening.",
    'When magma reaches the surface it is called lava. Lava can flow slowly like a thick river, or it can be thrown into the air during an eruption.',
    'Gas pressure builds up inside the magma chamber. When the pressure is too strong, the volcano erupts and releases ash, gas and lava.',
  ]);
  await pdf('exam-volcanoes.pdf', 'Exam: Volcanoes', [
    'Question 1. What is the difference between magma and lava?',
    'Question 2. Explain why gas pressure causes an eruption.',
    'Question 3. Name two things a volcano releases during an eruption.',
  ]);
})();
