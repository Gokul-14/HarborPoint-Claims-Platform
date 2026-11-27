
import { useEffect, useState } from "react";
import "../styles/Dashboard.css";

import { getClaims } from "../services/claimsService";
import { getPolicies } from "../services/policiesService";
import { getAdjusters } from "../services/adjustersService";
import { getTasks } from "../services/tasksService";
import { getPayments } from "../services/paymentsService";
import {
  getClients,
  linkClientCustomer,
} from "../services/clientsService";
import { getCustomers } from "../services/customersService";

function Dashboard() {
  const [stats, setStats] = useState({
    claims: 0,
    policies: 0,
    adjusters: 0,
    tasks: 0,
    payments: 0,
    clients: 0,
    activeClients: 0,
    pendingClients: 0,
  });

  const [claims, setClaims] = useState([]);
  const [statusSummary, setStatusSummary] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const currentUser = JSON.parse(
    sessionStorage.getItem("user") || "null"
  );
  const isAdmin = currentUser?.role === "Admin";

  const [clientList, setClientList] = useState([]);
  const [customerList, setCustomerList] = useState([]);
  const [selectedClientId, setSelectedClientId] = useState("");
  const [selectedCustomerId, setSelectedCustomerId] = useState("");
  const [linkLoading, setLinkLoading] = useState(false);
  const [linkMessage, setLinkMessage] = useState("");
  const [linkError, setLinkError] = useState("");

  useEffect(() => {
    async function loadDashboard() {
      try {
        const results = await Promise.all([
          getClaims(),
          getPolicies(),
          getAdjusters(),
          getTasks(),
          getPayments(),
        ]);

        const allClaims = results[0].data || [];

        setStats({
          claims: allClaims.length,
          policies: results[1].data.length,
          adjusters: results[2].data.length,
          tasks: results[3].data.length,
          payments: results[4].data.length,
        });

        // Load client statistics for Admin and Manager.
        if (["Admin", "Manager"].includes(currentUser?.role)) {
          try {
            const clientResponse = await getClients();
            const clientData = clientResponse.data || {};

            setStats((previous) => ({
              ...previous,
              clients: clientData.total_clients || 0,
              activeClients: clientData.active_clients || 0,
              pendingClients: clientData.pending_clients || 0,
            }));

            setClientList(clientData.clients || []);

            // Only Admin can view and manage customer assignments.
            if (isAdmin) {
              const customerResponse = await getCustomers();
              setCustomerList(customerResponse.data?.customers || []);
            }
          } catch (clientError) {
            console.error("Client/customer loading error:", clientError);
          }
        }

        const sorted = [...allClaims].sort(
          (a, b) => new Date(b.filed_date) - new Date(a.filed_date)
        );

        setClaims(sorted.slice(0, 7));

        const counts = {};

        allClaims.forEach((claim) => {
          const status = claim.status || "Unknown";
          counts[status] = (counts[status] || 0) + 1;
        });

        setStatusSummary(
          Object.entries(counts).map(([status, count]) => ({
            status,
            count,
            percentage: allClaims.length
              ? (count / allClaims.length) * 100
              : 0,
          }))
        );

        setError("");
      } catch (err) {
        console.error("Dashboard API error:", err);
        setError("Unable to load dashboard data. Please check Flask.");
      } finally {
        setLoading(false);
      }
    }

    loadDashboard();
  }, []);

  const handleClientLink = async () => {
    if (!selectedClientId) {
      setLinkError("Please select a Client login.");
      setLinkMessage("");
      return;
    }

    setLinkLoading(true);
    setLinkError("");
    setLinkMessage("");

    try {
      const customerId = selectedCustomerId
        ? Number(selectedCustomerId)
        : null;

      const response = await linkClientCustomer(
        Number(selectedClientId),
        customerId
      );

      const refreshed = await getClients();
      const refreshedClients = refreshed.data?.clients || [];
      setClientList(refreshedClients);

      const selectedClient = refreshedClients.find(
        (client) => String(client.user_id) === String(selectedClientId)
      );

      setSelectedCustomerId(
        selectedClient?.customer_id
          ? String(selectedClient.customer_id)
          : ""
      );

      setLinkMessage(
        response.data?.message || "Customer assignment updated successfully."
      );
    } catch (err) {
      setLinkError(
        err.response?.data?.error ||
        err.response?.data?.message ||
        "Unable to update customer assignment."
      );
    } finally {
      setLinkLoading(false);
    }
  };

  const formatAmount = (amount) =>
    `₹${Number(amount || 0).toLocaleString("en-IN")}`;

  return (
    <div className="dashboard">
      {loading && <p className="dashboard-message">Loading dashboard...</p>}
      {error && <p className="dashboard-error">{error}</p>}

      {!loading && !error && (
        <>
          {["Admin", "Manager"].includes(
            JSON.parse(sessionStorage.getItem("user") || "null")?.role
          ) && (
            <section className="client-stats-grid">
              <div className="client-stat-card">
                <span>Total Clients</span>
                <strong>{stats.clients}</strong>
                <small>Registered customer accounts</small>
              </div>

              <div className="client-stat-card">
                <span>Active Clients</span>
                <strong>{stats.activeClients}</strong>
                <small>Verified customer accounts</small>
              </div>

              <div className="client-stat-card">
                <span>Pending Verification</span>
                <strong>{stats.pendingClients}</strong>
                <small>Waiting for company approval</small>
              </div>
            </section>
          )}

          {isAdmin && (
            <section className="panel client-link-panel">
              <div className="panel-heading">
                <div>
                  <h2>Client Customer Linking</h2>
                  <p>
                    Assign each Client login to its correct customer record.
                  </p>
                </div>
                <span className="panel-count">
                  {clientList.length} client accounts
                </span>
              </div>

              <div className="client-link-controls">
                <label>
                  <span>Client Login</span>
                  <select
                    value={selectedClientId}
                    onChange={(event) => {
                      const value = event.target.value;
                      setSelectedClientId(value);
                      const client = clientList.find(
                        (item) => String(item.user_id) === value
                      );
                      setSelectedCustomerId(
                        client?.customer_id
                          ? String(client.customer_id)
                          : ""
                      );
                      setLinkMessage("");
                      setLinkError("");
                    }}
                  >
                    <option value="">Select Client</option>
                    {clientList.map((client) => (
                      <option
                        key={client.user_id}
                        value={client.user_id}
                      >
                        {client.username} ({client.email})
                      </option>
                    ))}
                  </select>
                </label>

                <label>
                  <span>Customer Record</span>
                  <select
                    value={selectedCustomerId}
                    onChange={(event) => {
                      setSelectedCustomerId(event.target.value);
                      setLinkMessage("");
                      setLinkError("");
                    }}
                    disabled={!selectedClientId}
                  >
                    <option value="">Unlinked — No customer assigned</option>
                    {customerList.map((customer) => (
                      <option
                        key={customer.customer_id}
                        value={customer.customer_id}
                      >
                        {customer.customer_code || `ID ${customer.customer_id}`}
                        {" — "}
                        {customer.customer_name}
                        {" (ID: "}
                        {customer.customer_id}
                        {")"}
                      </option>
                    ))}
                  </select>
                </label>

                <button
                  type="button"
                  className="client-link-button"
                  onClick={handleClientLink}
                  disabled={!selectedClientId || linkLoading}
                >
                  {linkLoading ? "Saving..." : "Save Customer Link"}
                </button>
              </div>

              {selectedClientId && (
                <p className="client-link-current">
                  Current assignment:{" "}
                  <strong>
                    {clientList.find(
                      (client) =>
                        String(client.user_id) === String(selectedClientId)
                    )?.customer_id
                      ? `Customer ID ${
                          clientList.find(
                            (client) =>
                              String(client.user_id) === String(selectedClientId)
                          ).customer_id
                        }`
                      : "Not linked"}
                  </strong>
                </p>
              )}

              {linkMessage && (
                <p className="client-link-success">{linkMessage}</p>
              )}
              {linkError && (
                <p className="client-link-error">{linkError}</p>
              )}
              <p className="client-link-help">
                Select the correct customer record carefully. A customer can
                only be linked to one Client login at a time. Select
                “Unlinked” to remove an existing assignment.
              </p>
            </section>
          )}

          <section className="dashboard-main-grid">
            <div className="panel claims-queue">
              <div className="panel-heading">
                <div>
                  <h2>Claims Queue</h2>
                  <p>Latest claims received by HarborPoint</p>
                </div>
                <span className="panel-count">
                  {stats.claims} total claims
                </span>
              </div>

              <div className="claims-table-wrapper">
                <table className="claims-table">
                  <thead>
                    <tr>
                      <th>Claim Number</th>
                      <th>Policy ID</th>
                      <th>Claim Amount</th>
                      <th>Status</th>
                      <th>Filed Date</th>
                    </tr>
                  </thead>

                  <tbody>
                    {claims.length > 0 ? (
                      claims.map((claim) => (
                        <tr key={claim.claim_id}>
                          <td className="claim-number">
                            {claim.claim_number}
                          </td>
                          <td>{claim.policy_id}</td>
                          <td>{formatAmount(claim.claim_amount)}</td>
                          <td>
                            <span
                              className={`claim-status ${String(
                                claim.status || "unknown"
                              )
                                .toLowerCase()
                                .replaceAll(" ", "-")}`}
                            >
                              {claim.status || "Unknown"}
                            </span>
                          </td>
                          <td>{claim.filed_date || "—"}</td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan="5" className="empty-state">
                          No claims available.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <aside className="panel operations-panel">
              <h2>Operational Delay Monitoring</h2>
              <p className="panel-description">
                Operational records and prediction status
              </p>

              <div className="operation-total">
                <span className="operation-symbol">▤</span>
                <div>
                  <strong>{stats.claims}</strong>
                  <span>Total claims</span>
                </div>
              </div>

              <div className="operation-total">
                <span className="operation-symbol blue">✓</span>
                <div>
                  <strong>{stats.tasks}</strong>
                  <span>Operational tasks</span>
                </div>
              </div>

              <div className="operation-total">
                <span className="operation-symbol purple">♙</span>
                <div>
                  <strong>{stats.adjusters}</strong>
                  <span>Adjusters</span>
                </div>
              </div>

              <div className="monitoring-note">
                <span className="note-dot"></span>
                <div>
                  <strong>ML prediction status</strong>
                  <p>
                    Not connected yet. Delay-risk predictions will appear
                    after Step 16.
                  </p>
                </div>
              </div>
            </aside>
          </section>

          <section className="dashboard-analytics-grid">
            <div className="panel analytics-panel">
              <h2>Claims Analytics</h2>
              <p className="panel-description">
                Claims grouped by current status
              </p>

              {statusSummary.length > 0 ? (
                <div className="status-chart">
                  {statusSummary.map((item) => (
                    <div className="status-chart-row" key={item.status}>
                      <div className="status-chart-label">
                        <span>{item.status}</span>
                        <strong>{item.count}</strong>
                      </div>
                      <div className="status-track">
                        <div
                          className="status-fill"
                          style={{ width: `${item.percentage}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="empty-state">No claims data available.</p>
              )}
            </div>

            <div className="panel analytics-panel alert-panel">
              <h2>Alert Analytics</h2>
              <p className="panel-description">
                Machine learning monitoring
              </p>

              <div className="monitoring-ring">
                <div className="monitoring-ring-inner">
                  <strong>ML</strong>
                  <span>Pending</span>
                </div>
              </div>

              <p className="alert-caption">
                Prediction service will be connected in Step 16.
              </p>

              <div className="summary-list">
                <div>
                  <span>Policies</span>
                  <strong>{stats.policies}</strong>
                </div>
                <div>
                  <span>Payments</span>
                  <strong>{stats.payments}</strong>
                </div>
              </div>
            </div>
          </section>
        </>
      )}
    </div>
  );
}

export default Dashboard;

