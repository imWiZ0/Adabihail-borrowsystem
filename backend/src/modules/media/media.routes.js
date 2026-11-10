/**
 * Streams cover images from the private MinIO bucket. Keys are validated
 * against a strict pattern, so only generated cover objects can be read.
 */
import { Router } from 'express';
import { getCover, isValidCoverKey } from '../../services/storage.service.js';
import { HttpError } from '../../utils/http-error.js';

export const mediaRouter = Router();

mediaRouter.get('/covers/:file', async (req, res) => {
  const key = `covers/${req.params.file}`;
  if (!isValidCoverKey(key)) throw HttpError.notFound('الصورة غير موجودة');

  const etag = `"${req.params.file}"`;
  if (req.get('if-none-match') === etag) return res.status(304).end();

  const cover = await getCover(key);
  if (!cover) throw HttpError.notFound('الصورة غير موجودة');

  res.set({
    'Content-Type': cover.contentType,
    'Content-Length': String(cover.size),
    // Keys are unique per upload, so the content behind a URL never changes.
    'Cache-Control': 'public, max-age=31536000, immutable',
    ETag: etag,
    'Content-Disposition': 'inline',
  });
  cover.stream.on('error', () => res.destroy());
  cover.stream.pipe(res);
});
