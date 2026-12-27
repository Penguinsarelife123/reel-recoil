// Bundles the whole game into one HTML file: node build.mjs [entry] [outfile]
import { build } from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

const entry = process.argv[2] || 'src/main.js', out = process.argv[3] || 'dist/index.html';
const js = await build({ entryPoints: [entry], bundle: true, minify: true, format: 'iife', target: 'es2022', write: false, legalComments: 'none', logLevel: 'error' });
const css = await build({ entryPoints: ['src/style.css'], bundle: true, minify: true, write: false, loader: { '.woff2': 'dataurl', '.woff': 'empty' }, logLevel: 'error' });
const html = readFileSync('src/index.html', 'utf8').replace('/*CSS*/', () => css.outputFiles[0].text).replace('/*JS*/', () => js.outputFiles[0].text.replace(/<\/script/gi, '<\\/script'));
mkdirSync(dirname(out), { recursive: true }); writeFileSync(out, html); console.log(out, (html.length / 1024).toFixed(0) + ' KB');
