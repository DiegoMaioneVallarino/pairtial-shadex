import { readFileSync, writeFileSync } from 'fs';
const rt = readFileSync('dist/shadex-page.js', 'utf8').replace(/<\/script/gi, '<\\/script');
const posters = readFileSync('out/posters.json', 'utf8');
const html = readFileSync('test/demo.template.html', 'utf8').replace('__RUNTIME__', () => rt).replace('__POSTERS__', () => posters);
writeFileSync('dist/pairtial-shadex-demo.html', html);
console.log('demo', (html.length / 1024).toFixed(1), 'KB');
