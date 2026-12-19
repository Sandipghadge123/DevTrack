import { readFile } from "node:fs/promises";
import mongoose from "mongoose";
import TaskAttachment from "../models/TaskAttachment.js";
import { authorizeTask } from "../utils/taskAccess.js";
import {
  getS3Object,
  getPrivateFilePath,
  removeStoredAttachment,
  storeUploadedAttachment,
} from "../utils/privateStorage.js";
import {
  sanitizeAttachmentName,
  validateAttachmentContent,
} from "../utils/attachmentValidation.js";

function attachmentData(attachment) {
  return {
    _id: attachment._id,
    originalName: attachment.originalName,
    mimeType: attachment.mimeType,
    size: attachment.size,
    createdAt: attachment.createdAt,
    uploadedBy: attachment.uploadedBy,
  };
}

export async function listAttachments(req, res) {
  const task = await authorizeTask(req, res);
  if (!task) return;
  const attachments = await TaskAttachment.find({ task: task._id, owner: task.owner })
    .sort({ createdAt: 1 })
    .select("-storageKey");
  return res.status(200).json({
    status: "success",
    data: { attachments: attachments.map(attachmentData) },
  });
}

export async function createAttachment(req, res) {
  const task = await authorizeTask(req, res, "update");
  if (!task) return;
  if (!req.file) {
    return res.status(400).json({
      status: "error",
      message: req.attachmentValidationError || "Select one attachment to upload",
    });
  }

  const provider = req.attachmentStorageProvider || "local";
  const contents = provider === "s3" ? req.file.buffer : await readFile(req.file.path);
  const contentError = validateAttachmentContent(req.file, contents);
  if (contentError) {
    if (provider === "local") await removeStoredAttachment("local", req.file.filename);
    return res.status(400).json({ status: "error", message: contentError });
  }

  let attachment;
  try {
    await storeUploadedAttachment(req.file, provider);
    attachment = await TaskAttachment.create({
      originalName: sanitizeAttachmentName(req.file.originalname),
      mimeType: req.file.mimetype,
      size: req.file.size,
      storageKey: req.file.filename,
      storageProvider: provider,
      task: task._id,
      owner: task.owner,
      uploadedBy: req.user._id,
    });
  } catch (error) {
    try {
      await removeStoredAttachment(provider, req.file.filename);
    } catch {
      // Preserve the primary database/upload error without logging storage internals.
    }
    throw error;
  }

  return res.status(201).json({
    status: "success",
    data: { attachment: attachmentData(attachment) },
  });
}

export async function downloadAttachment(req, res, next) {
  const task = await authorizeTask(req, res);
  if (!task) return;
  if (!mongoose.isObjectIdOrHexString(req.params.attachmentId)) {
    return res.status(400).json({ status: "error", message: "Attachment ID is invalid" });
  }

  const attachment = await TaskAttachment.findOne({
    _id: req.params.attachmentId,
    task: task._id,
    owner: task.owner,
  }).select("+storageKey");
  if (!attachment) {
    return res.status(404).json({ status: "error", message: "Attachment not found" });
  }
  const provider = attachment.storageProvider || "local";
  if (provider === "s3") {
    try {
      const object = await getS3Object({ key: attachment.storageKey });
      res.type(object.contentType || attachment.mimeType);
      res.attachment(sanitizeAttachmentName(attachment.originalName));
      return res.send(object.buffer);
    } catch (error) {
      if (["NoSuchKey", "NotFound"].includes(error?.name)) {
        return res.status(404).json({ status: "error", message: "Attachment file is unavailable" });
      }
      return res.status(502).json({ status: "error", message: "Attachment download failed" });
    }
  }
  const filePath = getPrivateFilePath(attachment.storageKey);
  if (!filePath) {
    return res.status(404).json({ status: "error", message: "Attachment file is unavailable" });
  }

  res.type(attachment.mimeType);
  return res.download(filePath, sanitizeAttachmentName(attachment.originalName), (error) => {
    if (error && !res.headersSent) next(error);
  });
}

export async function deleteAttachment(req, res) {
  const task = await authorizeTask(req, res, "update");
  if (!task) return;
  if (!mongoose.isObjectIdOrHexString(req.params.attachmentId)) {
    return res.status(400).json({ status: "error", message: "Attachment ID is invalid" });
  }

  const attachment = await TaskAttachment.findOne({
    _id: req.params.attachmentId,
    task: task._id,
    owner: task.owner,
  }).select("+storageKey");
  if (!attachment) {
    return res.status(404).json({ status: "error", message: "Attachment not found" });
  }

  try {
    await removeStoredAttachment(attachment.storageProvider || "local", attachment.storageKey);
  } catch {
    return res.status(502).json({ status: "error", message: "Attachment delete failed" });
  }
  await attachment.deleteOne();
  return res.status(200).json({ status: "success", message: "Attachment deleted" });
}
