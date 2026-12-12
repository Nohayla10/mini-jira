import { Router } from "express";
import { createProject, getProject, listProjects } from "../controllers/project.controller";
import { requireAuth } from "../middleware/auth";
import { asyncHandler } from "../utils/asyncHandler";

const router = Router();

// Every project route requires authentication
router.use(requireAuth);

router.post("/", asyncHandler(createProject));
router.get("/", asyncHandler(listProjects));
router.get("/:id", asyncHandler(getProject));

export default router;