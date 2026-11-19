
import { NavLink, useNavigate } from "react-router-dom";
import api from "../services/api";

function Sidebar() {
  const navigate = useNavigate();

  const links = [
    { name: "Dashboard", path: "/", icon: "▦" },
    { name: "Claims", path: "/claims", icon: "▤" },
    { name: "Policies", path: "/policies", icon: "▧" },
    { name: "Adjusters", path: "/adjusters", icon: "♙" },
    { name: "Tasks", path: "/tasks", icon: "✓" },
    { name: "Payments", path: "/payments", icon: "▣" },
    { name: "Analytics", path: "/analytics", icon: "◷" },
  ];

  const handleLogout = async () => {
    try {
      // Ask backend to revoke the current JWT token.
      await api.post("/auth/logout");
    } catch (error) {
      console.error("Backend logout failed:", error);
    } finally {
      // Always clear the browser session.
      sessionStorage.removeItem("access_token");
      sessionStorage.removeItem("user");

      // Return to login page.
      navigate("/login", { replace: true });
    }
  };

  return (
    <aside className="sidebar">
      <div className="sidebar-logo">H</div>

      <nav className="sidebar-nav">
        {links.map((link) => (
          <NavLink
            key={link.path}
            to={link.path}
            end={link.path === "/"}
            className={({ isActive }) =>
              isActive ? "sidebar-link active" : "sidebar-link"
            }
            title={link.name}
          >
            <span className="sidebar-icon">{link.icon}</span>
            <span className="sidebar-label">{link.name}</span>
          </NavLink>
        ))}
      </nav>

      <button
        onClick={handleLogout}
        className="sidebar-link sidebar-logout"
        title="Logout"
      >
        <span className="sidebar-icon">⇥</span>
        <span className="sidebar-label">Logout</span>
      </button>
    </aside>
  );
}

export default Sidebar;
