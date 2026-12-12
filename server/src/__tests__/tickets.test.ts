import request from "supertest";
import mongoose from "mongoose";
import app from "../app";
import { User } from "../models/User";
import { Project } from "../models/Project";
import { Ticket } from "../models/Ticket";
import { auth, createProject, registerUser } from "./helpers";

const TEST_DB = process.env.MONGO_TEST_URI || "mongodb://mongo:27017/minijira_test";

beforeAll(async () => {
  await mongoose.connect(TEST_DB, { serverSelectionTimeoutMS: 5000 });
  await Promise.all([User.init(), Project.init(), Ticket.init()]);
}, 20000);

beforeEach(async () => {
  await Promise.all([User.deleteMany({}), Project.deleteMany({}), Ticket.deleteMany({})]);
});

afterAll(async () => {
  if (mongoose.connection.readyState === 1) {
    await mongoose.connection.dropDatabase();
  }
  await mongoose.disconnect();
});

// Alice is Product Owner, Bob is a Developer, Carol is not in the project
async function setup() {
  const alice = await registerUser("Alice", "alice@example.com");
  const bob = await registerUser("Bob", "bob@example.com");
  const carol = await registerUser("Carol", "carol@example.com");
  const projectId = await createProject(alice.token);
  await request(app)
    .post(`/api/projects/${projectId}/members`)
    .set(auth(alice.token))
    .send({ email: "bob@example.com" });
  return { alice, bob, carol, projectId };
}

const newTicket = (token: string, projectId: string, body: object = {}) =>
  request(app)
    .post(`/api/projects/${projectId}/tickets`)
    .set(auth(token))
    .send({ title: "Create an account", ...body });

describe("POST /api/projects/:id/tickets", () => {
  it("creates tickets with defaults and sequential numbers", async () => {
    const { alice, projectId } = await setup();

    const first = await newTicket(alice.token, projectId);
    const second = await newTicket(alice.token, projectId);

    expect(first.status).toBe(201);
    expect(first.body.ticket.number).toBe(1);
    expect(first.body.ticket.status).toBe("TODO");
    expect(first.body.ticket.type).toBe("STORY");
    expect(first.body.ticket.priority).toBe("MEDIUM");
    expect(first.body.ticket.reporter).toBe(alice.id);
    expect(second.body.ticket.number).toBe(2);
  });

  it("rejects an assignee who is not a project member", async () => {
    const { alice, carol, projectId } = await setup();

    const res = await newTicket(alice.token, projectId, { assignee: carol.id });

    expect(res.status).toBe(400);
  });

  it("rejects a title that is too short with 400", async () => {
    const { alice, projectId } = await setup();

    const res = await newTicket(alice.token, projectId, { title: "A" });

    expect(res.status).toBe(400);
  });

  it("returns 404 to a user who is not a member", async () => {
    const { carol, projectId } = await setup();

    const res = await newTicket(carol.token, projectId);

    expect(res.status).toBe(404);
  });
});

describe("GET /api/projects/:id/tickets", () => {
  it("lists tickets and filters by status", async () => {
    const { alice, projectId } = await setup();
    await newTicket(alice.token, projectId, { title: "First ticket" });
    const second = await newTicket(alice.token, projectId, { title: "Second ticket" });
    await request(app)
      .patch(`/api/tickets/${second.body.ticket.id}`)
      .set(auth(alice.token))
      .send({ status: "IN_PROGRESS" });

    const all = await request(app)
      .get(`/api/projects/${projectId}/tickets`)
      .set(auth(alice.token));
    const filtered = await request(app)
      .get(`/api/projects/${projectId}/tickets?status=IN_PROGRESS`)
      .set(auth(alice.token));

    expect(all.body.tickets).toHaveLength(2);
    expect(filtered.body.tickets).toHaveLength(1);
    expect(filtered.body.tickets[0].title).toBe("Second ticket");
  });
});

describe("PATCH /api/tickets/:id", () => {
  it("sets completedAt when moved to DONE and clears it otherwise", async () => {
    const { alice, projectId } = await setup();
    const created = await newTicket(alice.token, projectId);
    const ticketId = created.body.ticket.id;

    const done = await request(app)
      .patch(`/api/tickets/${ticketId}`)
      .set(auth(alice.token))
      .send({ status: "DONE" });
    const reopened = await request(app)
      .patch(`/api/tickets/${ticketId}`)
      .set(auth(alice.token))
      .send({ status: "TODO" });

    expect(done.status).toBe(200);
    expect(done.body.ticket.completedAt).not.toBeNull();
    expect(reopened.body.ticket.completedAt).toBeNull();
  });

  it("returns 404 to a user who is not a member of the project", async () => {
    const { alice, carol, projectId } = await setup();
    const created = await newTicket(alice.token, projectId);

    const res = await request(app)
      .patch(`/api/tickets/${created.body.ticket.id}`)
      .set(auth(carol.token))
      .send({ status: "DONE" });

    expect(res.status).toBe(404);
  });
});

describe("DELETE /api/tickets/:id", () => {
  it("returns 403 when a Developer tries to delete", async () => {
    const { alice, bob, projectId } = await setup();
    const created = await newTicket(alice.token, projectId);

    const res = await request(app)
      .delete(`/api/tickets/${created.body.ticket.id}`)
      .set(auth(bob.token));

    expect(res.status).toBe(403);
  });

  it("lets the Product Owner delete a ticket", async () => {
    const { alice, projectId } = await setup();
    const created = await newTicket(alice.token, projectId);

    const res = await request(app)
      .delete(`/api/tickets/${created.body.ticket.id}`)
      .set(auth(alice.token));
    const list = await request(app)
      .get(`/api/projects/${projectId}/tickets`)
      .set(auth(alice.token));

    expect(res.status).toBe(204);
    expect(list.body.tickets).toHaveLength(0);
  });
});