import mongoose, { type InferSchemaType } from 'mongoose';

function toMinutes(hhmm: string) {
  const [h, m] = hhmm.split(':').map((v) => Number(v));
  return h * 60 + m;
}

const timeLogSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    projectId: { type: mongoose.Schema.Types.ObjectId, ref: 'Project', required: false, index: true },
    date: { type: Date, required: true },
    start: { type: String, required: true, match: /^\d{2}:\d{2}$/ },
    end: { type: String, required: true, match: /^\d{2}:\d{2}$/ },
    hours: { type: Number, required: true, min: 0 },
    remarks: { type: String, required: false }
  },
  { timestamps: true }
);

timeLogSchema.index({ userId: 1, date: 1 });

timeLogSchema.pre('validate', function (next) {
  try {
    const startM = toMinutes(this.start);
    const endM = toMinutes(this.end);
    const diff = Math.max(0, endM - startM);
    this.hours = Math.round((diff / 60) * 100) / 100;
    next();
  } catch (e) {
    next(e as Error);
  }
});

export type TimeLog = InferSchemaType<typeof timeLogSchema>;

export const TimeLogModel = mongoose.model('TimeLog', timeLogSchema);
