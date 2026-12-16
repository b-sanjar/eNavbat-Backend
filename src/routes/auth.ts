import { Router } from 'express';
import { asyncHandler } from '../middleware/asyncHandler';
import { validate } from '../middleware/validate';
import { loginSchema, registerSchema, refreshSchema } from '../validators/authValidator';
import { login, register, refresh, logout } from '../controllers/authController';

const router = Router();

router.post('/login', validate(loginSchema), asyncHandler(login));
router.post('/register', validate(registerSchema), asyncHandler(register));
router.post('/refresh', validate(refreshSchema), asyncHandler(refresh));
router.post('/logout', asyncHandler(logout));

export default router;
