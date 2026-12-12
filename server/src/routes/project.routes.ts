import { Router } from "express";
import { addMember, changeRole } from "../controllers/member.controller";
import { createProject, getProject, listProjects } from "../controllers/project.controller";
import { createTicket, listTickets } from "../controllers/ticket.controller";
import { requireAuth } from "../middleware/auth";
import { loadProject, requireRole } from "../middleware/projectAccess";
import { asyncHandler } from "../utils/asyncHandler";

const router = Router();

router.use(requireAuth);

router.post("/", asyncHandler(createProject));
router.get("/", asyncHandler(listProjects));
router.get("/:id", asyncHandler(getProject));

// Members and roles: Product Owner only
router.post("/:id/members", asyncHandler(loadProject), requireRole("PRODUCT_OWNER"), asyncHandler(addMember));
router.patch("/:id/members/:userId", asyncHandler(loadProject), requireRole("PRODUCT_OWNER"), asyncHandler(changeRole));

// Tickets of a project: any member
router.get("/:id/tickets", asyncHandler(loadProject), asyncHandler(listTickets));
router.post("/:id/tickets", asyncHandler(loadProject), asyncHandler(createTicket));

export default router;