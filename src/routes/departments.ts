import { Router } from 'express';
import { asyncHandler } from '../middleware/asyncHandler';
import { authenticate, authorizeRoles } from '../middleware/auth';
import { validate } from '../middleware/validate';
import { departmentCreateSchema, departmentUpdateSchema } from '../validators/departmentValidator';
import { listDepartments, getDepartment, createDepartment, updateDepartment, deleteDepartment } from '../controllers/departmentController';

const router = Router();

router.get('/', asyncHandler(listDepartments));
router.get('/:id', asyncHandler(getDepartment));
router.post('/', authenticate, authorizeRoles('admin'), validate(departmentCreateSchema), asyncHandler(createDepartment));
router.put('/:id', authenticate, authorizeRoles('admin'), validate(departmentUpdateSchema), asyncHandler(updateDepartment));
router.delete('/:id', authenticate, authorizeRoles('admin'), asyncHandler(deleteDepartment));

export default router;
