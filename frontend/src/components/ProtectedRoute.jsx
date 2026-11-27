import { Navigate } from "react-router-dom";

function ProtectedRoute({ children, allowedRoles }) {
  const token = sessionStorage.getItem("access_token");
  const userText = sessionStorage.getItem("user");

  if (!token || !userText) {
    return <Navigate to="/login" replace />;
  }

  let user;

  try {
    user = JSON.parse(userText);
  } catch {
    sessionStorage.clear();
    return <Navigate to="/login" replace />;
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return user.role === "Client"
      ? <Navigate to="/client" replace />
      : <Navigate to="/" replace />;
  }

  return children;
}

export default ProtectedRoute;
