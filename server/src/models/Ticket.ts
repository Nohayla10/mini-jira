import { Schema, model } from "mongoose";

export const TICKET_TYPES = ["STORY", "BUG", "TASK"] as const;
export const TICKET_STATUSES = ["TODO", "IN_PROGRESS", "DONE"] as const;
export const PRIORITIES = ["LOW", "MEDIUM", "HIGH", "HIGHEST"] as const;

const ticketSchema = new Schema(
  {
    project: { type: Schema.Types.ObjectId, ref: "Project", required: true },
    number: { type: Number, required: true },
    sprint: { type: Schema.Types.ObjectId, ref: "Sprint", default: null },
    title: { type: String, required: true, trim: true, minlength: 2, maxlength: 120 },
    description: { type: String, trim: true, maxlength: 2000, default: "" },
    type: { type: String, enum: TICKET_TYPES, default: "STORY" },
    status: { type: String, enum: TICKET_STATUSES, default: "TODO" },
    priority: { type: String, enum: PRIORITIES, default: "MEDIUM" },
    storyPoints: { type: Number, min: 0, max: 100, default: 0 },
    assignee: { type: Schema.Types.ObjectId, ref: "User", default: null },
    reporter: { type: Schema.Types.ObjectId, ref: "User", required: true },
    order: { type: Number, default: 0 },
    completedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

// Indexes from the data model document
ticketSchema.index({ project: 1, sprint: 1 });
ticketSchema.index({ assignee: 1 });
ticketSchema.index({ project: 1, number: 1 }, { unique: true });

export const Ticket = model("Ticket", ticketSchema);