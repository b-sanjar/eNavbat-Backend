import mongoose, { Schema } from 'mongoose';

export const APPOINTMENT_STATUSES = [
  'pending',
  'confirmed',
  'completed',
  'cancelled',
  'no_show',
] as const;

export type AppointmentStatus = (typeof APPOINTMENT_STATUSES)[number];

export interface AppointmentDocument extends mongoose.Document {
  patientId: string;
  doctorId: string;
  departmentId: string;
  date: string;
  time: string;
  duration: number;
  status: AppointmentStatus;
  symptoms?: string;
  diagnosis?: string;
  prescription?: string;
  notes?: string;
  rating?: number;
  review?: string;
  price: number;
  isPaid: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const appointmentSchema = new Schema<AppointmentDocument>(
  {
    patientId: { type: String, required: true },
    doctorId: { type: String, required: true },
    departmentId: { type: String, required: true },
    date: { type: String, required: true },
    time: { type: String, required: true },
    duration: { type: Number, default: 30 },
    status: { type: String, enum: APPOINTMENT_STATUSES, default: 'pending' },
    symptoms: { type: String },
    diagnosis: { type: String },
    prescription: { type: String },
    notes: { type: String },
    rating: { type: Number },
    review: { type: String },
    price: { type: Number, default: 0 },
    isPaid: { type: Boolean, default: false },
  },
  { timestamps: true }
);

// Booking checks look up one day of a doctor's or a patient's active appointments.
appointmentSchema.index({ doctorId: 1, date: 1, status: 1 });
appointmentSchema.index({ patientId: 1, date: 1, status: 1 });

appointmentSchema.set('toJSON', {
  virtuals: true,
  transform: (_doc: mongoose.Document, ret: any) => {
    ret.id = ret._id.toString();
    delete ret._id;
    delete ret.__v;
    return ret;
  },
});

export const AppointmentModel = mongoose.model<AppointmentDocument>(
  'Appointment',
  appointmentSchema
);
