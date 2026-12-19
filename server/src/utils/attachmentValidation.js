const maxAttachmentBytes = 5 * 1024 * 1024;
const allowedTypes = new Map([
  [".pdf", "application/pdf"],
  [".png", "image/png"],
  [".jpg", "image/jpeg"],
  [".jpeg", "image/jpeg"],
  [".txt", "text/plain"],
]);

function extensionOf(filename) {
  const name = filename.split(/[\\/]/).pop() || "";
  const dot = name.lastIndexOf(".");
  return dot >= 0 ? name.slice(dot).toLowerCase() : "";
}

export function sanitizeAttachmentName(filename) {
  const basename = String(filename || "").split(/[\\/]/).pop() || "";
  const safe = basename.replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, 255);
  return safe || "attachment";
}

export function validateAttachmentMetadata({ originalname, mimetype, size }) {
  const extension = extensionOf(String(originalname || ""));
  const expectedType = allowedTypes.get(extension);
  if (!expectedType || expectedType !== mimetype) {
    return "Only matching PDF, PNG, JPG/JPEG, and TXT files are allowed";
  }
  if (!Number.isInteger(size) || size < 1 || size > maxAttachmentBytes) {
    return "Attachment must be between 1 byte and 5 MiB";
  }
  return null;
}

export function validateAttachmentContent({ originalname, mimetype }, buffer) {
  const metadataError = validateAttachmentMetadata({
    originalname,
    mimetype,
    size: buffer.length,
  });
  if (metadataError) return metadataError;

  const extension = extensionOf(String(originalname || ""));
  if (extension === ".pdf" && buffer.subarray(0, 5).toString("ascii") !== "%PDF-") {
    return "PDF file signature is invalid";
  }
  if (extension === ".png" && !buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) {
    return "PNG file signature is invalid";
  }
  if (
    [".jpg", ".jpeg"].includes(extension) &&
    !(buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff)
  ) {
    return "JPEG file signature is invalid";
  }
  if (extension === ".txt") {
    try {
      const text = new TextDecoder("utf-8", { fatal: true }).decode(buffer);
      if (text.includes("\u0000")) return "Text attachments cannot contain binary data";
    } catch {
      return "Text attachments must contain valid UTF-8";
    }
  }
  return null;
}
