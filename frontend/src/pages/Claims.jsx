
import { useEffect, useMemo, useState } from "react";
import {
  getClaims,
  createClaim,
  updateClaim,
  deleteClaim,
} from "../services/claimsService";
import "../styles/Claims.css";

const emptyForm = {
  claim_number: "",
  policy_id: "",
  incident_date: "",
  filed_date: "",
  claim_amount: "",
  description: "",
  status: "Submitted",
};

function Claims() {
  const [claims, setClaims] = useState([]);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [message, setMessage] = useState("");
  const [messageType, setMessageType] = useState("success");

  const loadClaims = async () => {
    setLoading(true);
    setError("");

    try {
      const response = await getClaims();
      const records = Array.isArray(response.data)
        ? response.data
        : response.data?.claims;

      if (!Array.isArray(records)) {
        throw new Error("Unexpected response from Claims API.");
      }

      setClaims(records);
    } catch (err) {
      console.error("Claims API error:", err);
      setError(
        err.response?.data?.error ||
        err.response?.data?.msg ||
        err.response?.data?.message ||
        (err.response
          ? `Claims API returned HTTP ${err.response.status}.`
          : "Cannot connect to Flask. Check that the backend is running on port 5000.")
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadClaims();
  }, []);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm((previous) => ({ ...previous, [name]: value }));
  };

  const showNotice = (text, type = "success") => {
    setMessage(text);
    setMessageType(type);
  };

  const openAddForm = () => {
    setEditingId(null);
    setForm(emptyForm);
    setMessage("");
    setShowForm(true);
  };

  const openEditForm = (claim) => {
    setEditingId(claim.claim_id);
    setForm({
      claim_number: claim.claim_number || "",
      policy_id: claim.policy_id ?? "",
      incident_date: claim.incident_date || "",
      filed_date: claim.filed_date || "",
      claim_amount: claim.claim_amount ?? "",
      description: claim.description || "",
      status: claim.status || "Submitted",
    });
    setMessage("");
    setShowForm(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const closeForm = () => {
    setShowForm(false);
    setEditingId(null);
    setForm(emptyForm);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setMessage("");

    const data = {
      ...form,
      policy_id: Number(form.policy_id),
      claim_amount: Number(form.claim_amount),
    };

    try {
      if (editingId !== null) {
        await updateClaim(editingId, data);
        showNotice("Claim updated successfully.");
      } else {
        await createClaim(data);
        showNotice("Claim created successfully.");
      }

      closeForm();
      await loadClaims();
    } catch (err) {
      console.error("Save claim error:", err);
      showNotice(
        err.response?.data?.error ||
        err.response?.data?.message ||
        err.response?.data?.msg ||
        "Unable to save claim. Check the entered details.",
        "error"
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id, claimNumber) => {
    const confirmed = window.confirm(
      `Delete claim ${claimNumber}? This action cannot be undone.`
    );

    if (!confirmed) return;

    try {
      await deleteClaim(id);
      showNotice("Claim deleted successfully.");
      await loadClaims();
    } catch (err) {
      console.error("Delete claim error:", err);
      showNotice(
        err.response?.data?.error ||
        err.response?.data?.message ||
        "Unable to delete claim. It may have related tasks or payments.",
        "error"
      );
    }
  };

  const filteredClaims = useMemo(() => {
    const term = search.trim().toLowerCase();

    return claims.filter((claim) => {
      const matchesSearch = [
        claim.claim_number,
        claim.policy_id,
        claim.claim_id,
        claim.status,
      ].some((value) =>
        String(value ?? "").toLowerCase().includes(term)
      );

      const matchesStatus =
        statusFilter === "All" || claim.status === statusFilter;

      return matchesSearch && matchesStatus;
    });
  }, [claims, search, statusFilter]);

  const countStatus = (status) =>
    claims.filter((claim) => claim.status === status).length;

  const formatAmount = (amount) =>
    Number(amount || 0).toLocaleString("en-IN", {
      style: "currency",
      currency: "INR",
      maximumFractionDigits: 2,
    });

  const formatDate = (date) => {
    if (!date) return "—";
    const parsed = new Date(`${date}T00:00:00`);
    return Number.isNaN(parsed.getTime())
      ? date
      : parsed.toLocaleDateString("en-IN");
  };

  const statusClass = (status) =>
    String(status || "pending")
      .toLowerCase()
      .replace(/\s+/g, "-");

  return (
    <div className="claims-page">
      <header className="claims-header">
        <div>
          <div className="claims-eyebrow">CLAIMS OPERATIONS / MANAGEMENT</div>
          <h1>Claims Management</h1>
          <p className="claims-subtitle">
            Manage insurance claims, monitor progress and maintain claim records.
          </p>
        </div>

        <button className="claims-primary" onClick={openAddForm}>
          + Create New Claim
        </button>
      </header>

      {message && (
        <div className={`claims-message ${messageType}`}>
          {message}
        </div>
      )}

      {error && (
        <div className="claims-message error">
          {error}
          <button
            className="claims-secondary"
            style={{ marginLeft: 12 }}
            onClick={loadClaims}
          >
            Retry
          </button>
        </div>
      )}

      <section className="claims-kpi-grid">
        <div className="claims-kpi">
          <span className="claims-kpi-icon">▤</span>
          <div className="claims-kpi-label">TOTAL CLAIMS</div>
          <div className="claims-kpi-value">{claims.length}</div>
          <div className="claims-kpi-foot">All recorded claims</div>
        </div>

        <div className="claims-kpi">
          <span className="claims-kpi-icon">◷</span>
          <div className="claims-kpi-label">SUBMITTED</div>
          <div className="claims-kpi-value">{countStatus("Submitted")}</div>
          <div className="claims-kpi-foot">Awaiting processing</div>
        </div>

        <div className="claims-kpi">
          <span className="claims-kpi-icon">◉</span>
          <div className="claims-kpi-label">UNDER REVIEW</div>
          <div className="claims-kpi-value">{countStatus("Under Review")}</div>
          <div className="claims-kpi-foot">Currently being reviewed</div>
        </div>

        <div className="claims-kpi">
          <span className="claims-kpi-icon">✓</span>
          <div className="claims-kpi-label">APPROVED</div>
          <div className="claims-kpi-value">{countStatus("Approved")}</div>
          <div className="claims-kpi-foot">Approved claim records</div>
        </div>
      </section>

      {showForm && (
        <section className="claims-form-panel">
          <div className="claims-form-heading">
            <div>
              <h2>{editingId !== null ? "Update Claim" : "Create New Claim"}</h2>
              <p>Enter the claim information in the sections below.</p>
            </div>
            <button className="claims-secondary" type="button" onClick={closeForm}>
              Close
            </button>
          </div>

          <form className="claims-form" onSubmit={handleSubmit}>
            <div className="claims-form-section-title">Claim information</div>

            <div className="claims-form-grid">
              <div className="claims-field">
                <label htmlFor="claim_number">Claim Number *</label>
                <input
                  id="claim_number"
                  name="claim_number"
                  value={form.claim_number}
                  onChange={handleChange}
                  placeholder="Example: CLM-9003"
                  required
                />
              </div>

              <div className="claims-field">
                <label htmlFor="policy_id">Policy ID *</label>
                <input
                  id="policy_id"
                  name="policy_id"
                  type="number"
                  min="1"
                  value={form.policy_id}
                  onChange={handleChange}
                  placeholder="Enter existing policy ID"
                  required
                />
              </div>

              <div className="claims-field">
                <label htmlFor="incident_date">Incident Date *</label>
                <input
                  id="incident_date"
                  name="incident_date"
                  type="date"
                  value={form.incident_date}
                  onChange={handleChange}
                  required
                />
              </div>

              <div className="claims-field">
                <label htmlFor="filed_date">Filed Date</label>
                <input
                  id="filed_date"
                  name="filed_date"
                  type="date"
                  value={form.filed_date}
                  onChange={handleChange}
                />
              </div>

              <div className="claims-field">
                <label htmlFor="claim_amount">Claim Amount (₹) *</label>
                <input
                  id="claim_amount"
                  name="claim_amount"
                  type="number"
                  min="0.01"
                  step="0.01"
                  value={form.claim_amount}
                  onChange={handleChange}
                  placeholder="Enter claim amount"
                  required
                />
              </div>

              <div className="claims-field">
                <label htmlFor="status">Claim Status</label>
                <select
                  id="status"
                  name="status"
                  value={form.status}
                  onChange={handleChange}
                >
                  <option value="Submitted">Submitted</option>
                  <option value="Under Review">Under Review</option>
                  <option value="Approved">Approved</option>
                  <option value="Rejected">Rejected</option>
                  <option value="Pending">Pending</option>
                </select>
              </div>

              <div className="claims-field full">
                <label htmlFor="description">Claim Description</label>
                <textarea
                  id="description"
                  name="description"
                  value={form.description}
                  onChange={handleChange}
                  placeholder="Enter a short description of the claim..."
                />
              </div>
            </div>

            <div className="claims-form-actions">
              <button className="claims-save" type="submit" disabled={saving}>
                {saving
                  ? "Saving..."
                  : editingId !== null
                    ? "Save Changes"
                    : "Create Claim"}
              </button>
              <button className="claims-cancel" type="button" onClick={closeForm}>
                Cancel
              </button>
            </div>
          </form>
        </section>
      )}

      <section className="claims-toolbar">
        <div className="claims-search">
          <input
            type="search"
            placeholder="Search claim number, policy ID or status..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <select
          aria-label="Filter claims by status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
        >
          <option value="All">All statuses</option>
          <option value="Submitted">Submitted</option>
          <option value="Under Review">Under Review</option>
          <option value="Approved">Approved</option>
          <option value="Rejected">Rejected</option>
          <option value="Pending">Pending</option>
        </select>

        <button className="claims-secondary" onClick={loadClaims}>
          ↻ Refresh
        </button>
      </section>

      <section className="claims-table-panel">
        <div className="claims-table-heading">
          <div>
            <h2>Claims Register</h2>
            <p>Review and manage your recorded insurance claims.</p>
          </div>
          <span className="claims-record-count">
            {filteredClaims.length} RECORDS
          </span>
        </div>

        {loading ? (
          <div className="claims-loading">Loading claims...</div>
        ) : error ? (
          <div className="claims-empty">Claims data is not available.</div>
        ) : filteredClaims.length === 0 ? (
          <div className="claims-empty">
            No claims found. Try changing your search or filters.
          </div>
        ) : (
          <div className="claims-table-scroll">
            <table className="claims-data-table">
              <thead>
                <tr>
                  <th>Claim Number</th>
                  <th>Policy ID</th>
                  <th>Incident Date</th>
                  <th>Claim Amount</th>
                  <th>Status</th>
                  <th>Filed Date</th>
                  <th>Actions</th>
                </tr>
              </thead>

              <tbody>
                {filteredClaims.map((claim) => (
                  <tr key={claim.claim_id}>
                    <td className="claims-id">{claim.claim_number}</td>
                    <td>{claim.policy_id}</td>
                    <td>{formatDate(claim.incident_date)}</td>
                    <td className="claims-amount">
                      {formatAmount(claim.claim_amount)}
                    </td>
                    <td>
                      <span className={`claims-status ${statusClass(claim.status)}`}>
                        {claim.status}
                      </span>
                    </td>
                    <td>{formatDate(claim.filed_date)}</td>
                    <td>
                      <div className="claims-actions">
                        <button
                          className="claims-edit"
                          onClick={() => openEditForm(claim)}
                        >
                          Edit
                        </button>
                        <button
                          className="claims-delete"
                          onClick={() =>
                            handleDelete(claim.claim_id, claim.claim_number)
                          }
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

export default Claims;
