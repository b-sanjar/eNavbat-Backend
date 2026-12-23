import mongoose, { Schema } from 'mongoose';

/**
 * One row per refresh token handed out. The token itself is a signed JWT that
 * carries this row's id; the row says whether it may still be used.
 */
export interface RefreshTokenDocument {
  _id: string;
  userId: string;
  role: string;
  /** Tokens rotated from the same sign-in share a family, so they can be revoked together. */
  family: string;
  expiresAt: Date;
  revokedAt?: Date;
  /** Set when the token was swapped for a newer one, rather than signed out. */
  rotatedAt?: Date;
}

const refreshTokenSchema = new Schema<RefreshTokenDocument>(
  {
    _id: { type: String, required: true },
    userId: { type: String, required: true, index: true },
    role: { type: String, required: true },
    family: { type: String, required: true, index: true },
    // MongoDB deletes a row once its token has expired.
    expiresAt: { type: Date, required: true, index: { expires: 0 } },
    revokedAt: { type: Date },
    rotatedAt: { type: Date },
  },
  { versionKey: false, timestamps: { createdAt: true, updatedAt: false } }
);

export const RefreshTokenModel = mongoose.model<RefreshTokenDocument>('RefreshToken', refreshTokenSchema);
