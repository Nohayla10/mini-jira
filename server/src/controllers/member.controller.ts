import { Request, Response } from "express";
import { isValidObjectId } from "mongoose";
import { z } from "zod";
import { ROLES } from "../models/Project";
import { User } from "../models/User";

const addMemberSchema = z.object({
  email: z.string().trim().toLowerCase().email("Invalid email address"),
  role: z.enum(ROLES).optional().default("DEVELOPER"),
});

const changeRoleSchema = z.object({
  role: z.enum(ROLES),
});

function formatMembers(project: any) {
  return project.members.map((m: any) => ({
    id: m.user.id,
    name: m.user.name,
    email: m.user.email,
    role: m.role,
  }));
}

function validationError(res: Response, error: z.ZodError) {
  res.status(400).json({
    message: "Validation failed",
    errors: error.issues.map((issue) => ({
      field: issue.path.join("."),
      message: issue.message,
    })),
  });
}

export async function addMember(req: Request, res: Response): Promise<void> {
  const parsed = addMemberSchema.safeParse(req.body);
  if (!parsed.success) return validationError(res, parsed.error);

  const project = res.locals.project;
  const { email, role } = parsed.data;

  const user = await User.findOne({ email });
  if (!user) {
    res.status(404).json({ message: "No user with this email. They must create an account first." });
    return;
  }

  if (project.members.some((m: any) => String(m.user) === user.id)) {
    res.status(409).json({ message: "This user is already a member of the project" });
    return;
  }

  project.members.push({ user: user._id, role });
  await project.save();
  await project.populate("members.user", "name email");

  res.status(201).json({ members: formatMembers(project) });
}

export async function changeRole(req: Request, res: Response): Promise<void> {
  const { userId } = req.params;
  if (!isValidObjectId(userId)) {
    res.status(400).json({ message: "Invalid user id" });
    return;
  }

  const parsed = changeRoleSchema.safeParse(req.body);
  if (!parsed.success) return validationError(res, parsed.error);

  const project = res.locals.project;

  const member = project.members.find((m: any) => String(m.user) === userId);
  if (!member) {
    res.status(404).json({ message: "Member not found in this project" });
    return;
  }

  // The project owner must always stay Product Owner
  if (String(project.owner) === userId) {
    res.status(400).json({ message: "The role of the project owner cannot be changed" });
    return;
  }

  member.role = parsed.data.role;
  await project.save();
  await project.populate("members.user", "name email");

  res.json({ members: formatMembers(project) });
}