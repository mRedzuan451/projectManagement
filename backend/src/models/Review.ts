import mongoose, { type InferSchemaType } from 'mongoose';

const reviewSchema = new mongoose.Schema(
  {
    projectId: { type: mongoose.Schema.Types.ObjectId, ref: 'Project', required: true, index: true },
    reviewerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    stage: { type: String, required: true, enum: ['plan', 'intermediate', 'final'], index: true },
    comment: { type: String, required: true },
    decision: { type: String, required: true, enum: ['advice', 'approved', 'changes-requested'] }
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

reviewSchema.index({ projectId: 1, stage: 1 });

export type Review = InferSchemaType<typeof reviewSchema>;

export const ReviewModel = mongoose.model('Review', reviewSchema);
