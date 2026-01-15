import mongoose from 'mongoose';
const delaySchema = new mongoose.Schema({
    projectId: { type: mongoose.Schema.Types.ObjectId, ref: 'Project', required: true, index: true },
    daysDelayed: { type: Number, required: true, min: 0 },
    percentage: { type: Number, required: true, min: 0 },
    reason: { type: String, required: true },
    countermeasureNextMonth: { type: String, required: true },
    recordedAt: { type: Date, required: true, default: () => new Date() }
}, { timestamps: true });
export const DelayModel = mongoose.model('Delay', delaySchema);
