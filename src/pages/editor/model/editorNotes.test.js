import assert from "node:assert/strict";
import test from "node:test";
import { resolveEditorNotes } from "./editorNotes.js";

test("real projects start empty and use only supplied analysis notes", () => {
  const backendNotes = [{ id: "backend-note" }];
  assert.deepEqual(resolveEditorNotes({ isDemoProject: false }), []);
  assert.deepEqual(
    resolveEditorNotes({ isDemoProject: false, analysisNotes: [] }),
    []
  );
  assert.equal(
    resolveEditorNotes({ isDemoProject: false, demoNotes: [{ id: "fake" }], analysisNotes: backendNotes }),
    backendNotes
  );
});

test("demo projects retain their provided demonstration notes", () => {
  const demoNotes = [{ id: "demo-note" }];
  assert.equal(resolveEditorNotes({ isDemoProject: true, demoNotes }), demoNotes);
});
