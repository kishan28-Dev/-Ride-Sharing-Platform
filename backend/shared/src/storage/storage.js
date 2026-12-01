/**
 * File storage - the ONLY place that knows WHERE files are kept.
 *
 * Today: local disk under UPLOAD_DIR (default <repo>/uploads).
 * To move to Cloudinary/S3 later, only this file changes; the rest of the
 * code stores and uses the "key" (e.g. "id-documents/abc123.jpg").
 *
 * Files are NOT served as public static files. A service streams them only
 * to users who are allowed to see them (e.g. admins reviewing an ID).
 */
const fs = require('fs');
const fsp = require('fs/promises');
const path = require('path');
const crypto = require('crypto');
const { getEnv } = require('../config/env');

function uploadRoot() {
  return path.resolve(getEnv('UPLOAD_DIR', path.resolve(__dirname, '../../../uploads')));
}

/** Turn a key into an absolute path, and refuse keys that try to escape the folder ("../"). */
function resolveKey(key) {
  const root = uploadRoot();
  const fullPath = path.resolve(root, key);
  if (!fullPath.startsWith(root + path.sep)) throw new Error('Invalid file key');
  return fullPath;
}

/**
 * Save a buffer. The file name is random, so users can never guess or
 * overwrite someone else's file.
 * @returns {Promise<string>} the storage key
 */
async function saveFile(buffer, { folder, extension }) {
  const key = `${folder}/${crypto.randomUUID()}.${extension}`;
  const fullPath = resolveKey(key);
  await fsp.mkdir(path.dirname(fullPath), { recursive: true });
  await fsp.writeFile(fullPath, buffer);
  return key;
}

async function readFile(key) {
  return fsp.readFile(resolveKey(key));
}

function createReadStream(key) {
  return fs.createReadStream(resolveKey(key));
}

async function fileExists(key) {
  try {
    await fsp.access(resolveKey(key));
    return true;
  } catch {
    return false;
  }
}

/** Delete a file; does nothing if it is already gone. */
async function deleteFile(key) {
  if (!key) return;
  await fsp.rm(resolveKey(key), { force: true });
}

module.exports = { saveFile, readFile, createReadStream, fileExists, deleteFile };
