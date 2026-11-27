import { useState } from "react";
import { useNavigate } from "react-router-dom";
import api from "../services/api";

function Login() {
  const navigate = useNavigate();

  const [loginType, setLoginType] = useState("Company");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleLogin = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      const response = await api.post("/auth/login", {
        username,
        password,
      });

      const user = response.data.user;

      const allowedRoles = {
        Company: ["Admin"],
        Client: ["Client"],
        Adjuster: ["Adjuster"],
        Payment: ["Payment"],
        Claims: ["Claims"],
      };

      if (!allowedRoles[loginType]?.includes(user.role)) {
        setError(`This account is not authorized for ${loginType} Login.`);
        return;
      }

      sessionStorage.setItem("access_token", response.data.access_token);
      sessionStorage.setItem("user", JSON.stringify(user));

      navigate(
        loginType === "Claims"
          ? "/claims"
          : user.role === "Client"
            ? "/client"
            : "/",
        { replace: true }
      );
    } catch (err) {
      setError(
        err.response?.data?.error ||
        "Login failed. Please check your connection."
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-page">
      <form className="login-card" onSubmit={handleLogin}>
        <div className="login-brand">
          <h1>
            Harbor<span>Point</span>
          </h1>
          <p>Claims Operations Hub</p>
        </div>

        <div className="login-accent-line" />

        <h2>Sign In</h2>
        <p className="login-description">
          Welcome back. Sign in to your account.
        </p>

        <label className="login-section-label">Select Account Type</label>

        <div className="login-role-grid">
          {["Company", "Client", "Adjuster", "Payment", "Claims"].map((type) => (
            <button
              key={type}
              type="button"
              className={`login-role-button ${
                loginType === type ? "active" : ""
              }`}
              onClick={() => {
                setLoginType(type);
                setError("");
              }}
            >
              {type} Login
            </button>
          ))}
        </div>

        {error && <div className="login-error">{error}</div>}

        <label className="login-section-label" htmlFor="login-username">
          Username
        </label>
        <input
          id="login-username"
          className="login-input"
          type="text"
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          placeholder="Enter your username"
          autoComplete="username"
          required
        />

        <label className="login-section-label" htmlFor="login-password">
          Password
        </label>
        <input
          id="login-password"
          className="login-input"
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="Enter your password"
          autoComplete="current-password"
          required
        />

        <button
          type="submit"
          className="login-submit"
          disabled={loading}
        >
          {loading ? "Signing in..." : `Sign In as ${loginType}`}
        </button>

        <div className="login-footer">
          <span>SECURE ACCESS</span>
          <span>HarborPoint Insurance</span>
        </div>
      </form>
    </div>
  );
}

export default Login;
