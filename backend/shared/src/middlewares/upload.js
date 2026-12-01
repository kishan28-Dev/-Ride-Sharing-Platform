/**
 * File upload with Multer (kept in memory, then saved via storage.js).
 *
 * Two checks:
 *  1. size limit + the browser-reported MIME type (fast, done by Multer)
 *  2. the real file type from the first bytes ("magic numbers"), because
 *     the MIME type and file name can be faked by the client.
 *
 *   router.post('/me/id-document', uploadSingle('file', { types: ['jpg','png'] }), controller.upload)
 *   -> req.file.buffer, req.file.detectedType ('jpg' | 'png' | 'webp' | 'pdf')
 */
const multer = require('multer');
const ApiError = require('../utils/ApiError');

const MIME_BY_TYPE = {
  jpg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  pdf: 'application/pdf',
};

/** Look at the first bytes of the file to find its real type. */
function detectFileType(buffer) {
  if (!buffer || buffer.length < 12) return null;
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return 'jpg';
  if (buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png';
  if (buffer.subarray(0, 4).toString() === 'RIFF' && buffer.subarray(8, 12).toString() === 'WEBP') return 'webp';
  if (buffer.subarray(0, 5).toString() === '%PDF-') return 'pdf';
  return null;
}

function uploadSingle(fieldName, { types, maxSizeMb = 5 }) {
  const allowedMimes = types.map((t) => MIME_BY_TYPE[t]);

  const multerMiddleware = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: maxSizeMb * 1024 * 1024, files: 1 },
    fileFilter: (req, file, cb) => {
      if (allowedMimes.includes(file.mimetype)) return cb(null, true);
      return cb(ApiError.badRequest(`Only ${types.join(', ').toUpperCase()} files are allowed`));
    },
  }).single(fieldName);

  return function handleUpload(req, res, next) {
    multerMiddleware(req, res, (err) => {
      if (err) {
        if (err.code === 'LIMIT_FILE_SIZE') return next(ApiError.badRequest(`File is too large (max ${maxSizeMb} MB)`));
        return next(err);
      }
      if (!req.file) return next(ApiError.badRequest(`File is required (form field "${fieldName}")`));

      const detected = detectFileType(req.file.buffer);
      if (!detected || !types.includes(detected)) {
        return next(ApiError.badRequest('File content does not match an allowed file type'));
      }
      req.file.detectedType = detected;
      return next();
    });
  };
}

/**
 * Several files in one field (e.g. up to 3 incident photos). Files are optional.
 *   -> req.files = [{ buffer, detectedType, ... }]
 */
function uploadMany(fieldName, { types, maxSizeMb = 5, maxCount = 3 }) {
  const allowedMimes = types.map((t) => MIME_BY_TYPE[t]);

  const multerMiddleware = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: maxSizeMb * 1024 * 1024, files: maxCount },
    fileFilter: (req, file, cb) => {
      if (allowedMimes.includes(file.mimetype)) return cb(null, true);
      return cb(ApiError.badRequest(`Only ${types.join(', ').toUpperCase()} files are allowed`));
    },
  }).array(fieldName, maxCount);

  return function handleUploads(req, res, next) {
    multerMiddleware(req, res, (err) => {
      if (err) {
        if (err.code === 'LIMIT_FILE_SIZE') return next(ApiError.badRequest(`Each file must be at most ${maxSizeMb} MB`));
        if (err.code === 'LIMIT_FILE_COUNT' || err.code === 'LIMIT_UNEXPECTED_FILE') {
          return next(ApiError.badRequest(`At most ${maxCount} files are allowed in "${fieldName}"`));
        }
        return next(err);
      }
      req.files = req.files || [];
      for (const file of req.files) {
        const detected = detectFileType(file.buffer);
        if (!detected || !types.includes(detected)) {
          return next(ApiError.badRequest(`"${file.originalname}" does not match an allowed file type`));
        }
        file.detectedType = detected;
      }
      return next();
    });
  };
}

module.exports = { uploadSingle, uploadMany, detectFileType, MIME_BY_TYPE };
