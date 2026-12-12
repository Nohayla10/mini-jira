import { Request, Response } from "express";
import { isValidObjectId } from "mongoose";
import { z } from "zod";
import { Project } from "../models/Project";
import { PRIORITIES, TICKET_STATUSES, TICKET_TYPES, Ticket } from "../models/Ticket";

const objectId = z.string().regex(/^[0-9a-fA-F]{24}$/, "Invalid id");

const createTicketSchema = z.object({
  title: z.string().trim().min(2, "Title must be at least 2 characters").max(120),
  description: z.string().trim().max(2000).optional().default(""),
  type: z.enum(TICKET_TYPES).optional().default("STORY"),
  priority: z.enum(PRIORITIES).optional().default("MEDIUM"),
  storyPoints: z.number().int().min(0).max(100).optional().default(0),
  assignee: objectId.nullable().optional(),
});

const updateTicketSchema = z
  .object({
    title: z.string().trim().min(2).max(120),
    description: z.string().trim().max(2000),
    type: z.enum(TICKET_TYPES),
    status: z.enum(TICKET_STATUSES),
    priority: z.enum(PRIORITIES),
    storyPoints: z.number().int().min(0).max(100),
    assignee: objectId.nullable(),
    order: z.number().int().min(0),
  })
  .partial()
  .refine((data) => Object.keys(data).length > 0, { message: "At least one field is required" });

function validationError(res: Response, error: z.ZodError) {
  res.status(400).json({
    message: "Validation failed",
    errors: error.issues.map((issue) => ({
      field: issue.path.join("."),
      message: issue.message,
    })),
  });
}

function toTicket(t: any) {
  return {
    id: t.id,
    number: t.number,
    project: String(t.project),
    sprint: t.sprint ? String(t.sprint) : null,
    title: t.title,
    description: t.description,
    type: t.type,
    status: t.status,
    priority: t.priority,
    storyPoints: t.storyPoints,
    assignee: t.assignee ? String(t.assignee) : null,
    reporter: String(t.reporter),
    order: t.order,
    completedAt: t.completedAt ?? null,
    createdAt: t.createdAt,
    updatedAt: t.updatedAt,
  };
}

const isMember = (project: any, userId: string) =>
  project.members.some((m: any) => String(m.user) === userId);

// Finds a ticket and checks that the user belongs to its project
async function findTicketForUser(ticketId: string, userId: string) {
  if (!isValidObjectId(ticketId)) return null;

  const ticket = await Ticket.findById(ticketId);
  if (!ticket) return null;

  const project = await Project.findOne({ _id: ticket.project, "members.user": userId });
  if (!project) return null;

  const role = project.members.find((m) => String(m.user) === userId)?.role;
  return { ticket, project, role };
}

export async function createTicket(req: Request, res: Response): Promise<void> {
  const parsed = createTicketSchema.safeParse(req.body);
  if (!parsed.success) return validationError(res, parsed.error);

  const project = res.locals.project;
  const userId: string = res.locals.userId;
  const { assignee, ...data } = parsed.data;

  if (assignee && !isMember(project, assignee)) {
    res.status(400).json({ message: "The assignee must be a member of the project" });
    return;
  }

  // Atomic increment, so two simultaneous requests never get the same number
  const updated = await Project.findByIdAndUpdate(
    project._id,
    { $inc: { ticketCounter: 1 } },
    { new: true }
  );
  const number = updated!.ticketCounter;

  const ticket = await Ticket.create({
    ...data,
    project: project._id,
    number,
    assignee: assignee ?? null,
    reporter: userId,
    order: number,
  });

  res.status(201).json({ ticket: toTicket(ticket) });
}

export async function listTickets(req: Request, res: Response): Promise<void> {
  const project = res.locals.project;
  const { status, assignee, sprint } = req.query;

  const filter: Record<string, unknown> = { project: project._id };

  if (typeof status === "string") {
    if (!(TICKET_STATUSES as readonly string[]).includes(status)) {
      res.status(400).json({ message: "Invalid status filter" });
      return;
    }
    filter.status = status;
  }

  if (typeof assignee === "string") {
    if (!isValidObjectId(assignee)) {
      res.status(400).json({ message: "Invalid assignee filter" });
      return;
    }
    filter.assignee = assignee;
  }

  // ?sprint=none returns the backlog (tickets outside any sprint)
  if (sprint === "none") filter.sprint = null;

  const tickets = await Ticket.find(filter).sort({ order: 1 });
  res.json({ tickets: tickets.map(toTicket) });
}

export async function updateTicket(req: Request, res: Response): Promise<void> {
  const userId: string = res.locals.userId;

    const found = await findTicketForUser(String(req.params.id), userId);
  if (!found) {
    res.status(404).json({ message: "Ticket not found" });
    return;
  }

  const parsed = updateTicketSchema.safeParse(req.body);
  if (!parsed.success) return validationError(res, parsed.error);

  const { ticket, project } = found;
  const data = parsed.data;

  if (data.assignee && !isMember(project, data.assignee)) {
    res.status(400).json({ message: "The assignee must be a member of the project" });
    return;
  }

  ticket.set(data);

  // completedAt feeds the burndown chart later
  if (data.status) {
    ticket.completedAt = data.status === "DONE" ? new Date() : null;
  }

  await ticket.save();
  res.json({ ticket: toTicket(ticket) });
}

export async function deleteTicket(req: Request, res: Response): Promise<void> {
  const userId: string = res.locals.userId;

    const found = await findTicketForUser(String(req.params.id), userId);
  if (!found) {
    res.status(404).json({ message: "Ticket not found" });
    return;
  }

  if (found.role !== "PRODUCT_OWNER" && found.role !== "SCRUM_MASTER") {
    res.status(403).json({ message: "Only a Product Owner or Scrum Master can delete tickets" });
    return;
  }

  await found.ticket.deleteOne();
  res.status(204).send();
}