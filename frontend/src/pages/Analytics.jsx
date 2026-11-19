
import { useEffect, useState } from "react";

import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Tooltip,
  Legend,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  LineChart,
  Line,
} from "recharts";

import { getClaims } from "../services/claimsService";
import { getPayments } from "../services/paymentsService";
import api from "../services/api";

const COLORS = ["#3b82f6", "#f59e0b", "#10b981", "#ef4444", "#8b5cf6"];

function Analytics() {
  const [claims, setClaims] = useState([]);
  const [payments, setPayments] = useState([]);
  const [mlData, setMlData] = useState(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [mlError, setMlError] = useState("");

  useEffect(() => {
    const loadAnalytics = async () => {
      try {
        const [claimsResponse, paymentsResponse] = await Promise.all([
          getClaims(),
          getPayments(),
        ]);

        setClaims(claimsResponse.data);
        setPayments(paymentsResponse.data);

        try {
          const mlResponse = await api.get("/ml/predictions");
          setMlData(mlResponse.data);
        } catch (mlErr) {
          console.error("ML API error:", mlErr);
          setMlError("Unable to load AI predictions.");
        }
      } catch (err) {
        console.error("Analytics API error:", err);
        setError("Unable to load analytics. Check the backend.");
      } finally {
        setLoading(false);
      }
    };

    loadAnalytics();
  }, []);

  const statusData = Object.entries(
    claims.reduce((result, claim) => {
      const status = claim.status || "Unknown";
      result[status] = (result[status] || 0) + 1;
      return result;
    }, {})
  ).map(([name, value]) => ({ name, value }));

  const monthlyData = Object.entries(
    claims.reduce((result, claim) => {
      if (!claim.filed_date) return result;

      const month = claim.filed_date.substring(0, 7);
      result[month] = (result[month] || 0) + 1;

      return result;
    }, {})
  )
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([month, total]) => ({ month, total }));

  const paymentStatusData = Object.entries(
    payments.reduce((result, payment) => {
      const status = payment.payment_status || "Unknown";
      result[status] = (result[status] || 0) + 1;
      return result;
    }, {})
  ).map(([name, value]) => ({ name, value }));

  const totalClaimAmount = claims.reduce(
    (total, claim) => total + Number(claim.claim_amount || 0),
    0
  );

  const totalPaymentAmount = payments.reduce(
    (total, payment) => total + Number(payment.amount || 0),
    0
  );

  const riskData = [
    {
      name: "Normal",
      value: mlData?.normal_claims || 0,
    },
    {
      name: "Review",
      value: mlData?.review_claims || 0,
    },
  ];

  const cardStyle = {
    background: "#1e293b",
    padding: "22px",
    borderRadius: "12px",
    border: "1px solid #334155",
  };

  const chartStyle = {
    background: "#1e293b",
    padding: "20px",
    borderRadius: "12px",
    border: "1px solid #334155",
    minWidth: 0,
  };

  const formatMoney = (amount) =>
    "₹" + Number(amount).toLocaleString("en-IN");

  if (loading) {
    return (
      <div style={{ padding: "30px", color: "white" }}>
        Loading analytics...
      </div>
    );
  }

  if (error) {
    return (
      <div style={{ padding: "30px", color: "#f87171" }}>
        {error}
      </div>
    );
  }

  return (
    <div
      style={{
        padding: "30px",
        color: "#e5e7eb",
        background: "#0f172a",
        minHeight: "100vh",
      }}
    >
      <h1>Analytics Dashboard</h1>

      <p style={{ color: "#94a3b8" }}>
        Insurance claims, payments and AI risk analysis
      </p>

      {/* CLAIMS AND PAYMENT SUMMARY */}

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
          gap: "18px",
          marginTop: "25px",
        }}
      >
        <div style={cardStyle}>
          <p style={{ color: "#94a3b8" }}>Total Claims</p>
          <h2>{claims.length}</h2>
        </div>

        <div style={cardStyle}>
          <p style={{ color: "#94a3b8" }}>Total Claim Amount</p>
          <h2>{formatMoney(totalClaimAmount)}</h2>
        </div>

        <div style={cardStyle}>
          <p style={{ color: "#94a3b8" }}>Total Payments</p>
          <h2>{payments.length}</h2>
        </div>

        <div style={cardStyle}>
          <p style={{ color: "#94a3b8" }}>Total Payment Amount</p>
          <h2>{formatMoney(totalPaymentAmount)}</h2>
        </div>
      </div>

      {/* AI RISK SUMMARY */}

      <h2 style={{ marginTop: "35px" }}>AI Claim Risk Analysis</h2>

      {mlError ? (
        <p style={{ color: "#f87171" }}>{mlError}</p>
      ) : mlData ? (
        <>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
              gap: "18px",
              marginTop: "20px",
            }}
          >
            <div style={cardStyle}>
              <p style={{ color: "#94a3b8" }}>AI Analyzed Claims</p>
              <h2>{mlData.total_claims}</h2>
            </div>

            <div style={cardStyle}>
              <p style={{ color: "#94a3b8" }}>Normal Claims</p>
              <h2 style={{ color: "#10b981" }}>
                {mlData.normal_claims}
              </h2>
            </div>

            <div style={cardStyle}>
              <p style={{ color: "#94a3b8" }}>Claims Requiring Review</p>
              <h2 style={{ color: "#f59e0b" }}>
                {mlData.review_claims}
              </h2>
            </div>
          </div>

          <div style={{ ...chartStyle, marginTop: "20px" }}>
            <h3>AI Risk Distribution</h3>

            <ResponsiveContainer width="100%" height={300}>
              <PieChart>
                <Pie
                  data={riskData}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  outerRadius={100}
                  label
                >
                  <Cell fill="#10b981" />
                  <Cell fill="#f59e0b" />
                </Pie>

                <Tooltip />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          </div>

          {/* AI PREDICTION TABLE */}

          <div style={{ ...chartStyle, marginTop: "20px", overflowX: "auto" }}>
            <h3>AI Claim Predictions</h3>

            <table
              style={{
                width: "100%",
                borderCollapse: "collapse",
                marginTop: "15px",
                textAlign: "left",
              }}
            >
              <thead>
                <tr style={{ color: "#94a3b8", borderBottom: "1px solid #475569" }}>
                  <th style={{ padding: "12px" }}>Claim ID</th>
                  <th style={{ padding: "12px" }}>Claim Number</th>
                  <th style={{ padding: "12px" }}>Claim Amount</th>
                  <th style={{ padding: "12px" }}>Anomaly Score</th>
                  <th style={{ padding: "12px" }}>Risk Level</th>
                </tr>
              </thead>

              <tbody>
                {(mlData.predictions || []).map((item) => (
                  <tr
                    key={item.claim_id}
                    style={{ borderBottom: "1px solid #334155" }}
                  >
                    <td style={{ padding: "12px" }}>{item.claim_id}</td>

                    <td style={{ padding: "12px" }}>
                      {item.claim_number}
                    </td>

                    <td style={{ padding: "12px" }}>
                      {formatMoney(item.claim_amount)}
                    </td>

                    <td style={{ padding: "12px" }}>
                      {item.anomaly_score}
                    </td>

                    <td style={{ padding: "12px" }}>
                      <span
                        style={{
                          color:
                            item.risk_level === "Review"
                              ? "#f59e0b"
                              : "#10b981",
                          fontWeight: "bold",
                        }}
                      >
                        {item.risk_level}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      ) : (
        <p style={{ color: "#94a3b8" }}>No AI prediction data available.</p>
      )}

      {/* EXISTING ANALYTICS CHARTS */}

      <h2 style={{ marginTop: "35px" }}>Claims and Payments Analytics</h2>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))",
          gap: "20px",
          marginTop: "20px",
        }}
      >
        <div style={chartStyle}>
          <h3>Claims by Status</h3>

          <ResponsiveContainer width="100%" height={300}>
            <PieChart>
              <Pie
                data={statusData}
                dataKey="value"
                nameKey="name"
                cx="50%"
                cy="50%"
                outerRadius={100}
                label
              >
                {statusData.map((entry, index) => (
                  <Cell
                    key={entry.name}
                    fill={COLORS[index % COLORS.length]}
                  />
                ))}
              </Pie>

              <Tooltip />
              <Legend />
            </PieChart>
          </ResponsiveContainer>
        </div>

        <div style={chartStyle}>
          <h3>Monthly Claims</h3>

          <ResponsiveContainer width="100%" height={300}>
            <LineChart data={monthlyData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#475569" />
              <XAxis dataKey="month" stroke="#94a3b8" />
              <YAxis stroke="#94a3b8" allowDecimals={false} />
              <Tooltip />
              <Legend />

              <Line
                type="monotone"
                dataKey="total"
                name="Claims"
                stroke="#3b82f6"
                strokeWidth={3}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>

        <div style={chartStyle}>
          <h3>Claims by Status - Comparison</h3>

          <ResponsiveContainer width="100%" height={300}>
            <BarChart data={statusData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#475569" />
              <XAxis dataKey="name" stroke="#94a3b8" />
              <YAxis stroke="#94a3b8" allowDecimals={false} />
              <Tooltip />

              <Bar dataKey="value" name="Claims" fill="#10b981" />
            </BarChart>
          </ResponsiveContainer>
        </div>

        <div style={chartStyle}>
          <h3>Payments by Status</h3>

          <ResponsiveContainer width="100%" height={300}>
            <PieChart>
              <Pie
                data={paymentStatusData}
                dataKey="value"
                nameKey="name"
                cx="50%"
                cy="50%"
                outerRadius={100}
                label
              >
                {paymentStatusData.map((entry, index) => (
                  <Cell
                    key={entry.name}
                    fill={COLORS[index % COLORS.length]}
                  />
                ))}
              </Pie>

              <Tooltip />
              <Legend />
            </PieChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}

export default Analytics;
