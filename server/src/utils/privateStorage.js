import { randomUUID } from "node:crypto";
import { mkdir, unlink } from "node:fs/promises";
import { dirname, resolve, sep } from "node:path";
import { Readable } from "node:stream";
import { fileURLToPath } from "node:url";
import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import multer from "multer";
import { validateAttachmentMetadata } from "./attachmentValidation.js";

export const privateStorageDirectory = fileURLToPath(new URL("../../private-storage/", import.meta.url));

export function getAttachmentStorageProvider() {
  const provider = (process.env.ATTACHMENT_STORAGE || "local").toLowerCase();
  if (!["local", "s3"].includes(provider)) {
    throw new Error("ATTACHMENT_STORAGE must be either 'local' or 's3'");
  }
  return provider;
}

export function getS3Configuration() {
  const region = process.env.AWS_REGION;
  const bucket = process.env.AWS_S3_BUCKET;
  if (!region) throw new Error("AWS_REGION must be configured for S3 attachment storage");
  if (!bucket) throw new Error("AWS_S3_BUCKET must be configured for S3 attachment storage");
  return { region, bucket };
}

export function createS3Client(region = getS3Configuration().region) {
  return new S3Client({ region });
}

function validateS3Key(key) {
  if (typeof key !== "string" || !/^attachments\/[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(key)) {
    throw new Error("Stored attachment key is invalid");
  }
}

function localDiskStorage() {
  return multer.diskStorage({
    destination(req, file, callback) {
      mkdir(privateStorageDirectory, { recursive: true })
        .then(() => callback(null, privateStorageDirectory))
        .catch(callback);
    },
    filename(req, file, callback) {
      callback(null, randomUUID());
    },
  });
}

function multerFor(provider) {
  return multer({
    storage: provider === "s3" ? multer.memoryStorage() : localDiskStorage(),
    limits: { fileSize: 5 * 1024 * 1024, files: 1 },
    fileFilter(req, file, callback) {
      const error = validateAttachmentMetadata({
        originalname: file.originalname,
        mimetype: file.mimetype,
        size: 1,
      });
      if (error) {
        req.attachmentValidationError = error;
        return callback(null, false);
      }
      return callback(null, true);
    },
  }).single("file");
}

export function receiveAttachment(req, res, next) {
  let provider;
  try {
    provider = getAttachmentStorageProvider();
  } catch (error) {
    return res.status(500).json({ status: "error", message: error.message });
  }

  if (provider === "s3") {
    try {
      getS3Configuration();
    } catch (error) {
      return res.status(500).json({ status: "error", message: error.message });
    }
  }

  req.attachmentStorageProvider = provider;
  multerFor(provider)(req, res, (error) => {
    if (error instanceof multer.MulterError) {
      const status = error.code === "LIMIT_FILE_SIZE" ? 413 : 400;
      return res.status(status).json({
        status: "error",
        message: error.code === "LIMIT_FILE_SIZE" ? "Attachment exceeds the 5 MiB limit" : "Attachment upload is invalid",
      });
    }
    if (error) return next(error);
    if (req.file && provider === "s3") req.file.filename = `attachments/${randomUUID()}`;
    return next();
  });
}

export function getPrivateFilePath(storageKey) {
  if (typeof storageKey !== "string" || !/^[0-9a-f-]{36}$/i.test(storageKey)) return null;
  const root = resolve(privateStorageDirectory);
  const filePath = resolve(root, storageKey);
  if (!filePath.startsWith(`${root}${sep}`) || dirname(filePath) !== root) return null;
  return filePath;
}

export async function removePrivateFile(storageKey) {
  const filePath = getPrivateFilePath(storageKey);
  if (!filePath) throw new Error("Stored attachment key is invalid");
  try {
    await unlink(filePath);
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
}

export async function putS3Object({ key, body, contentType, client, bucket } = {}) {
  const config = getS3Configuration();
  validateS3Key(key);
  const s3 = client || createS3Client(config.region);
  await s3.send(new PutObjectCommand({
    Bucket: bucket || config.bucket,
    Key: key,
    Body: body,
    ContentType: contentType,
  }));
}

async function streamToBuffer(body) {
  if (Buffer.isBuffer(body)) return body;
  if (typeof body?.transformToByteArray === "function") {
    return Buffer.from(await body.transformToByteArray());
  }
  if (body instanceof Readable || typeof body?.[Symbol.asyncIterator] === "function") {
    const chunks = [];
    for await (const chunk of body) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    return Buffer.concat(chunks);
  }
  throw new Error("S3 object body is unavailable");
}

export async function getS3Object({ key, client, bucket } = {}) {
  const config = getS3Configuration();
  validateS3Key(key);
  const s3 = client || createS3Client(config.region);
  const result = await s3.send(new GetObjectCommand({
    Bucket: bucket || config.bucket,
    Key: key,
  }));
  return { buffer: await streamToBuffer(result.Body), contentType: result.ContentType };
}

export async function deleteS3Object({ key, client, bucket } = {}) {
  const config = getS3Configuration();
  validateS3Key(key);
  const s3 = client || createS3Client(config.region);
  await s3.send(new DeleteObjectCommand({
    Bucket: bucket || config.bucket,
    Key: key,
  }));
}

export async function storeUploadedAttachment(file, provider) {
  if (provider === "local") return file.filename;
  await putS3Object({
    key: file.filename,
    body: file.buffer,
    contentType: file.mimetype,
  });
  return file.filename;
}

export async function removeStoredAttachment(provider, storageKey) {
  if (provider === "s3") {
    await deleteS3Object({ key: storageKey });
  } else {
    await removePrivateFile(storageKey);
  }
}
