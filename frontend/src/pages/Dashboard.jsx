
import { useEffect, useState } from "react";
import "../styles/Dashboard.css";

import { getClaims } from "../services/claimsService";
import { getPolicies } from "../services/policiesService";
import { getAdjusters } from "../services/adjustersService";
import { getTasks } from "../services/tasksService";
import { getPayments } from "../services/paymentsService";

function Dashboard() {
  const [stats, setStats] = useState({
    claims: 0,
    policies: 0,
    adjusters: 0,
    tasks: 0,
    payments: 0,
  });

  const [claims, setClaims] = useState([]);
  const [statusSummary, setStatusSummary] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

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

  const formatAmount = (amount) =>
    `₹${Number(amount || 0).toLocaleString("en-IN")}`;

  return (
    <div className="dashboard">
      {loading && <p className="dashboard-message">Loading dashboard...</p>}
      {error && <p className="dashboard-error">{error}</p>}

      {!loading && !error && (
        <>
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

