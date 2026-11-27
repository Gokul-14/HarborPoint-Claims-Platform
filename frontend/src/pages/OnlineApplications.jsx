import { useCallback, useEffect, useState } from "react";
import {
  getApplications,
  getApplication,
  reviewApplication,
} from "../services/applicationsService";

function OnlineApplications() {
  const [applications, setApplications] = useState([]);
  const [selected, setSelected] = useState(null);
  const [remarks, setRemarks] = useState("");
  const [filter, setFilter] = useState("All");
  const [loading, setLoading] = useState(true);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const loadApplications = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const response = await getApplications();
      setApplications(response.data.applications || []);
    } catch (err) {
      setError(
        err.response?.data?.error ||
        "Unable to load online applications."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadApplications();
  }, [loadApplications]);

  const openApplication = async (id) => {
    setDetailsLoading(true);
    setError("");
    setMessage("");

    try {
      const response = await getApplication(id);
      setSelected(response.data.application);
      setRemarks(response.data.application.admin_remarks || "");
    } catch (err) {
      setError(
        err.response?.data?.error ||
        "Unable to load application details."
      );
    } finally {
      setDetailsLoading(false);
    }
  };

  const handleReview = async (status) => {
    if (!selected) return;

    if (status === "Rejected" && !remarks.trim()) {
      setError("Please enter a rejection reason before rejecting.");
      return;
    }

    const confirmed = window.confirm(
      `Are you sure you want to mark ${selected.application_number} as ${status}?`
    );

    if (!confirmed) return;

    setSaving(true);
    setError("");
    setMessage("");

    try {
      const response = await reviewApplication(
        selected.application_id,
        {
          status,
          admin_remarks: remarks.trim(),
        }
      );

      setSelected(response.data.application);
      setRemarks(response.data.application.admin_remarks || "");
      setMessage(response.data.message || "Application updated.");
      await loadApplications();
    } catch (err) {
      setError(
        err.response?.data?.error ||
        "Unable to update application."
      );
    } finally {
      setSaving(false);
    }
  };

  const filteredApplications = applications.filter((application) =>
    filter === "All" ? true : application.status === filter
  );

  const statusClass = (status) => {
    if (status === "Approved") return "online-app-approved";
    if (status === "Rejected") return "online-app-rejected";
    if (status === "Under Review") return "online-app-review";
    return "online-app-pending";
  };

  const formatLabel = (key) =>
    key.replaceAll("_", " ").replace(/\b\w/g, (char) => char.toUpperCase());

  const formatValue = (value) => {
    if (value === null || value === undefined || value === "") return "—";
    if (typeof value === "object") return JSON.stringify(value);
    return String(value);
  };

  return (
    <div className="online-applications-page">
      <div className="online-applications-heading">
        <div>
          <h2>Online Applications</h2>
          <p>Review insurance applications submitted by clients.</p>
        </div>
        <button
          className="online-app-refresh"
          onClick={loadApplications}
          disabled={loading}
        >
          ↻ Refresh
        </button>
      </div>

      <div className="online-app-stat-grid">
        <div className="online-app-stat">
          <span>Total Applications</span>
          <strong>{applications.length}</strong>
        </div>
        <div className="online-app-stat">
          <span>Pending</span>
          <strong>{applications.filter((a) => a.status === "Pending").length}</strong>
        </div>
        <div className="online-app-stat">
          <span>Under Review</span>
          <strong>{applications.filter((a) => a.status === "Under Review").length}</strong>
        </div>
        <div className="online-app-stat">
          <span>Approved</span>
          <strong>{applications.filter((a) => a.status === "Approved").length}</strong>
        </div>
        <div className="online-app-stat">
          <span>Rejected</span>
          <strong>{applications.filter((a) => a.status === "Rejected").length}</strong>
        </div>
      </div>

      {error && <div className="online-app-alert online-app-alert-error">{error}</div>}
      {message && <div className="online-app-alert online-app-alert-success">{message}</div>}

      <section className="online-app-panel">
        <div className="online-app-panel-heading">
          <div>
            <h3>Submitted Applications</h3>
            <p>Select an applicant to inspect the complete application.</p>
          </div>
          <select
            value={filter}
            onChange={(event) => setFilter(event.target.value)}
            aria-label="Filter applications by status"
          >
            <option value="All">All Statuses</option>
            <option value="Pending">Pending</option>
            <option value="Under Review">Under Review</option>
            <option value="Approved">Approved</option>
            <option value="Rejected">Rejected</option>
          </select>
        </div>

        {loading ? (
          <p className="online-app-empty">Loading applications...</p>
        ) : filteredApplications.length === 0 ? (
          <p className="online-app-empty">No applications found.</p>
        ) : (
          <div className="online-app-table-wrap">
            <table className="online-app-table">
              <thead>
                <tr>
                  <th>Application Number</th>
                  <th>Applicant</th>
                  <th>Insurance Type</th>
                  <th>Submitted</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {filteredApplications.map((application) => (
                  <tr key={application.application_id}>
                    <td>{application.application_number}</td>
                    <td>
                      <button
                        className="online-app-name-button"
                        onClick={() => openApplication(application.application_id)}
                      >
                        {application.applicant_name}
                      </button>
                      <small>{application.applicant_email}</small>
                    </td>
                    <td>{application.insurance_type}</td>
                    <td>
                      {application.created_at
                        ? new Date(application.created_at).toLocaleDateString("en-IN")
                        : "—"}
                    </td>
                    <td>
                      <span className={`online-app-status ${statusClass(application.status)}`}>
                        {application.status}
                      </span>
                    </td>
                    <td>
                      <button
                        className="online-app-view-button"
                        onClick={() => openApplication(application.application_id)}
                      >
                        View
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {detailsLoading && (
        <section className="online-app-panel">
          <p className="online-app-empty">Loading application details...</p>
        </section>
      )}

      {selected && !detailsLoading && (
        <section className="online-app-panel online-app-detail-panel">
          <div className="online-app-panel-heading">
            <div>
              <h3>Application Details</h3>
              <p>{selected.application_number}</p>
            </div>
            <span className={`online-app-status ${statusClass(selected.status)}`}>
              {selected.status}
            </span>
          </div>

          <h4>Applicant Information</h4>
          <div className="online-app-detail-grid">
            <Detail label="Application Number" value={selected.application_number} />
            <Detail label="Applicant Name" value={selected.applicant_name} />
            <Detail label="Email Address" value={selected.applicant_email} />
            <Detail label="Phone Number" value={selected.applicant_phone} />
            <Detail label="Insurance Type" value={selected.insurance_type} />
            <Detail label="Customer Code" value={selected.customer_code} />
            <Detail label="Client Username" value={selected.username} />
            <Detail label="Application Status" value={selected.status} />
            <Detail
              label="Submitted Date"
              value={selected.created_at
                ? new Date(selected.created_at).toLocaleString("en-IN")
                : "—"}
            />
            <Detail
              label="Last Reviewed"
              value={selected.reviewed_at
                ? new Date(selected.reviewed_at).toLocaleString("en-IN")
                : "Not reviewed"}
            />
            <Detail label="Reviewed By" value={selected.reviewer_name} />
          </div>

          <h4>Insurance-Specific Information</h4>
          <div className="online-app-detail-grid">
            {Object.entries(selected.application_data || {}).length === 0 ? (
              <p>No additional details submitted.</p>
            ) : (
              Object.entries(selected.application_data || {}).map(([key, value]) => (
                <Detail key={key} label={formatLabel(key)} value={formatValue(value)} />
              ))
            )}
          </div>

          <h4>Administrator Review</h4>
          <label className="online-app-remarks">
            Review Remarks
            <textarea
              rows={4}
              value={remarks}
              onChange={(event) => setRemarks(event.target.value)}
              placeholder="Enter review comments or rejection reason..."
            />
          </label>

          <div className="online-app-review-actions">
            <button
              onClick={() => handleReview("Under Review")}
              disabled={saving}
              className="online-app-review-button"
            >
              Mark Under Review
            </button>
            <button
              onClick={() => handleReview("Approved")}
              disabled={saving}
              className="online-app-approve-button"
            >
              Approve
            </button>
            <button
              onClick={() => handleReview("Rejected")}
              disabled={saving}
              className="online-app-reject-button"
            >
              Reject
            </button>
          </div>
          {saving && <p className="online-app-empty">Saving review...</p>}
        </section>
      )}
    </div>
  );
}

function Detail({ label, value }) {
  return (
    <div className="online-app-detail-item">
      <span>{label}</span>
      <strong>{value || "—"}</strong>
    </div>
  );
}

export default OnlineApplications;
