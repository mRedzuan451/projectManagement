import mongoose, { type InferSchemaType } from 'mongoose';

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, index: true, lowercase: true, trim: true },
    role: {
      type: String,
      required: true,
      enum: ['engineer', 'leader', 'admin'],
      index: true
    },
    department: { type: String, required: false },
    passwordHash: { type: String, required: true },
    isActive: { type: Boolean, required: true, default: true }
  },
  { timestamps: { createdAt: true, updatedAt: true } }
);

export type User = InferSchemaType<typeof userSchema>;

export const UserModel = mongoose.model('User', userSchema);
