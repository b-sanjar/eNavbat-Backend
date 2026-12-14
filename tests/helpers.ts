import jwt from 'jsonwebtoken';

export const tokenFor = (role: string, userId = 'user-1') =>
  jwt.sign({ userId, role }, process.env.JWT_SECRET as string, { expiresIn: '5m' });
