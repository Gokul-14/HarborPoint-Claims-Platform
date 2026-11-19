
import { useEffect, useState } from "react";
import {
  getPolicies,
  createPolicy,
  updatePolicy,
  deletePolicy,
} from "../services/policiesService";

const emptyForm = {
  policy_number: "",
  customer_name: "",
  policy_type: "",
  coverage_amount: "",
  start_date: "",
  end_date: "",
  status: "Active",
};

function Policies() {
  const [policies, setPolicies] = useState([]);
  const [form, setForm] = useState(emptyForm);
  const [search, setSearch] = useState("");
  const [editingId, setEditingId] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const loadPolicies = async () => {
    try {
      const response = await getPolicies();
      setPolicies(response.data);
      setError("");
    } catch (err) {
      setError(err.response?.data?.error || "Unable to load policies.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPolicies();
  }, []);

  const handleChange = (e) => {
    setForm({ ...form, [e.target.name]: e.target.value });
  };

  const openAdd = () => {
    setEditingId(null);
    setForm(emptyForm);
    setMessage("");
    setShowForm(true);
  };

  const openEdit = (policy) => {
    setEditingId(policy.policy_id);
    setForm({
      policy_number: policy.policy_number || "",
      customer_name: policy.customer_name || "",
      policy_type: policy.policy_type || "",
      coverage_amount: policy.coverage_amount ?? "",
      start_date: policy.start_date || "",
      end_date: policy.end_date || "",
      status: policy.status || "Active",
    });
    setMessage("");
    setShowForm(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setMessage("");

    const data = {
      ...form,
      coverage_amount: Number(form.coverage_amount),
    };

    try {
      if (editingId) {
        await updatePolicy(editingId, data);
        setMessage("Policy updated successfully.");
      } else {
        await createPolicy(data);
        setMessage("Policy created successfully.");
      }

      setShowForm(false);
      setForm(emptyForm);
      setEditingId(null);
      await loadPolicies();
    } catch (err) {
      setMessage(err.response?.data?.error || "Unable to save policy.");
    }
  };

  const handleDelete = async (policy) => {
    if (!window.confirm(`Delete policy ${policy.policy_number}?`)) return;

    try {
      await deletePolicy(policy.policy_id);
      setMessage("Policy deleted successfully.");
      await loadPolicies();
    } catch (err) {
      setMessage(
        err.response?.data?.error ||
        err.response?.data?.reason ||
        "Unable to delete policy."
      );
    }
  };

  const filteredPolicies = policies.filter((p) =>
    `${p.policy_number} ${p.customer_name} ${p.policy_type}`
      .toLowerCase()
      .includes(search.toLowerCase())
  );

  const inputStyle = {
    width: "100%",
    padding: "12px",
    marginTop: "8px",
    border: "1px solid #475569",
    borderRadius: "7px",
    background: "#1e293b",
    color: "white",
    boxSizing: "border-box",
    fontSize: "15px",
  };

  const fieldStyle = {
    display: "flex",
    flexDirection: "column",
    minWidth: 0,
    marginBottom: "18px",
  };

  const buttonStyle = {
    padding: "11px 18px",
    border: "none",
    borderRadius: "7px",
    cursor: "pointer",
    marginRight: "10px",
    color: "white",
    fontSize: "14px",
    fontWeight: "600",
  };

  return (
    <div style={{
      padding: "28px",
      minHeight: "100vh",
      width: "100%",
      boxSizing: "border-box",
      background: "#0f172a",
      color: "#e5e7eb",
    }}>

      <h1>Policies Management</h1>

      <p style={{ color: "#94a3b8", marginTop: "8px" }}>
        Manage insurance policies and customer coverage.
      </p>

      <div style={{
        margin: "22px 0",
        display: "flex",
        gap: "12px",
        flexWrap: "wrap",
      }}>
        <input
          placeholder="Search policy, customer or type..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          style={{
            ...inputStyle,
            maxWidth: "400px",
            marginTop: 0,
          }}
        />

        <button
          onClick={openAdd}
          style={{ ...buttonStyle, background: "#087fae" }}
        >
          + Add Policy
        </button>
      </div>

      {message && (
        <p style={{ marginBottom: "15px", color: "#4ade80" }}>
          {message}
        </p>
      )}

      {loading && <p>Loading policies...</p>}

      {error && <p style={{ color: "#f87171" }}>{error}</p>}

      {showForm && (
        <form
          onSubmit={handleSubmit}
          style={{
            background: "#1e293b",
            padding: "26px",
            borderRadius: "12px",
            marginBottom: "25px",
            width: "100%",
            boxSizing: "border-box",
            border: "1px solid #334155",
          }}
        >
          <h2 style={{ marginBottom: "22px" }}>
            {editingId ? "Edit Policy" : "Add Policy"}
          </h2>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
              gap: "0 22px",
            }}
            className="policy-form-grid"
          >

            <div style={fieldStyle}>
              <label>Policy Number</label>
              <input
                name="policy_number"
                value={form.policy_number}
                onChange={handleChange}
                required
                style={inputStyle}
              />
            </div>

            <div style={fieldStyle}>
              <label>Customer Name</label>
              <input
                name="customer_name"
                value={form.customer_name}
                onChange={handleChange}
                required
                style={inputStyle}
              />
            </div>

            <div style={fieldStyle}>
              <label>Policy Type</label>
              <input
                name="policy_type"
                value={form.policy_type}
                onChange={handleChange}
                required
                style={inputStyle}
              />
            </div>

            <div style={fieldStyle}>
              <label>Coverage Amount (₹)</label>
              <input
                name="coverage_amount"
                type="number"
                min="0.01"
                step="0.01"
                value={form.coverage_amount}
                onChange={handleChange}
                required
                style={inputStyle}
              />
            </div>

            <div style={fieldStyle}>
              <label>Start Date</label>
              <input
                name="start_date"
                type="date"
                value={form.start_date}
                onChange={handleChange}
                required
                style={inputStyle}
              />
            </div>

            <div style={fieldStyle}>
              <label>End Date</label>
              <input
                name="end_date"
                type="date"
                value={form.end_date}
                onChange={handleChange}
                required
                style={inputStyle}
              />
            </div>

            <div style={{ ...fieldStyle, gridColumn: "1 / -1" }}>
              <label>Status</label>
              <select
                name="status"
                value={form.status}
                onChange={handleChange}
                style={inputStyle}
              >
                <option value="Active">Active</option>
                <option value="Expired">Expired</option>
                <option value="Pending">Pending</option>
                <option value="Cancelled">Cancelled</option>
              </select>
            </div>

          </div>

          <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
            <button
              type="submit"
              style={{ ...buttonStyle, background: "#16a34a" }}
            >
              {editingId ? "Update Policy" : "Save Policy"}
            </button>

            <button
              type="button"
              onClick={() => setShowForm(false)}
              style={{ ...buttonStyle, background: "#475569" }}
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {!loading && !error && (
        <>
          <p style={{ marginBottom: "15px" }}>
            Total policies: {filteredPolicies.length}
          </p>

          <div style={{ overflowX: "auto" }}>
            <table style={{
              width: "100%",
              borderCollapse: "collapse",
              minWidth: "850px",
            }}>
              <thead>
                <tr style={{ background: "#334155", textAlign: "left" }}>
                  {[
                    "Policy Number",
                    "Customer",
                    "Type",
                    "Coverage",
                    "Start Date",
                    "End Date",
                    "Status",
                    "Actions",
                  ].map((heading) => (
                    <th key={heading} style={{ padding: "13px" }}>
                      {heading}
                    </th>
                  ))}
                </tr>
              </thead>

              <tbody>
                {filteredPolicies.map((policy) => (
                  <tr key={policy.policy_id}>
                    <td style={{ padding: "13px", borderBottom: "1px solid #334155" }}>
                      {policy.policy_number}
                    </td>
                    <td style={{ padding: "13px", borderBottom: "1px solid #334155" }}>
                      {policy.customer_name}
                    </td>
                    <td style={{ padding: "13px", borderBottom: "1px solid #334155" }}>
                      {policy.policy_type}
                    </td>
                    <td style={{ padding: "13px", borderBottom: "1px solid #334155" }}>
                      ₹{Number(policy.coverage_amount).toLocaleString("en-IN")}
                    </td>
                    <td style={{ padding: "13px", borderBottom: "1px solid #334155" }}>
                      {policy.start_date}
                    </td>
                    <td style={{ padding: "13px", borderBottom: "1px solid #334155" }}>
                      {policy.end_date}
                    </td>
                    <td style={{ padding: "13px", borderBottom: "1px solid #334155" }}>
                      {policy.status}
                    </td>
                    <td style={{
                      padding: "13px",
                      borderBottom: "1px solid #334155",
                      whiteSpace: "nowrap",
                    }}>
                      <button
                        onClick={() => openEdit(policy)}
                        style={{ ...buttonStyle, background: "#d97706" }}
                      >
                        Edit
                      </button>
                      <button
                        onClick={() => handleDelete(policy)}
                        style={{ ...buttonStyle, background: "#dc2626" }}
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}

                {filteredPolicies.length === 0 && (
                  <tr>
                    <td colSpan="8" style={{ padding: "20px" }}>
                      No policies found.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}

export default Policies;
