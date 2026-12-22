import React, { useContext, useEffect, useState } from "react";
import noteContext from "../../context/notes/noteContext";
import Notesitems from "./Notesitems";
import AddNote from "./AddNotes";
import { useNavigate } from "react-router-dom";
import NoteView from "./NoteView";
import BackToTop from "../common/BackToTop";
import "./Notes.css";

// Below this many rendered notes, the floating "back to top" button is hidden
// on tablet-and-up (see .back-to-top-narrow-only). Matches the backend's page
// size, so a list that fits in one page doesn't get a scroll affordance it
// doesn't need on a wide, multi-column grid.
const BACK_TO_TOP_MIN_NOTES = 20;

// How long typing has to pause before the search is sent to the server.
const SEARCH_DEBOUNCE_MS = 300;

const Notes = () => {
  const context = useContext(noteContext);
  const { notes, getNotes, getNotesPage, hasMore, isLoadingMore, isLoadingNotes } =
    context;
  const navigate = useNavigate();

  const [search, setSearch] = useState("");
  // The search last sent to the server; follows `search` once typing pauses.
  const [submittedSearch, setSubmittedSearch] = useState("");
  const [loadFailed, setLoadFailed] = useState(false);
  // Tracks the initial fetch only, so the empty-state message doesn't flash
  // before getNotes() has a chance to resolve.
  const [isInitialLoading, setIsInitialLoading] = useState(true);

  const handleSearch = (e) => {
    setSearch(e.target.value);
  }

  const searchTerm = search.trim();
  const isSearching = searchTerm !== submittedSearch || isLoadingNotes;

  // The server does the real search across every note. Filtering what is already loaded
  // gives instant feedback while typing, and hides a note added or edited during a search
  // when it doesn't match.
  const filteredNotes = notes.filter((note) => {
    const term = searchTerm.toLowerCase();
    return (
      note.title.toLowerCase().includes(term) ||
      note.tag.toLowerCase().includes(term)
    );
  });

  useEffect(() => {
    const timer = setTimeout(
      () => setSubmittedSearch(searchTerm),
      SEARCH_DEBOUNCE_MS
    );
    return () => clearTimeout(timer);
  }, [searchTerm]);

  useEffect(() => {
    if (!localStorage.getItem("token")) {
      navigate("/login");
      return;
    }
    // Set once a newer search replaces this one, so its failure isn't reported.
    let superseded = false;
    setLoadFailed(false);
    getNotes(submittedSearch)
      .catch((err) => {
        // Only bounce to login when the token is actually invalid/expired,
        // not on a transient network error.
        if (err.message === "Unauthorized") {
          navigate("/login");
        } else {
          console.error("Error fetching notes:", err.message);
          if (!superseded) {
            setLoadFailed(true);
          }
        }
      })
      .finally(() => {
        setIsInitialLoading(false);
      });
    return () => {
      superseded = true;
    };
  }, [getNotes, navigate, submittedSearch]);

  return (
    <div className="container">
      <div className="row">
        <div className="col-lg-6 col-md-6 col-12">
          <AddNote />
        </div>
        <div className="col-lg-6 col-md-6 col-12" id="specific-note">
          <NoteView />
        </div>

        <div className="viewNotes">
          <h2 className="text-center" style={{fontWeight: "bold"}}>View Notes</h2>
          <div className="search-container">
            <label htmlFor="search" className="text-center">
              Search Notes by Title or Tag
            </label>
            <div className="input-with-icon">
              <i className="fas fa-search search-icon"></i>
              <input
                type="text"
                className="form-control"
                id="search"
                name="search"
                placeholder="Type a note title or tag to search..."
                onChange={handleSearch}
                maxLength={200}
              />
            </div>
          </div>
          {loadFailed && (
            <p className="text-center" role="alert">
              {submittedSearch
                ? "Search couldn't check all your notes. Please try again in a moment."
                : "Your notes couldn't be loaded. Please try again in a moment."}
            </p>
          )}
          <div
            className={`note-grid ${filteredNotes && filteredNotes.length === 0 ? 'no-notes' : ''}`}
          >
            {isInitialLoading ? (
              <div className="empty-notes-message">Loading notes...</div>
            ) : filteredNotes && filteredNotes.length > 0 ? (
              filteredNotes.map((note) => (
                <div className="note-item" key={note._id}>
                  <Notesitems note={note} />
                </div>
              ))
            ) : isSearching ? (
              <div className="empty-notes-message">Searching your notes...</div>
            ) : loadFailed ? null : searchTerm ? (
              // A zero-match search reads very differently from a genuinely empty
              // account — say so.
              <div className="empty-notes-message">
                {`No notes match "${searchTerm}".`}
              </div>
            ) : (
              <div className="empty-notes-message">
                No notes are available. Add some to get started!
              </div>
            )}
          </div>
          <div className="notes-actions">
            {hasMore && (
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => getNotesPage()}
                disabled={isLoadingMore || isSearching}
              >
                {isLoadingMore ? "Loading..." : "Load More"}
              </button>
            )}
            <BackToTop
              hideOnWideScreens={filteredNotes.length < BACK_TO_TOP_MIN_NOTES}
            />
          </div>
        </div>
      </div>
    </div>
  );
};

export default Notes;
