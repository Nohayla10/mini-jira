import request from "supertest";
import mongoose from "mongoose";
import app from "../app";
import { User } from "../models/User";
import { Project } from "../models/Project";
import { auth, createProject, registerUser } from "./helpers";

const TEST_DB = process.env.MONGO_TEST_URI || "mongodb://mongo:27017/minijira_test";

beforeAll(async () => {
  await mongoose.connect(TEST_DB, { serverSelectionTimeoutMS: 5000 });
  await Promise.all([User.init(), Project.init()]);
}, 20000);

beforeEach(async () => {
  await User.deleteMany({});
  await Project.deleteMany({});
});

afterAll(async () => {
  if (mongoose.connection.readyState === 1) {
    await mongoose.connection.dropDatabase();
  }
  await mongoose.disconnect();
});

describe("POST /api/projects/:id/members", () => {
  it("lets the Product Owner add a member as Developer by default", async () => {
    const alice = await registerUser("Alice", "alice@example.com");
    await registerUser("Bob", "bob@example.com");
    const projectId = await createProject(alice.token);

    const res = await request(app)
      .post(`/api/projects/${projectId}/members`)
      .set(auth(alice.token))
      .send({ email: "bob@example.com" });

    expect(res.status).toBe(201);
    expect(res.body.members).toHaveLength(2);
    const bob = res.body.members.find((m: any) => m.email === "bob@example.com");
    expect(bob.role).toBe("DEVELOPER");
  });

  it("returns 403 when a Developer tries to add a member", async () => {
    const alice = await registerUser("Alice", "alice@example.com");
    const bob = await registerUser("Bob", "bob@example.com");
    await registerUser("Carol", "carol@example.com");
    const projectId = await createProject(alice.token);
    await request(app)
      .post(`/api/projects/${projectId}/members`)
      .set(auth(alice.token))
      .send({ email: "bob@example.com" });

    const res = await request(app)
      .post(`/api/projects/${projectId}/members`)
      .set(auth(bob.token))
      .send({ email: "carol@example.com" });

    expect(res.status).toBe(403);
  });

  it("returns 404 for an email with no account", async () => {
    const alice = await registerUser("Alice", "alice@example.com");
    const projectId = await createProject(alice.token);

    const res = await request(app)
      .post(`/api/projects/${projectId}/members`)
      .set(auth(alice.token))
      .send({ email: "nobody@example.com" });

    expect(res.status).toBe(404);
  });

  it("returns 409 when the user is already a member", async () => {
    const alice = await registerUser("Alice", "alice@example.com");
    const projectId = await createProject(alice.token);

    const res = await request(app)
      .post(`/api/projects/${projectId}/members`)
      .set(auth(alice.token))
      .send({ email: "alice@example.com" });

    expect(res.status).toBe(409);
  });

  it("returns 404 to someone who is not a member of the project", async () => {
    const alice = await registerUser("Alice", "alice@example.com");
    const carol = await registerUser("Carol", "carol@example.com");
    const projectId = await createProject(alice.token);

    const res = await request(app)
      .post(`/api/projects/${projectId}/members`)
      .set(auth(carol.token))
      .send({ email: "alice@example.com" });

    expect(res.status).toBe(404);
  });
});

describe("PATCH /api/projects/:id/members/:userId", () => {
  it("lets the Product Owner change a member's role", async () => {
    const alice = await registerUser("Alice", "alice@example.com");
    const bob = await registerUser("Bob", "bob@example.com");
    const projectId = await createProject(alice.token);
    await request(app)
      .post(`/api/projects/${projectId}/members`)
      .set(auth(alice.token))
      .send({ email: "bob@example.com" });

    const res = await request(app)
      .patch(`/api/projects/${projectId}/members/${bob.id}`)
      .set(auth(alice.token))
      .send({ role: "SCRUM_MASTER" });

    expect(res.status).toBe(200);
    const updated = res.body.members.find((m: any) => m.id === bob.id);
    expect(updated.role).toBe("SCRUM_MASTER");
  });

  it("returns 403 when a Developer tries to change a role", async () => {
    const alice = await registerUser("Alice", "alice@example.com");
    const bob = await registerUser("Bob", "bob@example.com");
    const projectId = await createProject(alice.token);
    await request(app)
      .post(`/api/projects/${projectId}/members`)
      .set(auth(alice.token))
      .send({ email: "bob@example.com" });

    const res = await request(app)
      .patch(`/api/projects/${projectId}/members/${bob.id}`)
      .set(auth(bob.token))
      .send({ role: "PRODUCT_OWNER" });

    expect(res.status).toBe(403);
  });

  it("refuses to change the role of the project owner", async () => {
    const alice = await registerUser("Alice", "alice@example.com");
    const projectId = await createProject(alice.token);

    const res = await request(app)
      .patch(`/api/projects/${projectId}/members/${alice.id}`)
      .set(auth(alice.token))
      .send({ role: "DEVELOPER" });

    expect(res.status).toBe(400);
  });

  it("rejects an invalid role with 400", async () => {
    const alice = await registerUser("Alice", "alice@example.com");
    const bob = await registerUser("Bob", "bob@example.com");
    const projectId = await createProject(alice.token);
    await request(app)
      .post(`/api/projects/${projectId}/members`)
      .set(auth(alice.token))
      .send({ email: "bob@example.com" });

    const res = await request(app)
      .patch(`/api/projects/${projectId}/members/${bob.id}`)
      .set(auth(alice.token))
      .send({ role: "BOSS" });

    expect(res.status).toBe(400);
  });
});