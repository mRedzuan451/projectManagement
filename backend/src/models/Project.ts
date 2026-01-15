import mongoose, { type InferSchemaType } from 'mongoose';

const projectSchema = new mongoose.Schema(
  {
    projectName: { type: String, required: true, trim: true },
    month: { type: String, required: true, match: /^\d{4}-\d{2}$/ },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    reviewers: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true }],
    status: {
      type: String,
      required: true,
      enum: ['draft', 'in-progress', 'under-review', 'approved', 'archived'],
      default: 'draft',
      index: true
    },
    targets: {
      midTarget: { type: String, required: true, default: '' },
      endTarget: { type: String, required: true, default: '' }
    },
    notes: { type: String, required: false },
    archivedAt: { type: Date, required: false }
  },
  { timestamps: true }
);

projectSchema.index({ month: 1 });

export type Project = InferSchemaType<typeof projectSchema>;

export const ProjectModel = mongoose.model('Project', projectSchema);
