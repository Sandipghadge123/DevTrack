import mongoose from "mongoose";

const timeEntrySchema = new mongoose.Schema(
  {
    startedAt: { type: Date, required: true },
    endedAt: { type: Date, default: null },
    durationSeconds: { type: Number, required: true, min: 0, default: 0 },
    description: { type: String, trim: true, maxlength: 500, default: "" },
    source: { type: String, enum: ["timer", "manual"], required: true },
    active: { type: Boolean, default: false },
    task: { type: mongoose.Schema.Types.ObjectId, ref: "Task", required: true },
    project: { type: mongoose.Schema.Types.ObjectId, ref: "Project", required: true },
    owner: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: true },
);

timeEntrySchema.index({ owner: 1, task: 1, startedAt: -1 });
timeEntrySchema.index(
  { owner: 1 },
  { unique: true, partialFilterExpression: { active: true } },
);

const TimeEntry = mongoose.model("TimeEntry", timeEntrySchema);

export default TimeEntry;
