import { Router } from 'express';
import { asyncHandler } from '../middleware/asyncHandler';
import { authenticate, authorizeRoles } from '../middleware/auth';
import { validate } from '../middleware/validate';
import { listUsers, getUser, updateUser, setUserPassword } from '../controllers/userController';
import { userPasswordSchema, userUpdateSchema } from '../validators/userValidator';

const router = Router();

router.get('/', authenticate, authorizeRoles('admin', 'reception'), asyncHandler(listUsers));
router.get('/:id', authenticate, asyncHandler(getUser));
router.put(
  '/:id/password',
  authenticate,
  authorizeRoles('admin'),
  validate(userPasswordSchema),
  asyncHandler(setUserPassword)
);
router.put('/:id', authenticate, validate(userUpdateSchema), asyncHandler(updateUser));

export default router;
