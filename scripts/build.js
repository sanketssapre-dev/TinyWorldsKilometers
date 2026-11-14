const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const dist = path.join(root, 'dist');

fs.rmSync(dist, { recursive: true, force: true });
fs.mkdirSync(path.join(dist, 'src'), { recursive: true });
fs.mkdirSync(path.join(dist, 'vendor'), { recursive: true });

for (const name of fs.readdirSync(path.join(root, 'src'))) {
  if (!name.endsWith('.js')) continue;
  fs.copyFileSync(path.join(root, 'src', name), path.join(dist, 'src', name));
}

fs.copyFileSync(
  path.join(root, 'node_modules', 'three', 'build', 'three.module.js'),
  path.join(dist, 'vendor', 'three.module.js'),
);

const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8').replace(
  '"./node_modules/three/build/three.module.js"',
  '"./vendor/three.module.js"',
);
fs.writeFileSync(path.join(dist, 'index.html'), html);
console.log('Built dist/ for GitHub Pages');
