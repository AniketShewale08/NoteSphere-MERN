import React, { useContext, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { FaEye, FaEyeSlash } from "react-icons/fa";
import alertContext from "../../context/alert/alertContext";
import noteContext from "../../context/notes/noteContext";
import API_URL from "../../config";
import "./Login.css";

const Login = () => {
  const [credentials, setCredentials] = useState({ email: "", password: "" });
  const [loading, setLoading] = useState(false); // Loading state
  const [errorMessage, setErrorMessage] = useState(""); // Error message state
  const [showPassword, setShowPassword] = useState(false);
  const navigate = useNavigate();
  const context = useContext(alertContext);
  const { showAlert } = context;
  const { clearNotes } = useContext(noteContext);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMessage(""); // Clear previous error messages
    setLoading(true); // Start loading

    try {
      const response = await fetch(`${API_URL}/api/auth/login`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          email: credentials.email,
          password: credentials.password,
        }),
      });

      const json = await response.json();
      setLoading(false); // Stop loading

      if (json.success) {
        // Logout already clears these, but a session can also end by expiring or by
        // deleting the account — never carry a previous user's notes into this one.
        clearNotes();
        localStorage.setItem("token", json.authenticate);
        // Cached for the navbar avatar (initials + deterministic color) so it
        // doesn't need its own API call on every page load. Kept in sync by
        // Profile.js whenever the name is edited.
        localStorage.setItem("userName", json.name || "");
        localStorage.setItem("userEmail", credentials.email);
        // Cached for the soft email-verification reminder banner (Navbar reads this
        // to decide whether to show it) — avoids an extra API call on every page load.
        localStorage.setItem("isVerified", json.isVerified ? "true" : "false");
        showAlert("Login Successfully", "success");
        navigate("/");
      } else if (response.status === 429) {
        // Rate-limited — a different situation from a wrong password, and showing the
        // wrong message here just encourages more retries (or an unnecessary reset).
        setErrorMessage(
          json.error || "Too many attempts. Please try again in a few minutes."
        );
      } else {
        setErrorMessage("Invalid credentials, please try again.");
      }
    } catch (error) {
      setLoading(false); // Stop loading
      setErrorMessage("Something went wrong, please try again later.");
    }
  };

  const onChange = (e) => {
    setCredentials({ ...credentials, [e.target.name]: e.target.value });
  };

  return (
    <div className="login-container d-flex align-items-center">
      <div className="login-form">
        <h2>Login</h2>
        {/* Display error message if any */}
        {errorMessage && (
          <div className="alert-danger" role="alert">
            {errorMessage}
          </div>
        )}
        <form onSubmit={handleSubmit}>
          <div className="mb-1">
            <label htmlFor="email" className="form-label">
              Email address
            </label>
            <input
              type="email"
              className="form-control"
              id="email"
              name="email"
              onChange={onChange}
              value={credentials.email}
              required
              autoFocus
            />
          </div>
          <div className="mb-1">
            <label htmlFor="password" className="form-label mt-1">
              Password
            </label>
            <div className="password-field">
              <input
                type={showPassword ? "text" : "password"}
                className="form-control"
                id="password"
                name="password"
                onChange={onChange}
                value={credentials.password}
                required
              />
              <button
                type="button"
                className="password-toggle-btn"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                aria-pressed={showPassword}
              >
                {showPassword ? <FaEyeSlash /> : <FaEye />}
              </button>
            </div>
          </div>
          <button
            type="submit"
            className="btn btn-primary w-100 mt-3"
            disabled={loading}
          >
            {loading ? "Logging In..." : "Submit"}
          </button>
        </form>
        <p className="mt-1 text-center">
          <Link to="/forgot-password">Forgot password?</Link>
        </p>
        <p className="mt-1 text-center">
          Don’t have an account? <Link to="/signup">Sign up here</Link>
        </p>
      </div>
    </div>
  );
};

export default Login;
