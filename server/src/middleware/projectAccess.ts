import { NextFunction, Request, RequestHandler, Response } from "express";
import { isValidObjectId } from "mongoose";
import { Project, Role } from "../models/Project";

// Loads the project from :id and checks that the user is a member.
// Non-members get a 404, so other people's projects are never revealed.
export async function loadProject(req: Request, res: Response, next: NextFunction): Promise<void> {
  const userId: string = res.locals.userId;
  const { id } = req.params;

  if (!isValidObjectId(id)) {
    res.status(400).json({ message: "Invalid project id" });
    return;
  }

  const project = await Project.findOne({ _id: id, "members.user": userId });
  if (!project) {
    res.status(404).json({ message: "Project not found" });
    return;
  }

  const member = project.members.find((m) => String(m.user) === userId);
  res.locals.project = project;
  res.locals.role = member?.role;
  next();
}

// Allows the request only if the user has one of the given roles
export function requireRole(...roles: Role[]): RequestHandler {
  return (_req, res, next) => {
    if (!roles.includes(res.locals.role)) {
      res.status(403).json({ message: "You do not have permission to do this" });
      return;
    }
    next();
  };
}