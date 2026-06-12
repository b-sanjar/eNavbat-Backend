import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { connectDatabase } from './config/db';
import { UserModel } from './models/User';
import { DoctorModel } from './models/Doctor';

type SeedUser = {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  role: 'admin' | 'reception' | 'doctor' | 'patient';
  password: string;
  dateOfBirth?: string;
  gender?: 'male' | 'female';
};

type SeedDoctorProfile = {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  specialization: string;
  departmentId: string;
  experience?: number;
  education?: string[];
  rating?: number;
  price?: number;
  avatar?: string;
};

const seedUsers: SeedUser[] = [
  {
    firstName: 'Admin',
    lastName: 'Operator',
    email: 'sanjarpuls18@gmail.com',
    phone: '+998900000001',
    role: 'admin',
    password: 'Admin_001',
  },
  {
    firstName: 'Registrator',
    lastName: 'Operator',
    email: 'reception@enavbat.uz',
    phone: '+998900000002',
    role: 'reception',
    password: 'Reception_001',
  },
  {
    firstName: 'Doctor',
    lastName: 'Demo',
    email: 'doctor@enavbat.uz',
    phone: '+998900000003',
    role: 'doctor',
    password: 'Doctor_001',
  },
  {
    firstName: 'Patient',
    lastName: 'Demo',
    email: 'patient@enavbat.uz',
    phone: '+998900000004',
    role: 'patient',
    password: 'Patient_001',
    dateOfBirth: '1995-01-01',
    gender: 'male',
  },
];

const seedDoctorProfile: SeedDoctorProfile = {
  firstName: 'Doctor',
  lastName: 'Demo',
  email: 'doctor@enavbat.uz',
  phone: '+998900000003',
  specialization: 'General Practice',
  departmentId: 'unassigned',
  experience: 5,
  education: ['MD'],
  rating: 4.6,
  price: 50000,
};

const ensureUser = async (user: SeedUser) => {
  const existing = await UserModel.findOne({ email: user.email });
  if (existing) {
    return { created: false, email: user.email };
  }

  const passwordHash = await bcrypt.hash(user.password, 10);
  await UserModel.create({
    firstName: user.firstName,
    lastName: user.lastName,
    email: user.email,
    phone: user.phone,
    role: user.role,
    passwordHash,
    dateOfBirth: user.dateOfBirth,
    gender: user.gender,
  });
  return { created: true, email: user.email };
};

const ensureDoctorProfile = async (doctor: SeedDoctorProfile) => {
  const existing = await DoctorModel.findOne({ email: doctor.email });
  if (existing) {
    return { created: false, email: doctor.email };
  }

  await DoctorModel.create({
    firstName: doctor.firstName,
    lastName: doctor.lastName,
    email: doctor.email,
    phone: doctor.phone,
    specialization: doctor.specialization,
    departmentId: doctor.departmentId,
    experience: doctor.experience,
    education: doctor.education,
    rating: doctor.rating,
    price: doctor.price,
    avatar: doctor.avatar,
  });
  return { created: true, email: doctor.email };
};

const run = async () => {
  try {
    await connectDatabase();

    const userResults = [];
    for (const user of seedUsers) {
      userResults.push(await ensureUser(user));
    }

    const doctorResult = await ensureDoctorProfile(seedDoctorProfile);

    console.log('Seed completed.');
    for (const result of userResults) {
      console.log(`${result.created ? 'Created' : 'Exists'} user: ${result.email}`);
    }
    console.log(`${doctorResult.created ? 'Created' : 'Exists'} doctor profile: ${doctorResult.email}`);
  } catch (error) {
    console.error('Seed failed', error);
    process.exit(1);
  } finally {
    await mongoose.disconnect();
  }
};

run();
