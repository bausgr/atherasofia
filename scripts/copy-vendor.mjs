// Copies the browser files of Leaflet (public map) and Quill (news editor) into public/vendor, so they are
// served from this site (the Vercel CDN serves public/; it ignores express.static for node_modules).
import { cpSync, mkdirSync } from 'node:fs';

const files = [
  ['node_modules/leaflet/dist/leaflet.js', 'public/vendor/leaflet/leaflet.js'],
  ['node_modules/leaflet/dist/leaflet.css', 'public/vendor/leaflet/leaflet.css'],
  ['node_modules/leaflet/dist/images', 'public/vendor/leaflet/images'],
  ['node_modules/quill/dist/quill.js', 'public/vendor/quill/quill.js'],
  ['node_modules/quill/dist/quill.snow.css', 'public/vendor/quill/quill.snow.css'],
];
mkdirSync('public/vendor', { recursive: true });
for (const [from, to] of files) cpSync(from, to, { recursive: true });
console.log(`Copied ${files.length} vendor entries to public/vendor.`);
