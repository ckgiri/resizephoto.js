import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fit, rename, typeOf } from '../dist/fit.js';
import { resizePhoto } from '../dist/index.js';

test('keeps the proportions and never enlarges', () => {
  assert.deepEqual(fit(4000, 3000, 1920, 1920), [1920, 1440]);
  assert.deepEqual(fit(3000, 4000, 1920, 1920), [1440, 1920]);
  assert.deepEqual(fit(4000, 3000, Infinity, 600), [800, 600]);
  assert.deepEqual(fit(800, 600, 1920, 1920), [800, 600]);
  assert.deepEqual(fit(10000, 2, 100, 100), [100, 1]);
  assert.deepEqual(fit(8000, 6000, Infinity, Infinity, 12_000_000), [4000, 3000]);
});

test('knows the type from the content', () => {
  const type = (text) => typeOf(Uint8Array.from(text, (letter) => letter.charCodeAt(0)));
  assert.equal(type('\xff\xd8\xff\xe0abcdefgh'), 'image/jpeg');
  assert.equal(type('\x89PNG\r\n\x1a\n'), 'image/png');
  assert.equal(type('GIF89a'), 'image/gif');
  assert.equal(type('RIFF\n\0\0\0WEBPVP8 '), 'image/webp');
  assert.equal(type('RIFF\0\0\0\0WAVE'), undefined);
  assert.equal(type(''), undefined);
});

test('gives files the right ending', () => {
  assert.equal(rename('a.b.png', 'image/jpeg'), 'a.b.jpg');
  assert.equal(rename('IMG_1.JPEG', 'image/jpeg'), 'IMG_1.JPEG');
  assert.equal(rename('x.HEIC', 'image/webp'), 'x.webp');
  assert.equal(rename('x.PNG', 'image/png'), 'x.PNG');
  assert.equal(rename('photo', 'image/jpeg'), 'photo.jpg');
  assert.equal(rename('.png', 'image/jpeg'), 'photo.jpg');
});

test('checks the options before anything else', async () => {
  const photo = new Blob(['x']);
  await assert.rejects(resizePhoto(photo, { maxWidth: 0 }), /maxWidth must be larger than 0/);
  await assert.rejects(resizePhoto(photo, { maxBytes: NaN }), /maxBytes must be larger than 0/);
  await assert.rejects(resizePhoto(photo, { quality: 80 }), /from 0 to 1/);
  await assert.rejects(resizePhoto(photo, { signal: AbortSignal.abort() }), { name: 'AbortError' });
  await assert.rejects(resizePhoto(photo), /only works in a browser/);
});
