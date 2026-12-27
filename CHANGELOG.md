# Changelog

## 1.0.0 (2026-12-27)

First release.

- `resizePhoto(file)` makes a photo smaller in the browser and returns a `File`.
- Limits for the width, the height and the file size.
- Writes JPEG, WebP and PNG, keeps phone photos the right way up and removes metadata from resized photos.
- `keepOriginal: false` removes metadata from photos that are small already.
- Runs in pages and in web workers, and can be stopped with an `AbortSignal`.
