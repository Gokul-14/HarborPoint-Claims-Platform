
import { NavLink, useNavigate, useLocation } from "react-router-dom";
import api from "../services/api";

function Sidebar() {
  const navigate = useNavigate();
  const location = useLocation();

  const user = JSON.parse(sessionStorage.getItem("user") || "{}");

  const isAdjuster = user.role === "Adjuster";
  const isPayment = user.role === "Payment";
  const isAdmin = user.role === "Admin";
  const isClaims = user.role === "Claims";

  const links = [
    { name: "Dashboard", path: "/", icon: "▦" },
    { name: "Claims", path: "/claims", icon: "▤" },
    { name: "Policies", path: "/policies", icon: "▧" },
    { name: "Adjusters", path: "/adjusters", icon: "♙" },
    { name: "Tasks", path: "/tasks", icon: "✓" },
    { name: "Payments", path: "/payments", icon: "▣" },
    { name: "Analytics", path: "/analytics", icon: "◷" },
    { name: "Online Applications", path: "/applications", icon: "▣" },
  ];

  const roleLinks = isClaims
    ? links.filter((link) => link.name === "Claims")
    : isPayment
      ? links.filter((link) => link.name === "Payments")
    : isAdjuster
      ? links.filter((link) =>
          ["Claims", "Policies", "Tasks"].includes(link.name)
        )
      : links;

  const visibleLinks = roleLinks.filter(
    (link) => link.name !== "Online Applications" || isAdmin
  );

  const handleLogout = async () => {
    try {
      await api.post("/auth/logout");
    } catch (error) {
      console.error("Backend logout failed:", error);
    } finally {
      sessionStorage.removeItem("access_token");
      sessionStorage.removeItem("user");
      navigate("/login", { replace: true });
    }
  };

  return (
    <aside className="sidebar">
      <div className="sidebar-logo">H</div>

      <nav className="sidebar-nav">
        {visibleLinks.map((link) => (
          isClaims && link.name === "Claims" ? (
            <div key={link.path} className="sidebar-nav-group">
              <NavLink
                to="/claims"
                className="sidebar-link active"
                title="Claims"
              >
                <span className="sidebar-icon">{link.icon}</span>
                <span className="sidebar-label">Claims</span>
              </NavLink>

              <NavLink
                to="/claims?paymentTab=ClaimsRegister"
                className={
                  !["?paymentTab=Pending", "?paymentTab=Approved"].includes(location.search)
                    ? "sidebar-link active"
                    : "sidebar-link"
                }
                style={{ paddingLeft: 42, fontSize: 13 }}
              >
                <span className="sidebar-label">Claims Register</span>
              </NavLink>

              <NavLink
                to="/claims?paymentTab=Pending"
                className={
                  location.search === "?paymentTab=Pending"
                    ? "sidebar-link active"
                    : "sidebar-link"
                }
                style={{ paddingLeft: 42, fontSize: 13 }}
              >
                <span className="sidebar-label">Pending Payment Approvals</span>
              </NavLink>

              <NavLink
                to="/claims?paymentTab=Approved"
                className={
                  location.search === "?paymentTab=Approved"
                    ? "sidebar-link active"
                    : "sidebar-link"
                }
                style={{ paddingLeft: 42, fontSize: 13 }}
              >
                <span className="sidebar-label">Approved</span>
              </NavLink>
            </div>
          ) : isPayment && link.name === "Payments" ? (
            <div key={link.path} className="sidebar-nav-group">
              <NavLink
                to="/payments"
                end
                className={({ isActive }) =>
                  isActive && location.search !== "?view=approvals"
                    ? "sidebar-link active"
                    : "sidebar-link"
                }
                title="Payments"
              >
                <span className="sidebar-icon">{link.icon}</span>
                <span className="sidebar-label">Payments</span>
              </NavLink>

              <NavLink
                to="/payments?view=approvals"
                className={
                  location.search === "?view=approvals"
                    ? "sidebar-link active"
                    : "sidebar-link"
                }
                style={{ paddingLeft: 42, fontSize: 13 }}
              >
                <span className="sidebar-label">Payment Approvals</span>
              </NavLink>
            </div>
          ) : (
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
          )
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
