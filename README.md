<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/ckgiri/resizephoto.js/main/assets/logo-dark.svg">
  <img src="https://raw.githubusercontent.com/ckgiri/resizephoto.js/main/assets/logo.svg" alt="resizephoto.js logo" width="96" height="96">
</picture>

# resizephoto.js

### Smaller photos before the upload

Resizes and compresses photos in the browser, by width, height and file size.<br>
Any framework, zero dependencies, 2.9 kB.

[![npm version](https://img.shields.io/npm/v/resizephoto.js?color=cb3837&logo=npm)](https://www.npmjs.com/package/resizephoto.js)
[![CI](https://github.com/ckgiri/resizephoto.js/actions/workflows/ci.yml/badge.svg)](https://github.com/ckgiri/resizephoto.js/actions/workflows/ci.yml)
![Zero dependencies](https://img.shields.io/badge/dependencies-0-brightgreen)
[![License: MIT](https://img.shields.io/badge/license-MIT-green.svg)](LICENSE)

**[Try the demo](https://ckgiri.github.io/resizephoto.js/)** · [Quick start](#-quick-start) · [Recipes](#-recipes) · [Options](#-options) · [Privacy](#-privacy) · [FAQ](#-faq)

</div>

---

## 🚀 Quick start

```sh
npm install resizephoto.js
```

```js
import { resizePhoto } from 'resizephoto.js';

input.onchange = async () => {
  const photo = await resizePhoto(input.files[0]);

  const form = new FormData();
  form.append('photo', photo);
  await fetch('/upload', { method: 'POST', body: form });
};
```

The result is a normal `File`, at most 1920 pixels wide and high.

Without a bundler:

```html
<script type="module">
  import { resizePhoto } from 'https://cdn.jsdelivr.net/npm/resizephoto.js@1/dist/index.js';
</script>
```

## 🍳 Recipes

**A limit for the file size**, for example because your server accepts only 500 kB:

```js
await resizePhoto(file, { maxBytes: 500_000 });
```

It lowers the quality first, down to 0.5. If that is not enough, it lowers the number of pixels.

**A small preview:**

```js
image.src = URL.createObjectURL(await resizePhoto(file, { maxWidth: 200, maxHeight: 200 }));
```

**Several photos**, one after another, because phones have little memory:

```js
for (const file of input.files) await upload(await resizePhoto(file));
```

**WebP**, which is usually smaller than JPEG:

```js
await resizePhoto(file, { type: 'image/webp' });
```

## 🔎 Details it takes care of

- **Phone photos:** they stay the right way up.
- **Proportions:** they never change, and small photos are never enlarged.
- **Sharp results:** large photos are made smaller in steps, so fine lines do not flicker.
- **File names:** `photo.png` becomes `photo.jpg` when the type changes.
- **Wrong file types:** the type comes from the content of the file, not from its name.
- **Transparent parts:** they stay in PNG and WebP, and become white in JPEG.
- **iPhone limits:** the result never has more than 16.7 million pixels, because larger pictures come out empty there.
- **GIF and SVG:** they are returned unchanged, unless you set a `type`.

## ⚙️ Options

`resizePhoto(file, options)`, with a `File` or a `Blob`

| Option         | Default               | Meaning                                                                                              |
| -------------- | --------------------- | ---------------------------------------------------------------------------------------------------- |
| `maxWidth`     | `1920`                | In pixels                                                                                            |
| `maxHeight`    | `1920`                | In pixels                                                                                            |
| `maxBytes`     |                       | The largest file size                                                                                |
| `quality`      | `0.8`                 | From 0 to 1, for JPEG and WebP                                                                       |
| `type`         | the type of the photo | `'image/jpeg'`, `'image/webp'` or `'image/png'`. Other types become JPEG                             |
| `background`   | `'#fff'`              | Color for transparent parts in a JPEG                                                                |
| `keepOriginal` | `true`                | Return the same file if it fits already and would not get smaller. See [Privacy](#-privacy)          |
| `signal`       |                       | An [`AbortSignal`](https://developer.mozilla.org/en-US/docs/Web/API/AbortSignal) that stops the work |

The promise is rejected with a `TypeError` when the browser cannot read the file.

## 🔒 Privacy

Phone photos often contain the place where they were taken. A resized photo has no metadata, so this is gone.

A photo that is already small enough is returned as it is, **with its metadata**. To remove it in every case:

```js
await resizePhoto(file, { keepOriginal: false });
```

GIF and SVG files are not changed by this. Nothing is sent anywhere: all the work happens in the browser of the user.

## ❓ FAQ

<details>
<summary><b>Can it read HEIC photos from iPhones?</b></summary>

Only in Safari. Other browsers cannot read HEIC and reject the promise. iPhones usually convert photos to JPEG by themselves when a website asks for `accept="image/jpeg"`. For the rest, convert the file first with a HEIC library.

</details>

<details>
<summary><b>Does the page freeze while it works?</b></summary>

For a moment, with large photos. In our tests, a photo with 12 megapixels took 0.4 to 1.4 seconds in Chromium and Firefox, and up to 5 seconds in WebKit on a busy PC. You can call `resizePhoto` in a web worker to keep the page free.

</details>

<details>
<summary><b>Do I still have to check uploads on the server?</b></summary>

Yes. Anyone can send files to your server without your page.

</details>

<details>
<summary><b>Why is the result a PNG, although I asked for WebP?</b></summary>

Some versions of Safari cannot write WebP. The result is then a PNG if the picture has transparent parts, and a JPEG if not. Check `photo.type` if it matters.

</details>

<details>
<summary><b>Why do the colors look like noise?</b></summary>

Some privacy settings, for example in Tor Browser, change pictures that a page reads from a canvas. A page cannot turn that off. Offer to upload the original file.

</details>

<details>
<summary><b>Does it work with a strict Content Security Policy?</b></summary>

Yes. Only SVG files and a few old browsers need `img-src blob:`.

</details>

<details>
<summary><b>Which browsers does it support?</b></summary>

Chrome and Edge 100, Firefox 97, Safari 15.4 and newer. Web workers need Safari 16.4 and Firefox 105.

</details>

## 🤝 Contributing

A photo that comes out wrong is the most useful report. See [CONTRIBUTING.md](CONTRIBUTING.md).

## 💖 Sponsors

resizephoto.js is free and MIT-licensed. If it helps you, please consider [sponsoring](https://github.com/sponsors/ckgiri).

## 📄 License

[MIT](LICENSE)
