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

const buildId = Date.now().toString(36);
const srcDir = path.join(dist, 'src');
for (const name of fs.readdirSync(srcDir)) {
  const file = path.join(srcDir, name);
  const code = fs.readFileSync(file, 'utf8').replace(
    /(from\s+['"])(\.\.?\/[^'"]+\.js)(['"])/g,
    `$1$2?v=${buildId}$3`,
  );
  fs.writeFileSync(file, code);
}

const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8')
  .replace(
    '"./node_modules/three/build/three.module.js"',
    `"./vendor/three.module.js?v=${buildId}"`,
  )
  .replace('src="./src/main.js"', `src="./src/main.js?v=${buildId}"`);
fs.writeFileSync(path.join(dist, 'index.html'), html);
console.log('Built dist/ for GitHub Pages');
