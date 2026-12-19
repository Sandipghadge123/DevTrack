import mongoose from "mongoose";

const taskAttachmentSchema = new mongoose.Schema(
  {
    originalName: { type: String, required: true, maxlength: 255 },
    mimeType: { type: String, required: true, enum: ["application/pdf", "image/png", "image/jpeg", "text/plain"] },
    size: { type: Number, required: true, min: 1, max: 5 * 1024 * 1024 },
    storageKey: { type: String, required: true, unique: true, select: false },
    storageProvider: { type: String, enum: ["local", "s3"], default: "local" },
    task: { type: mongoose.Schema.Types.ObjectId, ref: "Task", required: true },
    owner: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    uploadedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: true },
);

taskAttachmentSchema.index({ owner: 1, task: 1, createdAt: 1 });

const TaskAttachment = mongoose.model("TaskAttachment", taskAttachmentSchema);

export default TaskAttachment;
