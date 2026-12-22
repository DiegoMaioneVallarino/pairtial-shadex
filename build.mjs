import { readFileSync, writeFileSync } from 'fs';
const js = readFileSync('dist/tmp/standalone.js', 'utf8').replace(/<\/script/gi, '<\\/script');
const css = readFileSync('dist/tmp/standalone.css', 'utf8');
const html = `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Shadex — editor de formas</title>
<meta name="description" content="Crea fondos y heros animados con calidad de render, sin escribir matemáticas. Exporta a HTML, Shadertoy o JSON.">
<style>html,body{margin:0;height:100%;background:#07080d}#shadex{height:100%}${css}</style>
</head>
<body>
<div id="shadex"></div>
<script>${js}</script>
</body>
</html>`;
writeFileSync('dist/shadex-editor.html', html);
console.log('ok', (html.length / 1024).toFixed(1), 'KB');
