import { Router } from "express";
import { deleteTicket, updateTicket } from "../controllers/ticket.controller";
import { requireAuth } from "../middleware/auth";
import { asyncHandler } from "../utils/asyncHandler";

const router = Router();

router.use(requireAuth);

router.patch("/:id", asyncHandler(updateTicket));
router.delete("/:id", asyncHandler(deleteTicket));

export default router;