// Tests real photos in Chromium, Firefox and WebKit, on a page with a strict Content Security Policy.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { chromium, firefox, webkit } from 'playwright-core';

const SCRIPTS = {
  '/test.js': `import { resizePhoto } from './index.js'; window.resizePhoto = resizePhoto;`,
  '/worker.js': `import { resizePhoto } from './index.js';
    onmessage = async ({ data }) => postMessage(await resizePhoto(data, { maxWidth: 300 }).catch(String));`,
};
const server = createServer(async ({ url }, response) => {
  response.setHeader('Content-Security-Policy', "default-src 'self'; img-src 'self' blob:");
  const send = (type, body) => response.setHeader('Content-Type', type).end(body);
  if (url === '/')
    send('text/html', '<!doctype html><title>Test</title><script type="module" src="/test.js"></script>');
  else if (SCRIPTS[url]) send('text/javascript', SCRIPTS[url]);
  else if (/^\/(index|fit)\.js$/.test(url))
    send('text/javascript', await readFile(new URL(`../dist${url}`, import.meta.url)));
  else response.writeHead(404).end();
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const address = `http://127.0.0.1:${server.address().port}/`;

/** Runs in the page. */
async function run() {
  const results = {};
  const { resizePhoto } = window;
  /** Paints a picture and returns it as a file. */
  const make = async (width, height, paint, type = 'image/jpeg', name = 'a.jpg', quality = 0.95) => {
    const canvas = Object.assign(document.createElement('canvas'), { width, height });
    paint(canvas.getContext('2d'), width, height);
    return new File([await new Promise((resolve) => canvas.toBlob(resolve, type, quality))], name, {
      type,
      lastModified: 5,
    });
  };
  const look = async (file, ...points) => {
    const bitmap = await createImageBitmap(file);
    const canvas = Object.assign(document.createElement('canvas'), { width: bitmap.width, height: bitmap.height });
    const context = canvas.getContext('2d');
    context.drawImage(bitmap, 0, 0);
    const colors = points.map(([x, y]) => [
      ...context.getImageData(Math.floor(x * bitmap.width), Math.floor(y * bitmap.height), 1, 1).data,
    ]);
    return { size: [bitmap.width, bitmap.height], colors, type: file.type, name: file.name, bytes: file.size };
  };
  const failure = (promise) =>
    promise.then(
      () => 'no error',
      (error) => `${error.name}: ${error.message}`,
    );
  const photo = (context, width, height) => {
    for (let i = 0; i < 4000; i++) {
      context.fillStyle = `hsl(${(i * 47) % 360} 70% ${30 + (i % 40)}%)`;
      context.fillRect((i * 7919) % width, (i * 104729) % height, 90, 60);
    }
  };

  const large = await make(4000, 3000, photo);
  const start = performance.now();
  const small = await resizePhoto(large);
  results.time = Math.round(performance.now() - start);
  results.small = { ...(await look(small)), before: large.size, lastModified: small.lastModified };
  results.width = (await look(await resizePhoto(large, { maxWidth: 500 }))).size;

  const limited = await resizePhoto(large, { maxBytes: 100_000 });
  results.limited = await look(limited);
  results.tiny = await look(await resizePhoto(large, { maxBytes: 5_000 }));

  // A phone photo: red on the left of the stored picture, which has to be turned by 90 degrees.
  const flat = await make(
    400,
    200,
    (context) => {
      context.fillStyle = '#f00';
      context.fillRect(0, 0, 200, 200);
      context.fillStyle = '#00f';
      context.fillRect(200, 0, 200, 200);
    },
    'image/jpeg',
    'a.jpg',
    0.3,
  );
  const tag = [
    0xff, 0xe1, 0, 34, 69, 120, 105, 102, 0, 0, 77, 77, 0, 42, 0, 0, 0, 8, 0, 1, 1, 18, 0, 3, 0, 0, 0, 1, 0, 6, 0, 0, 0,
    0, 0, 0,
  ];
  const turned = new File([flat.slice(0, 2), new Uint8Array(tag), flat.slice(2)], 'phone.jpg', { type: 'image/jpeg' });
  const upright = await resizePhoto(turned, { maxHeight: 200 });
  results.upright = await look(upright, [0.5, 0.2], [0.5, 0.8]);
  const text = async (file) => new TextDecoder('latin1').decode(await file.arrayBuffer());
  results.exif = [(await text(turned)).includes('Exif'), (await text(upright)).includes('Exif')];
  results.kept = (await resizePhoto(turned, { quality: 1 })) === turned;
  const cleaned = await resizePhoto(turned, { keepOriginal: false });
  results.cleaned = [(await text(cleaned)).includes('Exif'), (await look(cleaned)).size];

  // Fine lines must become gray, and not black or white.
  const lines = await make(
    4096,
    512,
    (context, width) => {
      context.fillStyle = '#fff';
      context.fillRect(0, 0, width, 512);
      context.fillStyle = '#000';
      for (let x = 0; x < width; x += 2) context.fillRect(x, 0, 1, 512);
    },
    'image/png',
    'lines.png',
  );
  results.lines = await look(await resizePhoto(lines, { maxWidth: 256 }), [0.3, 0.5], [0.61, 0.5]);

  // Transparent parts.
  const clear = await make(
    600,
    600,
    (context) => {
      context.fillStyle = '#0a0';
      context.fillRect(0, 0, 300, 600);
    },
    'image/png',
    'logo.png',
  );
  results.png = await look(await resizePhoto(clear, { maxWidth: 100 }), [0.2, 0.5], [0.8, 0.5]);
  results.jpeg = await look(await resizePhoto(clear, { maxWidth: 100, type: 'image/jpeg' }), [0.8, 0.5]);
  results.webp = await look(await resizePhoto(clear, { maxWidth: 100, type: 'image/webp' }), [0.2, 0.5], [0.8, 0.5]);

  const gif = new File([Uint8Array.from(atob('R0lGODlhAQABAAAAACw='), (c) => c.charCodeAt(0))], 'a.gif', {
    type: 'image/gif',
  });
  results.gif = (await resizePhoto(gif)) === gif;
  results.blob = (await resizePhoto(new Blob([large]))).name;
  results.broken = await failure(resizePhoto(new File(['nothing'], 'x.heic', { type: 'image/heic' })));
  const controller = new AbortController();
  const stopped = failure(resizePhoto(large, { signal: controller.signal }));
  controller.abort();
  results.stopped = await stopped;

  const worker = new Worker('/worker.js', { type: 'module' });
  results.worker = await new Promise((resolve, reject) => {
    worker.onmessage = async ({ data }) => resolve(typeof data === 'string' ? data : (await look(data)).size);
    worker.onerror = (event) => reject(new Error(`worker: ${event.message}`));
    worker.postMessage(large);
  });
  worker.terminate();
  return results;
}

const near = (color, wanted, name) =>
  assert.ok(
    wanted.every((value, i) => Math.abs(color[i] - value) < 40),
    `${name}: ${color}`,
  );

async function check(type) {
  const browser = await type.launch();
  try {
    const page = await browser.newPage();
    // A test that waits forever ends here.
    const limit = setTimeout(() => void browser.close(), 50_000);
    const problems = [];
    page.on('pageerror', (error) => problems.push(String(error)));
    await page.goto(address);
    await page.waitForFunction(() => window.resizePhoto);
    const r = await page.evaluate(run).finally(() => clearTimeout(limit));

    assert.deepEqual(
      [r.small.size, r.small.type, r.small.name, r.small.lastModified],
      [[1920, 1440], 'image/jpeg', 'a.jpg', 5],
    );
    assert.ok(r.small.bytes < r.small.before / 2);
    assert.deepEqual(r.width, [500, 375]);
    assert.ok(r.limited.bytes <= 100_000 && r.limited.bytes > 40_000, `limited: ${r.limited.bytes}`);
    assert.ok(r.tiny.bytes <= 5_000, `tiny: ${r.tiny.bytes}`);

    assert.deepEqual(r.upright.size, [100, 200]);
    near(r.upright.colors[0], [255, 0, 0], 'top');
    near(r.upright.colors[1], [0, 0, 255], 'bottom');
    assert.deepEqual(r.exif, [true, false]);
    assert.equal(r.kept, true);
    assert.deepEqual(r.cleaned, [false, [200, 400]]);
    for (const color of r.lines.colors) near(color, [128, 128, 128], 'lines');

    assert.equal(r.png.type, 'image/png');
    assert.equal(r.png.colors[1][3], 0);
    near(r.jpeg.colors[0], [255, 255, 255], 'white');
    assert.equal(r.jpeg.name, 'logo.jpg');
    assert.ok(['image/webp', 'image/png'].includes(r.webp.type));
    near(r.webp.colors[0], [0, 170, 0], 'green');
    assert.equal(r.webp.colors[1][3], 0);

    assert.equal(r.gif, true);
    assert.equal(r.blob, 'photo.jpg');
    assert.match(r.broken, /TypeError: resizephoto\.js: this browser cannot read the file \(image\/heic\)/);
    assert.match(r.stopped, /^AbortError/);
    // The WebKit build for Windows has no OffscreenCanvas. Safari has it since version 16.4.
    if (typeof r.worker === 'string') assert.match(r.worker, /only with OffscreenCanvas/);
    else assert.deepEqual(r.worker, [300, 225]);
    assert.deepEqual(problems, []);
    const kb = (bytes) => `${Math.round(bytes / 1000)} kB`;
    console.log(
      `${type.name()} ${browser.version()}: ok, 12 megapixels in ${r.time} ms, ${kb(r.small.before)} to ${kb(r.small.bytes)}, writes ${r.webp.type}, worker: ${typeof r.worker === 'string' ? 'no' : 'yes'}`,
    );
  } finally {
    await browser.close();
  }
}

const results = await Promise.allSettled([chromium, firefox, webkit].map(check));
server.close();
for (const { reason } of results) if (reason) console.error(String(reason.stack ?? reason).slice(0, 1500));
process.exitCode = results.some(({ status }) => status === 'rejected') ? 1 : 0;
