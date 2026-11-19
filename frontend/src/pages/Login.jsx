
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import api from "../services/api";

function Login() {
  const navigate = useNavigate();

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

      sessionStorage.setItem(
        "access_token",
        response.data.access_token
      );

      sessionStorage.setItem(
        "user",
        JSON.stringify(response.data.user)
      );

      navigate("/", { replace: true });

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
    <div style={styles.container}>
      <form onSubmit={handleLogin} style={styles.card}>
        <h1 style={styles.title}>HarborPoint</h1>

        <p style={styles.subtitle}>
          Claims Operations Hub
        </p>

        <h2 style={styles.heading}>Sign In</h2>

        {error && (
          <p style={styles.error}>{error}</p>
        )}

        <label style={styles.label}>Username</label>

        <input
          type="text"
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          placeholder="Enter username"
          required
          style={styles.input}
        />

        <label style={styles.label}>Password</label>

        <input
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="Enter password"
          required
          style={styles.input}
        />

        <button
          type="submit"
          disabled={loading}
          style={styles.button}
        >
          {loading ? "Signing in..." : "Sign In"}
        </button>
      </form>
    </div>
  );
}

const styles = {
  container: {
    minHeight: "100vh",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    background: "#0f172a",
    padding: "20px",
  },
  card: {
    width: "100%",
    maxWidth: "400px",
    padding: "35px",
    borderRadius: "12px",
    background: "#1e293b",
    color: "#ffffff",
    boxShadow: "0 10px 30px rgba(0,0,0,0.3)",
  },
  title: {
    textAlign: "center",
    marginBottom: "5px",
    color: "#38bdf8",
  },
  subtitle: {
    textAlign: "center",
    color: "#94a3b8",
    marginBottom: "30px",
  },
  heading: {
    marginBottom: "20px",
  },
  label: {
    display: "block",
    marginBottom: "8px",
    color: "#cbd5e1",
  },
  input: {
    width: "100%",
    padding: "12px",
    marginBottom: "20px",
    boxSizing: "border-box",
    borderRadius: "6px",
    border: "1px solid #475569",
    background: "#0f172a",
    color: "#ffffff",
  },
  button: {
    width: "100%",
    padding: "13px",
    border: "none",
    borderRadius: "6px",
    background: "#0284c7",
    color: "#ffffff",
    fontWeight: "bold",
    cursor: "pointer",
  },
  error: {
    color: "#f87171",
    marginBottom: "15px",
  },
};

export default Login;
