// Materialise the GitHub Pages Chemistry template for the separate static preview.
const fs = require('node:fs');
const path = require('node:path');

const argument = process.argv[2];
if (!argument || process.argv.length !== 3) {
  console.error('Usage: node tools/export-chemistry-preview.cjs <separate-site>/dist/index.html');
  process.exit(1);
}

const root = path.resolve(__dirname, '..');
const destination = path.resolve(argument);
if (!destination.endsWith(path.sep + 'dist' + path.sep + 'index.html')) {
  throw new Error('The export destination must be a separate static checkout’s dist/index.html.');
}

const read = name => fs.readFileSync(path.join(root, name), 'utf8');
const template = read('chemistry-key-points-batches-1-3.html');
const doctype = template.indexOf('<!doctype html>');
const styles = read('key-points-review-v2.html').match(/<style>([\s\S]*?)<\/style>/)?.[1];
if (doctype < 0 || !styles) throw new Error('The Chemistry template or shared preview styles changed.');

const origin = 'https://editoby1-bit.github.io/MY-JAMB-APP/';
const html = template.slice(doctype)
  .replace('{{ shared_styles }}', () => styles)
  .replace(/{% include_relative (key-points-review-chemistry\.js|key-points-preview-shared\.js|key-points-lesson-renderer\.js) %}/g,
    (_, name) => read(name))
  .replace(/href="\.\/(index\.html|key-points-review-v2\.html)"/g, (_, name) => `href="${origin}${name}"`);
if (/{[%{]/.test(html) || !html.includes('window.CHEMISTRY_REVIEW_LESSONS')) {
  throw new Error('The standalone preview still has unexpanded template content.');
}
fs.mkdirSync(path.dirname(destination), { recursive: true });
fs.writeFileSync(destination, html);
console.log(`Exported the standalone Chemistry preview to ${destination}`);
