import mongoose from "mongoose";

const taskTemplateSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 100 },
    title: { type: String, required: true, trim: true, maxlength: 160 },
    description: { type: String, trim: true, maxlength: 5000, default: "" },
    priority: { type: String, enum: ["low", "medium", "high", "urgent"], default: "medium" },
    estimatedMinutes: { type: Number, min: 0, max: 100000, default: null },
    recurrence: {
      enabled: { type: Boolean, default: false },
      frequency: { type: String, enum: ["daily", "weekly", "monthly"], default: null },
    },
    owner: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  },
  { timestamps: true },
);

taskTemplateSchema.index({ owner: 1, name: 1 }, { unique: true });

const TaskTemplate = mongoose.model("TaskTemplate", taskTemplateSchema);

export default TaskTemplate;
