import mongoose, { Schema } from 'mongoose';

export interface SettingsDocument extends mongoose.Document {
  clinicName: string;
  phone: string;
  email: string;
  address: string;
  createdAt: Date;
  updatedAt: Date;
}

const settingsSchema = new Schema<SettingsDocument>(
  {
    clinicName: { type: String, required: true },
    phone: { type: String, required: true },
    email: { type: String, required: true },
    address: { type: String, required: true },
  },
  { timestamps: true }
);

settingsSchema.set('toJSON', {
  virtuals: true,
  transform: (_doc: mongoose.Document, ret: any) => {
    ret.id = ret._id.toString();
    delete ret._id;
    delete ret.__v;
    return ret;
  },
});

export const SettingsModel = mongoose.model<SettingsDocument>('Settings', settingsSchema);
