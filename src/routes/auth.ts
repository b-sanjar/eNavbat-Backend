import { Router } from 'express';
import { asyncHandler } from '../middleware/asyncHandler';
import { validate } from '../middleware/validate';
import { loginSchema, logoutSchema, registerSchema, refreshSchema } from '../validators/authValidator';
import { rateLimit } from '../middleware/rateLimit';
import { login, register, refresh, logout } from '../controllers/authController';

const router = Router();

const FIFTEEN_MINUTES = 15 * 60_000;
const TRY_LATER = 'Too many attempts, please try again later';

// Slow down password guessing: per account and per address.
const loginPerAccount = rateLimit({
  windowMs: FIFTEEN_MINUTES,
  max: 10,
  key: (req) => `${req.ip}:${String(req.body?.email ?? '').toLowerCase()}`,
  message: TRY_LATER,
});
const loginPerAddress = rateLimit({ windowMs: FIFTEEN_MINUTES, max: 30, message: TRY_LATER });
const registerPerAddress = rateLimit({ windowMs: 60 * 60_000, max: 10, message: TRY_LATER });
const refreshPerAddress = rateLimit({ windowMs: FIFTEEN_MINUTES, max: 100, message: TRY_LATER });

router.post('/login', loginPerAddress, validate(loginSchema), loginPerAccount, asyncHandler(login));
router.post('/register', registerPerAddress, validate(registerSchema), asyncHandler(register));
router.post('/refresh', refreshPerAddress, validate(refreshSchema), asyncHandler(refresh));
router.post('/logout', validate(logoutSchema), asyncHandler(logout));

export default router;
