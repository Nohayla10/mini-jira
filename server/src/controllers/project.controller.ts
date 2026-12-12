import { Request, Response } from "express";
import { isValidObjectId } from "mongoose";
import { z } from "zod";
import { Project } from "../models/Project";

const createProjectSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters").max(80),
  description: z.string().trim().max(500).optional().default(""),
});

// Shapes a populated project for the API response
function toResponse(project: any, userId: string) {
  const members = project.members.map((m: any) => ({
    id: m.user.id,
    name: m.user.name,
    email: m.user.email,
    role: m.role,
  }));

  return {
    id: project.id,
    name: project.name,
    description: project.description,
    owner: String(project.owner),
    members,
    myRole: members.find((m: any) => m.id === userId)?.role ?? null,
    createdAt: project.createdAt,
    updatedAt: project.updatedAt,
  };
}

export async function createProject(req: Request, res: Response): Promise<void> {
  const parsed = createProjectSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      message: "Validation failed",
      errors: parsed.error.issues.map((issue) => ({
        field: issue.path.join("."),
        message: issue.message,
      })),
    });
    return;
  }

  const userId: string = res.locals.userId;

  const project = await Project.create({
    ...parsed.data,
    owner: userId,
    members: [{ user: userId, role: "PRODUCT_OWNER" }],
  });
  await project.populate("members.user", "name email");

  res.status(201).json({ project: toResponse(project, userId) });
}

export async function listProjects(_req: Request, res: Response): Promise<void> {
  const userId: string = res.locals.userId;

  const projects = await Project.find({ "members.user": userId })
    .sort({ updatedAt: -1 })
    .populate("members.user", "name email");

  res.json({ projects: projects.map((p) => toResponse(p, userId)) });
}

export async function getProject(req: Request, res: Response): Promise<void> {
  const userId: string = res.locals.userId;
  const { id } = req.params;

  if (!isValidObjectId(id)) {
    res.status(400).json({ message: "Invalid project id" });
    return;
  }

  // Only members can see a project. Non-members get a 404, so the
  // existence of other people's projects is never revealed.
  const project = await Project.findOne({ _id: id, "members.user": userId }).populate(
    "members.user",
    "name email"
  );

  if (!project) {
    res.status(404).json({ message: "Project not found" });
    return;
  }

  res.json({ project: toResponse(project, userId) });
}