import { Role } from "@prisma/client";
import bcrypt from "bcryptjs";
import { Router } from "express";
import { z } from "zod";
import { prisma } from "../config/prisma.js";
import { validateBody } from "../middleware/validate.js";
import { HttpError } from "../types/http-error.js";
import { signToken } from "../utils/jwt.js";

const router = Router();

const registerSchema = z.object({
  name: z.string().min(2, "姓名至少 2 个字符"),
  phone: z.string().min(11, "手机号格式不正确"),
  email: z.string().email("邮箱格式不正确").optional(),
  password: z.string().min(6, "密码至少 6 位"),
  age: z.coerce.number().int().min(0).max(120).optional(),
  gender: z.string().max(16).optional()
});

const loginSchema = z.object({
  account: z.string().min(1, "请输入手机号或邮箱"),
  password: z.string().min(6, "密码至少 6 位")
});

const userSelect = {
  id: true,
  name: true,
  phone: true,
  email: true,
  age: true,
  gender: true,
  role: true,
  medicalHistory: true,
  allergyHistory: true,
  createdAt: true
};

router.post("/register", validateBody(registerSchema), async (req, res) => {
  const { name, phone, email, password, age, gender } = req.body;

  const exists = await prisma.user.findFirst({
    where: {
      OR: [{ phone }, ...(email ? [{ email }] : [])]
    }
  });

  if (exists) {
    throw new HttpError(409, "手机号或邮箱已注册");
  }

  const passwordHash = await bcrypt.hash(password, 10);

  const user = await prisma.user.create({
    data: {
      name,
      phone,
      email,
      passwordHash,
      age,
      gender,
      role: Role.USER
    },
    select: userSelect
  });

  const token = signToken({ userId: user.id, role: user.role });

  res.status(201).json({
    message: "注册成功",
    token,
    user
  });
});

router.post("/login", validateBody(loginSchema), async (req, res) => {
  const { account, password } = req.body;

  const user = await prisma.user.findFirst({
    where: {
      OR: [{ phone: account }, { email: account }]
    }
  });

  if (!user) {
    throw new HttpError(401, "账号或密码错误");
  }

  const matched = await bcrypt.compare(password, user.passwordHash);
  if (!matched) {
    throw new HttpError(401, "账号或密码错误");
  }

  const token = signToken({ userId: user.id, role: user.role });

  res.json({
    message: "登录成功",
    token,
    user: {
      id: user.id,
      name: user.name,
      phone: user.phone,
      email: user.email,
      age: user.age,
      gender: user.gender,
      role: user.role,
      medicalHistory: user.medicalHistory,
      allergyHistory: user.allergyHistory,
      createdAt: user.createdAt
    }
  });
});

export default router;
