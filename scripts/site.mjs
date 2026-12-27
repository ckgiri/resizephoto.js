// Copies the built library into docs, which GitHub Pages serves as the demo page.
import { copyFile } from 'node:fs/promises';

for (const file of ['index.js', 'fit.js']) {
  await copyFile(new URL(`../dist/${file}`, import.meta.url), new URL(`../docs/${file}`, import.meta.url));
}
