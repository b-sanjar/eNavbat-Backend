import mongoose, { Schema } from 'mongoose';

export interface DepartmentDocument extends mongoose.Document {
  name: string;
  description: string;
  icon?: string;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const departmentSchema = new Schema<DepartmentDocument>(
  {
    name: { type: String, required: true },
    description: { type: String, required: true },
    icon: { type: String },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

departmentSchema.set('toJSON', {
  virtuals: true,
  transform: (_doc: mongoose.Document, ret: any) => {
    ret.id = ret._id.toString();
    delete ret._id;
    delete ret.__v;
    return ret;
  },
});

export const DepartmentModel = mongoose.model<DepartmentDocument>(
  'Department',
  departmentSchema
);
