import mongoose, { Schema } from 'mongoose';

export const USER_ROLES = ['patient', 'doctor', 'admin', 'reception'] as const;

export type UserRole = (typeof USER_ROLES)[number];

export interface UserDocument extends mongoose.Document {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  role: UserRole;
  avatar?: string;
  passwordHash: string;
  dateOfBirth?: string;
  gender?: 'male' | 'female';
  resetPasswordTokenHash?: string;
  resetPasswordExpiresAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const userSchema = new Schema<UserDocument>(
  {
    firstName: { type: String, required: true },
    lastName: { type: String, required: true },
    email: { type: String, required: true, unique: true, index: true },
    phone: { type: String, required: true },
    role: { type: String, enum: USER_ROLES, required: true },
    avatar: { type: String },
    passwordHash: { type: String, required: true },
    dateOfBirth: { type: String },
    gender: { type: String, enum: ['male', 'female'] },
    // Only a SHA-256 hash of the emailed reset token is stored.
    resetPasswordTokenHash: { type: String, index: { sparse: true } },
    resetPasswordExpiresAt: { type: Date },
  },
  { timestamps: true }
);

userSchema.set('toJSON', {
  virtuals: true,
  transform: (_doc: mongoose.Document, ret: any) => {
    ret.id = ret._id.toString();
    delete ret._id;
    delete ret.__v;
    delete ret.passwordHash;
    delete ret.resetPasswordTokenHash;
    delete ret.resetPasswordExpiresAt;
    return ret;
  },
});

export const UserModel = mongoose.model<UserDocument>('User', userSchema);
