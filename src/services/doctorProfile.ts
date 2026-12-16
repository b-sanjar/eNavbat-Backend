import { DoctorModel } from '../models/Doctor';

/** Profile fields a doctor may change on their own profile. The rest is for admins. */
export const DOCTOR_EDITABLE_FIELDS = ['specialization', 'experience', 'education', 'avatar'] as const;

/** Contact fields kept the same on a doctor's user account and their doctor profile. */
const SHARED_FIELDS = ['firstName', 'lastName', 'email', 'phone'] as const;

type SharedChanges = Partial<Record<(typeof SHARED_FIELDS)[number], string>>;

const pickShared = (changes: Record<string, unknown>): SharedChanges => {
  const shared: SharedChanges = {};
  for (const field of SHARED_FIELDS) {
    if (typeof changes[field] === 'string') {
      shared[field] = changes[field] as string;
    }
  }
  return shared;
};

/**
 * Doctor accounts and doctor profiles are linked by email, so a change of a
 * doctor's name, email or phone on one side is copied to the other. Otherwise
 * a new email would cut the doctor off from their own profile.
 */
export const syncDoctorProfileFromUser = async (previousEmail: string, changes: Record<string, unknown>) => {
  const shared = pickShared(changes);
  if (Object.keys(shared).length === 0) {
    return;
  }
  await DoctorModel.updateOne({ email: previousEmail }, { $set: shared });
};

export const sharedProfileChanges = pickShared;
