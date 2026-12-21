// Genera precache-manifest.json en la salida del build: la lista de archivos
// de la app con un hash de su contenido. El service worker (src/sw.js) la usa
// para guardar la app entera y que abra sin internet, y para bajar solo lo que
// cambió en cada deploy.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const dist = path.resolve(__dirname, '..', 'dist', 'angular-restaurant-app');
const SKIP = new Set(['precache-manifest.json', 'sw.js', '404.html', '.nojekyll', 'CNAME', '3rdpartylicenses.txt']);

function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => {
    const full = path.join(dir, e.name);
    return e.isDirectory() ? walk(full) : [full];
  });
}

const files = walk(dist)
  .map(full => path.relative(dist, full).split(path.sep).join('/'))
  .filter(rel => !SKIP.has(rel) && !rel.endsWith('.map'))
  .sort()
  .map(url => {
    const bytes = fs.readFileSync(path.join(dist, url));
    return { url, size: bytes.length, rev: crypto.createHash('sha1').update(bytes).digest('hex').slice(0, 12) };
  });

fs.writeFileSync(path.join(dist, 'precache-manifest.json'), JSON.stringify({ files: files.map(({ url, rev }) => ({ url, rev })) }));
const kb = files.reduce((n, f) => n + f.size, 0) / 1024;
console.log(`precache-manifest.json: ${files.length} archivos, ${Math.round(kb)} KB`);
