import type { Request, Response } from 'express';
import { DepartmentModel } from '../models/Department';
import { successResponse } from '../utils/apiResponse';
import { NotificationModel } from '../models/Notification';
import type { AuthRequest } from '../middleware/auth';

export const listDepartments = async (_req: Request, res: Response) => {
  const departments = await DepartmentModel.find().sort({ createdAt: -1 });
  return res.json(successResponse(departments.map((d: any) => d.toJSON())));
};

export const getDepartment = async (req: Request, res: Response) => {
  const department = await DepartmentModel.findById(req.params.id);
  if (!department) {
    return res.status(404).json({ success: false, data: null, message: 'Department not found' });
  }
  return res.json(successResponse(department.toJSON()));
};

export const createDepartment = async (req: Request, res: Response) => {
  const authReq = req as AuthRequest;
  const { name, description, icon, isActive } = req.body as {
    name: string;
    description: string;
    icon?: string;
    isActive?: boolean;
  };

  const department = await DepartmentModel.create({ name, description, icon, isActive });

  const message = `Yangi bo‘lim qo‘shildi: ${name}.`;
  await NotificationModel.create({
    role: 'admin',
    ...(authReq.user?.userId ? { userId: authReq.user.userId } : {}),
    title: 'Yangi bo‘lim',
    message,
    data: { departmentId: department.id },
  });
  await NotificationModel.create({
    role: 'reception',
    title: 'Yangi bo‘lim',
    message,
    data: { departmentId: department.id },
  });

  return res.status(201).json(successResponse(department.toJSON()));
};

export const updateDepartment = async (req: Request, res: Response) => {
  const department = await DepartmentModel.findByIdAndUpdate(
    req.params.id,
    { $set: req.body },
    { new: true }
  );
  if (!department) {
    return res.status(404).json({ success: false, data: null, message: 'Department not found' });
  }
  return res.json(successResponse(department.toJSON()));
};

export const deleteDepartment = async (req: Request, res: Response) => {
  await DepartmentModel.findByIdAndDelete(req.params.id);
  return res.json(successResponse({ ok: true }));
};
