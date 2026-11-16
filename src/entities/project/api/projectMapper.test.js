import test from "node:test";
import assert from "node:assert/strict";
import { mapProjectResponse } from "./projectMapper.js";

test("project API records map to the project-card view model", () => {
  const project = mapProjectResponse({
    id: "c66c4e0e-9219-4eef-ad90-6934f3534dc5",
    name: "Voz",
    description: "Toma principal",
    created_at: "2026-11-08T19:00:00Z"
  });

  assert.equal(project.id, "c66c4e0e-9219-4eef-ad90-6934f3534dc5");
  assert.equal(project.name, "Voz");
  assert.equal(project.description, "Toma principal");
  assert.equal(project.files, 0);
  assert.equal(project.source, "Sin archivo");
});
