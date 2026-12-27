// Serves the demo page at http://localhost:4173.
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';

const port = Number(process.env.PORT ?? 4173);
createServer(async ({ url }, response) => {
  const script = /^\/(?:index|fit)\.js$/.test(url);
  response.setHeader('Content-Type', script ? 'text/javascript' : 'text/html');
  response.end(await readFile(new URL(`../docs${script ? url : '/index.html'}`, import.meta.url)));
}).listen(port, '127.0.0.1', () => console.log(`http://localhost:${port}`));
