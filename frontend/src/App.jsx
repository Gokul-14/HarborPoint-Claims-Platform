import { useEffect, useState } from "react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";

import Dashboard from "./pages/Dashboard";
import Claims from "./pages/Claims";
import Policies from "./pages/Policies";
import Adjusters from "./pages/Adjusters";
import Tasks from "./pages/Tasks";
import TaskDetails from "./pages/TaskDetails";
import Payments from "./pages/Payments";
import Analytics from "./pages/Analytics";
import Login from "./pages/Login";
import ClientDashboard from "./pages/ClientDashboard";
import OnlineApplications from "./pages/OnlineApplications";

import Sidebar from "./components/Sidebar";
import Header from "./components/Header";
import ProtectedRoute from "./components/ProtectedRoute";

import "./App.css";

function AppLayout({ theme, onToggleTheme }) {
  const currentUser = JSON.parse(sessionStorage.getItem("user") || "{}");
  const isAdjuster = currentUser.role === "Adjuster";
  const isPayment = currentUser.role === "Payment";
  const isAdmin = currentUser.role === "Admin";

  if (currentUser.role === "Claims") {
    return (
      <div className="app-layout">
        <Sidebar />
        <div className="app-main">
          <Header theme={theme} onToggleTheme={onToggleTheme} />
          <main className="main-content">
            <Routes>
              <Route path="/claims" element={<Claims />} />
              <Route path="*" element={<Navigate to="/claims" replace />} />
            </Routes>
          </main>
        </div>
      </div>
    );
  }

  return (
    <div className="app-layout">
      <Sidebar />
      <div className="app-main">
        <Header theme={theme} onToggleTheme={onToggleTheme} />
        <main className="main-content">
          <Routes>
            <Route
              path="/"
              element={
                isAdjuster || isPayment
                  ? <Navigate to={isAdjuster ? "/claims" : "/payments"} replace />
                  : <Dashboard />
              }
            />
            <Route
              path="/claims"
              element={isPayment ? <Navigate to="/payments" replace /> : <Claims />}
            />
            <Route
              path="/policies"
              element={isPayment ? <Navigate to="/payments" replace /> : <Policies />}
            />
            <Route
              path="/adjusters"
              element={
                isAdjuster || isPayment
                  ? <Navigate to={isPayment ? "/payments" : "/claims"} replace />
                  : <Adjusters />
              }
            />
            <Route
              path="/tasks"
              element={isPayment ? <Navigate to="/payments" replace /> : <Tasks />}
            />
            <Route
              path="/tasks/:taskId"
              element={isPayment ? <Navigate to="/payments" replace /> : <TaskDetails />}
            />
            <Route
              path="/payments"
              element={isAdjuster ? <Navigate to="/claims" replace /> : <Payments />}
            />
            <Route
              path="/analytics"
              element={
                isAdjuster || isPayment
                  ? <Navigate to={isPayment ? "/payments" : "/claims"} replace />
                  : <Analytics />
              }
            />
            <Route
              path="/applications"
              element={
                isAdmin
                  ? <OnlineApplications />
                  : <Navigate
                      to={isPayment ? "/payments" : isAdjuster ? "/claims" : "/"}
                      replace
                    />
              }
            />
          </Routes>
        </main>
      </div>
    </div>
  );
}

function App() {
  const [theme, setTheme] = useState(() => {
    const savedTheme = localStorage.getItem("harborpoint-theme");
    return savedTheme === "dark" ? "dark" : "light";
  });

  useEffect(() => {
    localStorage.setItem("harborpoint-theme", theme);
  }, [theme]);

  const toggleTheme = () => {
    setTheme(current => current === "light" ? "dark" : "light");
  };

  return (
    <div className="app-theme-root" data-theme={theme}>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route
            path="/client/*"
            element={
              <ProtectedRoute allowedRoles={["Client"]}>
                <ClientDashboard theme={theme} onToggleTheme={toggleTheme} />
              </ProtectedRoute>
            }
          />
          <Route
            path="/*"
            element={
              <ProtectedRoute
                allowedRoles={["Admin", "Manager", "Adjuster", "Payment", "Claims"]}
              >
                <AppLayout theme={theme} onToggleTheme={toggleTheme} />
              </ProtectedRoute>
            }
          />
        </Routes>
      </BrowserRouter>
    </div>
  );
}

export default App;
