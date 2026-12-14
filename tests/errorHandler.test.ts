import mongoose from 'mongoose';
import { describe, expect, it } from 'vitest';
import { toErrorBody } from '../src/middleware/errorHandler';
import { AppointmentModel } from '../src/models/Appointment';
import { HttpError } from '../src/utils/httpError';

describe('toErrorBody', () => {
  it('keeps the status and message of an HttpError', () => {
    expect(toErrorBody(HttpError.notFound('Doctor not found'))).toEqual({
      status: 404,
      message: 'Doctor not found',
    });
    expect(toErrorBody(HttpError.conflict('Slot is taken'))).toEqual({
      status: 409,
      message: 'Slot is taken',
    });
  });

  it('turns a malformed id into 400 instead of 500', () => {
    const err = new mongoose.Error.CastError('ObjectId', 'abc', '_id');

    expect(toErrorBody(err)).toEqual({ status: 400, message: 'Invalid value for _id' });
  });

  it('turns schema validation failures into 400 with the field messages', () => {
    const err = new AppointmentModel({}).validateSync();

    const body = toErrorBody(err);
    expect(body.status).toBe(400);
    expect(body.message).toContain('patientId');
  });

  it('turns a duplicate key into 409 naming the field', () => {
    const err = Object.assign(new Error('E11000 duplicate key'), {
      code: 11000,
      keyValue: { email: 'a@b.uz' },
    });

    expect(toErrorBody(err)).toEqual({ status: 409, message: 'email already exists' });
  });

  it('hides the details of unexpected errors', () => {
    expect(toErrorBody(new Error('connection string mongodb://secret@host'))).toEqual({
      status: 500,
      message: 'Server error',
    });
  });
});
