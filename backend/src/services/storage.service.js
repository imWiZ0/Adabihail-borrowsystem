/**
 * Object storage (MinIO / S3-compatible) for book cover images.
 *
 * The bucket stays private: browsers never talk to MinIO and never see its
 * credentials. Images are uploaded through the API and streamed back by the
 * backend from /media/covers/:key.
 */
import { randomUUID } from 'node:crypto';
import { Client } from 'minio';
import { config } from '../config/index.js';
import { logger } from '../utils/logger.js';

const { storage } = config;

const client = new Client({
  endPoint: storage.endPoint,
  port: storage.port,
  useSSL: storage.useSSL,
  accessKey: storage.accessKey,
  secretKey: storage.secretKey,
  region: storage.region,
});

/** Image types accepted for covers, identified by their file signature. */
const IMAGE_SIGNATURES = [
  { mime: 'image/jpeg', ext: 'jpg', test: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  {
    mime: 'image/png',
    ext: 'png',
    test: (b) => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
  },
  {
    mime: 'image/webp',
    ext: 'webp',
    test: (b) => b.subarray(0, 4).toString('ascii') === 'RIFF' && b.subarray(8, 12).toString('ascii') === 'WEBP',
  },
];

export const ALLOWED_IMAGE_MIME_TYPES = IMAGE_SIGNATURES.map((signature) => signature.mime);

/** Detects the real image type from the file's magic bytes (never trusts the client). */
export function detectImageType(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) return null;
  return IMAGE_SIGNATURES.find((signature) => signature.test(buffer)) ?? null;
}

const COVER_KEY_PATTERN = /^covers\/[0-9a-f-]{36}\.(jpg|png|webp)$/;

export function isValidCoverKey(key) {
  return COVER_KEY_PATTERN.test(key);
}

/** Creates the covers bucket if it does not exist yet (idempotent). */
export async function ensureBucket() {
  const exists = await client.bucketExists(storage.bucket);
  if (!exists) {
    await client.makeBucket(storage.bucket, storage.region);
    logger.info('Created storage bucket', { bucket: storage.bucket });
  }
}

export async function checkStorage() {
  const exists = await client.bucketExists(storage.bucket);
  if (!exists) throw new Error('Storage bucket is missing');
}

/**
 * Stores a validated image and returns its generated object key.
 * File names are always server-generated UUIDs — the original name is ignored.
 */
export async function uploadCover(buffer, imageType) {
  const key = `covers/${randomUUID()}.${imageType.ext}`;
  await client.putObject(storage.bucket, key, buffer, buffer.length, {
    'Content-Type': imageType.mime,
    'Cache-Control': 'public, max-age=31536000, immutable',
  });
  return key;
}

export async function deleteCover(key) {
  if (!key) return;
  try {
    await client.removeObject(storage.bucket, key);
  } catch (error) {
    // A leftover object is harmless; never fail the user's request because of it.
    logger.warn('Failed to delete cover object', { key, error: error.message });
  }
}

/** Returns { stream, contentType, size, etag } or null when the object does not exist. */
export async function getCover(key) {
  try {
    const stat = await client.statObject(storage.bucket, key);
    const stream = await client.getObject(storage.bucket, key);
    return {
      stream,
      size: stat.size,
      etag: stat.etag,
      contentType: stat.metaData?.['content-type'] || 'application/octet-stream',
    };
  } catch (error) {
    if (error.code === 'NotFound' || error.code === 'NoSuchKey') return null;
    throw error;
  }
}
