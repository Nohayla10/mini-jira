import request from "supertest";
import mongoose from "mongoose";
import app from "../app";
import { User } from "../models/User";
import { Project } from "../models/Project";

const TEST_DB = process.env.MONGO_TEST_URI || "mongodb://mongo:27017/minijira_test";

async function registerUser(name: string, email: string) {
  const res = await request(app)
    .post("/api/auth/register")
    .send({ name, email, password: "password123" });
  return { token: res.body.token as string, id: res.body.user.id as string };
}

const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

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

describe("POST /api/projects", () => {
  it("creates a project and makes the creator Product Owner", async () => {
    const alice = await registerUser("Alice", "alice@example.com");

    const res = await request(app)
      .post("/api/projects")
      .set(auth(alice.token))
      .send({ name: "E-commerce Website", description: "Storefront redesign" });

    expect(res.status).toBe(201);
    expect(res.body.project.name).toBe("E-commerce Website");
    expect(res.body.project.myRole).toBe("PRODUCT_OWNER");
    expect(res.body.project.members).toHaveLength(1);
    expect(res.body.project.members[0].id).toBe(alice.id);
  });

  it("rejects a name that is too short with 400", async () => {
    const alice = await registerUser("Alice", "alice@example.com");

    const res = await request(app)
      .post("/api/projects")
      .set(auth(alice.token))
      .send({ name: "A" });

    expect(res.status).toBe(400);
  });

  it("returns 401 without a token", async () => {
    const res = await request(app).post("/api/projects").send({ name: "No auth" });
    expect(res.status).toBe(401);
  });
});

describe("GET /api/projects", () => {
  it("lists only the projects of the current user", async () => {
    const alice = await registerUser("Alice", "alice@example.com");
    const bob = await registerUser("Bob", "bob@example.com");

    await request(app).post("/api/projects").set(auth(alice.token)).send({ name: "Alice project" });
    await request(app).post("/api/projects").set(auth(bob.token)).send({ name: "Bob project" });

    const res = await request(app).get("/api/projects").set(auth(alice.token));

    expect(res.status).toBe(200);
    expect(res.body.projects).toHaveLength(1);
    expect(res.body.projects[0].name).toBe("Alice project");
  });

  it("returns 401 without a token", async () => {
    const res = await request(app).get("/api/projects");
    expect(res.status).toBe(401);
  });
});

describe("GET /api/projects/:id", () => {
  it("returns the project to a member", async () => {
    const alice = await registerUser("Alice", "alice@example.com");
    const created = await request(app)
      .post("/api/projects")
      .set(auth(alice.token))
      .send({ name: "Alice project" });

    const res = await request(app)
      .get(`/api/projects/${created.body.project.id}`)
      .set(auth(alice.token));

    expect(res.status).toBe(200);
    expect(res.body.project.name).toBe("Alice project");
  });

  it("returns 404 to a user who is not a member", async () => {
    const alice = await registerUser("Alice", "alice@example.com");
    const bob = await registerUser("Bob", "bob@example.com");
    const created = await request(app)
      .post("/api/projects")
      .set(auth(alice.token))
      .send({ name: "Alice project" });

    const res = await request(app)
      .get(`/api/projects/${created.body.project.id}`)
      .set(auth(bob.token));

    expect(res.status).toBe(404);
  });

  it("returns 400 for an invalid id", async () => {
    const alice = await registerUser("Alice", "alice@example.com");

    const res = await request(app).get("/api/projects/abc").set(auth(alice.token));

    expect(res.status).toBe(400);
  });
});