import { Schema, model } from "mongoose";

export const ROLES = ["PRODUCT_OWNER", "SCRUM_MASTER", "DEVELOPER"] as const;
export type Role = (typeof ROLES)[number];

const memberSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: "User", required: true },
    role: { type: String, enum: ROLES, required: true },
  },
  { _id: false }
);

const projectSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 80 },
    description: { type: String, trim: true, maxlength: 500, default: "" },
    owner: { type: Schema.Types.ObjectId, ref: "User", required: true },
    members: { type: [memberSchema], default: [] },
    ticketCounter: { type: Number, default: 0 },
  },
  { timestamps: true }
);

// Fast lookup of "all projects where this user is a member"
projectSchema.index({ "members.user": 1 });

export const Project = model("Project", projectSchema);