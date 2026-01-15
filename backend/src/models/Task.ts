import mongoose, { type InferSchemaType } from 'mongoose';

const taskSchema = new mongoose.Schema(
  {
    projectId: { type: mongoose.Schema.Types.ObjectId, ref: 'Project', required: true, index: true },
    taskName: { type: String, required: true, trim: true },
    planMid: { type: String, required: true, default: '' },
    planEnd: { type: String, required: true, default: '' },
    actualMid: { type: String, required: false },
    actualEnd: { type: String, required: false },
    completion: { type: Number, required: true, min: 0, max: 100, default: 0 },
    priority: { type: String, required: true, enum: ['low', 'med', 'high'], default: 'med' },
    dueDate: { type: Date, required: false },
    tags: [{ type: String, required: true }]
  },
  { timestamps: true }
);

taskSchema.index({ projectId: 1 });

export type Task = InferSchemaType<typeof taskSchema>;

export const TaskModel = mongoose.model('Task', taskSchema);
