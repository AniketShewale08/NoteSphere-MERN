import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { startTestServer } from "./testServer.js";

const MISSING_ID = "0123456789abcdef01234567";

let server;
let request;
let userCount = 0;

before(async () => {
  server = await startTestServer();
  ({ request } = server);
});

after(() => server?.stop());

// Each test signs up its own user, so no test depends on another's notes.
const createUser = async () => {
  userCount += 1;
  const res = await request("POST", "/api/auth/createuser", {
    body: {
      name: "Note Tester",
      email: `notes-${userCount}@example.com`,
      password: "secret123",
    },
  });
  assert.equal(res.status, 201);
  return res.body.authenticate;
};

const addNote = async (token, fields = {}) => {
  const res = await request("POST", "/api/notes/addnotes", {
    token,
    body: { title: "Shopping", description: "Milk and bread", ...fields },
  });
  assert.equal(res.status, 201);
  return res.body.savedNote;
};

const getNote = (token, id) => request("GET", `/api/notes/getNote/${id}`, { token });
const updateNote = (token, id, body) =>
  request("PUT", `/api/notes/updatenote/${id}`, { token, body });
const deleteNote = (token, id) =>
  request("DELETE", `/api/notes/deletenote/${id}`, { token });
const listNotes = (token, query = "") =>
  request("GET", `/api/notes/fetchallnotes${query}`, { token });

test("a created note can be read back", async () => {
  const token = await createUser();
  const created = await addNote(token, { tag: "home" });

  const res = await getNote(token, created._id);
  assert.equal(res.status, 200);
  assert.equal(res.body.note.title, "Shopping");
  assert.equal(res.body.note.description, "Milk and bread");
  assert.equal(res.body.note.tag, "home");
});

test("a note created without a tag is tagged general", async () => {
  const token = await createUser();
  assert.equal((await addNote(token)).tag, "general");
  assert.equal((await addNote(token, { tag: "" })).tag, "general");
});

test("a note with a too short or too long field is not created", async () => {
  const token = await createUser();
  const valid = { title: "Title", description: "Description" };
  const invalid = [
    { title: "ab" },
    { title: "a".repeat(201) },
    { description: "abcd" },
    { description: "a".repeat(5001) },
  ];

  for (const fields of invalid) {
    const res = await request("POST", "/api/notes/addnotes", {
      token,
      body: { ...valid, ...fields },
    });
    assert.equal(res.status, 400);
    assert.equal(res.body.errors[0].path, Object.keys(fields)[0]);
  }
  assert.deepEqual((await listNotes(token)).body.notes, []);
});

test("editing a note changes only the fields that were sent", async () => {
  const token = await createUser();
  const { _id } = await addNote(token, { tag: "home" });

  assert.equal((await updateNote(token, _id, { title: "Groceries" })).status, 200);

  const { note } = (await getNote(token, _id)).body;
  assert.equal(note.title, "Groceries");
  assert.equal(note.description, "Milk and bread");
  assert.equal(note.tag, "home");
});

test("an invalid or empty edit is rejected and leaves the note alone", async () => {
  const token = await createUser();
  const { _id } = await addNote(token);

  assert.equal((await updateNote(token, _id, { title: "" })).status, 400);
  assert.equal((await updateNote(token, _id, {})).status, 400);
  assert.equal((await getNote(token, _id)).body.note.title, "Shopping");
});

test("a deleted note is gone", async () => {
  const token = await createUser();
  const { _id } = await addNote(token);

  assert.equal((await deleteNote(token, _id)).status, 200);
  assert.equal((await getNote(token, _id)).status, 404);
  assert.equal((await deleteNote(token, _id)).status, 404);
  assert.deepEqual((await listNotes(token)).body.notes, []);
});

test("another user's note cannot be listed, read, edited or deleted", async () => {
  const owner = await createUser();
  const stranger = await createUser();
  const { _id } = await addNote(owner);

  assert.deepEqual((await listNotes(stranger)).body.notes, []);
  assert.equal((await getNote(stranger, _id)).status, 404);
  assert.equal((await updateNote(stranger, _id, { title: "Hijacked" })).status, 404);
  assert.equal((await deleteNote(stranger, _id)).status, 404);

  const { note } = (await getNote(owner, _id)).body;
  assert.equal(note.title, "Shopping");
});

test("missing notes return 404 and malformed ids return 400", async () => {
  const token = await createUser();
  for (const [id, status] of [[MISSING_ID, 404], ["not-an-id", 400]]) {
    assert.equal((await getNote(token, id)).status, status);
    assert.equal((await updateNote(token, id, { title: "Title" })).status, status);
    assert.equal((await deleteNote(token, id)).status, status);
  }
});

test("notes are listed newest first, one page at a time", async () => {
  const token = await createUser();
  for (const title of ["Note 1", "Note 2", "Note 3"]) {
    await addNote(token, { title });
  }

  const first = (await listNotes(token, "?limit=2")).body;
  assert.deepEqual(first.notes.map((note) => note.title), ["Note 3", "Note 2"]);
  assert.equal(first.pagination.hasMore, true);

  const second = (
    await listNotes(token, `?limit=2&cursor=${first.pagination.nextCursor}`)
  ).body;
  assert.deepEqual(second.notes.map((note) => note.title), ["Note 1"]);
  assert.deepEqual(second.pagination, { nextCursor: null, hasMore: false, count: 1 });
});

test("every notes route requires signing in", async () => {
  const responses = await Promise.all([
    listNotes(),
    getNote(undefined, MISSING_ID),
    updateNote(undefined, MISSING_ID, { title: "Title" }),
    deleteNote(undefined, MISSING_ID),
    request("POST", "/api/notes/addnotes", {
      body: { title: "Title", description: "Description" },
    }),
  ]);
  assert.deepEqual(responses.map((res) => res.status), [401, 401, 401, 401, 401]);
});
