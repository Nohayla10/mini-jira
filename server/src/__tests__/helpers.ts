import request from "supertest";
import app from "../app";

export async function registerUser(name: string, email: string) {
  const res = await request(app)
    .post("/api/auth/register")
    .send({ name, email, password: "password123" });
  return { token: res.body.token as string, id: res.body.user.id as string };
}

export const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

export async function createProject(token: string, name = "Test project") {
  const res = await request(app).post("/api/projects").set(auth(token)).send({ name });
  return res.body.project.id as string;
}