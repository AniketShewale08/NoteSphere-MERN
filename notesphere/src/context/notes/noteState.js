import { useState, useCallback, useRef } from "react";
import NoteContext from "./noteContext";
import API_URL from "../../config";

const NoteState = (props) => {
  const host = API_URL;

  const [notes, setNotes] = useState([]);
  const [oneNote, setOneNote] = useState(null);
  const [nextCursor, setNextCursor] = useState(null);
  const [hasMore, setHasMore] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  // True while page 1 of a list or search is in flight.
  const [isLoadingNotes, setIsLoadingNotes] = useState(false);
  // The search that `notes` and `nextCursor` belong to, so Load More continues the same one.
  const [activeSearch, setActiveSearch] = useState("");
  // Bumped by every page-1 request. A response from an older list or search is dropped, so
  // slow replies can't overwrite newer results.
  const latestListId = useRef(0);

  // Drop everything held for the current user. This state outlives a logout (NoteState
  // wraps the whole app), so it must be cleared before someone else uses the same tab.
  const clearNotes = () => {
    setNotes([]);
    setOneNote(null);
    setNextCursor(null);
    setHasMore(false);
  };

  // Fetch one page of notes. Without a cursor this is "page 1" — it replaces
  // the notes array and resets pagination state. With a cursor it appends.
  // `search` limits the page to notes whose title or tag contains it.
  // Memoized (deps: [host] only) so getNotes/getNotesPage below can safely depend on it
  // without picking up a new function identity on every render.
  const fetchNotesPage = useCallback(
    async (cursor, search) => {
      const listId = cursor ? latestListId.current : ++latestListId.current;
      const url = new URL(`${host}/api/notes/fetchallnotes`);
      if (cursor) {
        url.searchParams.set("cursor", cursor);
      }
      if (search) {
        url.searchParams.set("search", search);
      }

      const token = localStorage.getItem("token");
      const response = await fetch(url, {
        method: "GET",
        headers: {
          "Content-Type": "application/json",
          "auth-token": token,
        },
      });
      // The user logged out (or switched accounts) while this was in flight.
      if (localStorage.getItem("token") !== token) {
        return;
      }
      // An invalid/expired token must bubble up so the caller can redirect to login.
      if (response.status === 401) {
        localStorage.removeItem("token");
        throw new Error("Unauthorized");
      }
      if (!response.ok) {
        throw new Error("Failed to fetch notes");
      }
      const json = await response.json();
      if (listId !== latestListId.current) {
        return;
      }

      setNotes((prevNotes) =>
        cursor ? [...prevNotes, ...json.notes] : json.notes
      );
      setNextCursor(json.pagination.nextCursor);
      setHasMore(json.pagination.hasMore);
      setActiveSearch(search);
    },
    [host]
  );

  // get all notes, or those matching `search` (page 1) — resets the notes array and pagination state.
  // Memoized so its identity is stable — otherwise a consumer's useEffect that depends on
  // getNotes would re-run on every render (setNotes -> re-render -> new getNotes -> ...),
  // causing an infinite re-fetch loop.
  const getNotes = useCallback(
    async (search = "") => {
      setIsLoadingNotes(true);
      const request = fetchNotesPage(undefined, search);
      const listId = latestListId.current;
      try {
        await request;
      } finally {
        // A newer page-1 request is still loading if this one was superseded.
        if (listId === latestListId.current) {
          setIsLoadingNotes(false);
        }
      }
    },
    [fetchNotesPage]
  );

  // Fetch one page of notes starting after `cursor` and append it to the existing list.
  // Guarded against duplicate concurrent calls, calls made once there's no more data, and
  // calls made while page 1 is being replaced (the cursor would belong to the old list).
  const getNotesPage = useCallback(
    async (cursor = nextCursor) => {
      if (isLoadingNotes || isLoadingMore || !hasMore || !cursor) {
        return;
      }

      setIsLoadingMore(true);
      try {
        await fetchNotesPage(cursor, activeSearch);
      } catch (error) {
        console.error("Error fetching more notes:", error.message);
      } finally {
        setIsLoadingMore(false);
      }
    },
    [fetchNotesPage, isLoadingNotes, isLoadingMore, hasMore, nextCursor, activeSearch]
  );

  // Shared by every note-mutating call below: on a 401 the token is dead, so clear it and
  // throw a recognizable error the caller can catch to redirect to /login — the same
  // contract fetchNotesPage above already uses for the initial notes fetch.
  const throwIfUnauthorized = (response) => {
    if (response.status === 401) {
      localStorage.removeItem("token");
      throw new Error("Unauthorized");
    }
  };

  // Add a note — returns true on success, false on failure so callers can gate feedback.
  // Throws "Unauthorized" (rather than returning false) on an expired/invalid session, so
  // the caller can redirect to login instead of showing a generic "failed to add" message.
  const addNote = async (title, description, tag) => {
    try {
      const response = await fetch(`${host}/api/notes/addnotes`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "auth-token": localStorage.getItem("token"),
        },
        body: JSON.stringify({ title, description, tag }),
      });
      throwIfUnauthorized(response);
      if (!response.ok) {
        throw new Error("Failed to add a note");
      }
      const json = await response.json();
      // Prepend, not append — the API serves notes newest-first, so a freshly added
      // note belongs at the top of the list, not the bottom.
      setNotes((prevNotes) => [json.savedNote, ...prevNotes]);
      return true;
    } catch (error) {
      if (error.message === "Unauthorized") {
        throw error;
      }
      console.error("Error adding note:", error.message);
      return false;
    }
  };

  // Delete a note — optimistic update with rollback; returns true on success.
  // Uses the functional setState form throughout (never reads the `notes` closure directly)
  // so a rapid double-delete or a concurrent add/edit can't be discarded by a stale snapshot.
  const deleteNote = async (id) => {
    let removedNote;
    let removedIndex;
    setNotes((prevNotes) => {
      removedIndex = prevNotes.findIndex((note) => note._id === id);
      removedNote = prevNotes[removedIndex];
      return prevNotes.filter((note) => note._id !== id);
    });

    try {
      const response = await fetch(`${host}/api/notes/deletenote/${id}`, {
        method: "DELETE",
        headers: {
          "Content-Type": "application/json",
          "auth-token": localStorage.getItem("token"),
        },
      });
      throwIfUnauthorized(response);
      if (!response.ok) {
        throw new Error("Failed to delete the note");
      }
      return true;
    } catch (error) {
      if (error.message === "Unauthorized") {
        throw error;
      }
      console.error("Error deleting note:", error.message);
      // Roll back with a functional update, re-inserting at the original position, instead
      // of restoring a stale full-array snapshot that could discard other concurrent changes.
      if (removedNote) {
        setNotes((prevNotes) => {
          const next = [...prevNotes];
          next.splice(Math.min(removedIndex, next.length), 0, removedNote);
          return next;
        });
      }
      return false;
    }
  };

  // Edit a note — only updates local state after the server confirms; returns the saved note
  // on success (the server may normalize fields, e.g. a blank tag), false on failure.
  const editNote = async (id, title, description, tag) => {
    try {
      const response = await fetch(`${host}/api/notes/updatenote/${id}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          "auth-token": localStorage.getItem("token"),
        },
        body: JSON.stringify({ title, description, tag }),
      });
      throwIfUnauthorized(response);
      if (!response.ok) {
        throw new Error("Failed to update the note");
      }
      const json = await response.json();

      setNotes((prevNotes) =>
        prevNotes.map((note) => (note._id === id ? json.note : note))
      );
      return json.note;
    } catch (error) {
      if (error.message === "Unauthorized") {
        throw error;
      }
      console.error("Error updating note:", error.message);
      return false;
    }
  };

  // get a specific note
  const getOneNote = async (id) => {
    try {
      const token = localStorage.getItem("token");
      const response = await fetch(`${host}/api/notes/getNote/${id}`, {
        method: "GET",
        headers: {
          "Content-Type": "application/json",
          "auth-token": token,
        },
      });

      // The user logged out (or switched accounts) while this was in flight.
      if (localStorage.getItem("token") !== token) {
        return;
      }
      throwIfUnauthorized(response);
      if (!response.ok) {
        throw new Error("Failed to get a note");
      }
      const json = await response.json();
      setOneNote(json.note);
    } catch (error) {
      if (error.message === "Unauthorized") {
        throw error;
      }
      console.error("Error getting note:", error.message);
    }
  };

  return (
    <NoteContext.Provider
      value={{
        notes,
        oneNote,
        setNotes,
        addNote,
        deleteNote,
        editNote,
        getNotes,
        getNotesPage,
        hasMore,
        isLoadingMore,
        isLoadingNotes,
        getOneNote,
        setOneNote,
        clearNotes,
      }}
    >
      {props.children}
    </NoteContext.Provider>
  );
};

export default NoteState;
