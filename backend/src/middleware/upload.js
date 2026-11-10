/**
 * Multipart upload handling for cover images. Files are kept in memory (they
 * are small and size-limited) and streamed straight to MinIO — nothing is ever
 * written to the application's file system.
 */
import multer from 'multer';
import { config } from '../config/index.js';
import { HttpError } from '../utils/http-error.js';
import { ALLOWED_IMAGE_MIME_TYPES } from '../services/storage.service.js';

export const coverUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: config.storage.maxUploadBytes, files: 1, fields: 5 },
  fileFilter(_req, file, callback) {
    // First, cheap filter on the declared type; the real type is verified
    // later from the file's magic bytes.
    if (!ALLOWED_IMAGE_MIME_TYPES.includes(file.mimetype)) {
      return callback(HttpError.badRequest('صيغة الصورة غير مدعومة، المسموح: JPG أو PNG أو WebP'));
    }
    callback(null, true);
  },
}).single('cover');
