import mongoose, { Schema } from 'mongoose';

export interface WorkingHours {
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  breakStart?: string;
  breakEnd?: string;
}

export interface DoctorDocument extends mongoose.Document {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  role: 'doctor';
  specialization: string;
  departmentId: string;
  experience: number;
  education: string[];
  rating: number;
  workingHours: WorkingHours[];
  price: number;
  avatar?: string;
  createdAt: Date;
  updatedAt: Date;
}

const workingHoursSchema = new Schema<WorkingHours>(
  {
    dayOfWeek: { type: Number, required: true },
    startTime: { type: String, required: true },
    endTime: { type: String, required: true },
    breakStart: { type: String },
    breakEnd: { type: String },
  },
  { _id: false }
);

const doctorSchema = new Schema<DoctorDocument>(
  {
    firstName: { type: String, required: true },
    lastName: { type: String, required: true },
    email: { type: String, required: true },
    phone: { type: String, required: true },
    role: { type: String, default: 'doctor' },
    specialization: { type: String, required: true },
    departmentId: { type: String, required: true },
    experience: { type: Number, default: 0 },
    education: { type: [String], default: [] },
    rating: { type: Number, default: 4.5 },
    workingHours: { type: [workingHoursSchema], default: [] },
    price: { type: Number, default: 0 },
    avatar: { type: String },
  },
  { timestamps: true }
);

doctorSchema.set('toJSON', {
  virtuals: true,
  transform: (_doc: mongoose.Document, ret: any) => {
    ret.id = ret._id.toString();
    delete ret._id;
    delete ret.__v;
    return ret;
  },
});

export const DoctorModel = mongoose.model<DoctorDocument>('Doctor', doctorSchema);
