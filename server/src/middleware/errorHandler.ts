import { NextFunction, Request, Response } from "express";

export function notFound(_req: Request, res: Response) {
  res.status(404).json({ message: "Route not found" });
}

export function errorHandler(
  err: any,
  _req: Request,
  res: Response,
  _next: NextFunction
) {
  // Duplicate key (unique index) in MongoDB
  if (err?.code === 11000) {
    res.status(409).json({ message: "Resource already exists" });
    return;
  }

  console.error(err);
  res.status(500).json({ message: "Internal server error" });
}