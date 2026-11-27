import { useEffect, useMemo, useState } from "react";
import {
  getClaims,
  createClaim,
  updateClaim,
  deleteClaim,
  assignClaim
} from "../services/claimsService";
import "../styles/Claims.css";
import { getCustomers, createCustomer } from "../services/customersService";

const emptyForm = {
  claim_number: "",
  customer_id: "",
  policy_id: "",
  incident_date: "",
  filed_date: "",
  claim_amount: "",
  description: "",
  status: "Submitted",
};

function Claims() {
  const [claims, setClaims] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [newCustomer, setNewCustomer] = useState({ customer_name: "", email: "", phone: "", address: "" });
  const [showCustomerFields, setShowCustomerFields] = useState(false);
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
  const [uploadFiles, setUploadFiles] = useState({
    vehicle_damage_1: null,
    vehicle_damage_2: null,
    medical_image_1: null,
    medical_image_2: null,
    medical_report: null,
  });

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
      try {
        const customerResponse = await getCustomers();
        setCustomers(customerResponse.data.customers || []);
      } catch (customerError) {
        console.error("Customer loading error:", customerError);
      }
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
    if (name === "policy_id") {
      setUploadFiles({
        vehicle_damage_1: null,
        vehicle_damage_2: null,
        medical_image_1: null,
        medical_image_2: null,
        medical_report: null,
      });
    }
  };

  const showNotice = (text, type = "success") => {
    setMessage(text);
    setMessageType(type);
  };

  const openAddForm = () => {
    setEditingId(null);
    setUploadFiles({
      vehicle_damage_1: null,
      vehicle_damage_2: null,
      medical_image_1: null,
      medical_image_2: null,
      medical_report: null,
    });
    setForm(emptyForm);
    setMessage("");
    setShowForm(true);
  };

  const openEditForm = (claim) => {
    setUploadFiles({
      vehicle_damage_1: null,
      vehicle_damage_2: null,
      medical_image_1: null,
      medical_image_2: null,
      medical_report: null,
    });
    setEditingId(claim.claim_id);
    setForm({
      claim_number: claim.claim_number || "",
      customer_id: claim.customer_id || "",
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

  const handleCreateCustomer = async () => {
    if (!newCustomer.customer_name.trim()) {
      showNotice("Enter customer name.", "error");
      return;
    }
    try {
      const response = await createCustomer(newCustomer);
      const customer = response.data.customer;
      setCustomers((old) => [customer, ...old]);
      setForm((old) => ({ ...old, customer_id: String(customer.customer_id) }));
      setNewCustomer({ customer_name: "", email: "", phone: "", address: "" });
      setShowCustomerFields(false);
      showNotice(`Customer ${customer.customer_code} created. Now select a policy for this customer.`);
    } catch (err) {
      showNotice(err.response?.data?.error || "Unable to create customer.", "error");
    }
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
        const payload = new FormData();
        Object.entries(data).forEach(([key, value]) => {
          if (value !== null && value !== undefined) payload.append(key, String(value));
        });

        Object.entries(uploadFiles).forEach(([key, file]) => {
          if (file) payload.append(key, file);
        });

        await createClaim(payload);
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

  const handleDone = async (claim) => {
    const confirmed = window.confirm(
      `Mark ${claim.claim_number} as Done and assign it to an available adjuster?`
    );
    if (!confirmed) return;

    try {
      const response = await assignClaim(claim.claim_id);
      showNotice(response.data.message || "Claim assigned successfully.");
      await loadClaims();
    } catch (err) {
      showNotice(
        err.response?.data?.error || "Unable to assign this claim.",
        "error"
      );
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

  const selectedCustomer = customers.find(
    (customer) => String(customer.customer_id) === String(form.customer_id)
  );
  const customerPolicies = selectedCustomer?.policies || [];
  const selectedPolicy = customerPolicies.find(
    (policy) => String(policy.policy_id) === String(form.policy_id)
  );
  const selectedPolicyType = selectedPolicy?.policy_type || "";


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
            {editingId === null && (
              <>
                <div className="claims-form-section-title">Customer information</div>
                <div className="claims-field">
                  <label htmlFor="customer_id">Select Customer</label>
                  <select
                    id="customer_id"
                    value={form.customer_id}
                    onChange={(e) => {
                      setForm((old) => ({ ...old, customer_id: e.target.value, policy_id: "" }));
                      setUploadFiles({
                        vehicle_damage_1: null,
                        vehicle_damage_2: null,
                        medical_image_1: null,
                        medical_image_2: null,
                        medical_report: null,
                      });
                    }}
                  >
                    <option value="">Select existing customer</option>
                    {customers.map((customer) => (
                      <option key={customer.customer_id} value={customer.customer_id}>
                        {customer.customer_code} - {customer.customer_name}
                      </option>
                    ))}
                  </select>
                </div>
                <button type="button" className="claims-secondary" onClick={() => setShowCustomerFields((v) => !v)}>
                  + Add Customer
                </button>
                {showCustomerFields && (
                  <div className="claims-form-grid">
                    {[
                      ["customer_name", "Customer Name"],
                      ["email", "Email"],
                      ["phone", "Phone"],
                      ["address", "Address"],
                    ].map(([name, label]) => (
                      <div className="claims-field" key={name}>
                        <label>{label}</label>
                        <input
                          value={newCustomer[name]}
                          onChange={(e) => setNewCustomer((old) => ({ ...old, [name]: e.target.value }))}
                          required={name === "customer_name"}
                        />
                      </div>
                    ))}
                    <button type="button" className="claims-save" onClick={handleCreateCustomer}>Save Customer</button>
                  </div>
                )}
              </>
            )}
            <div className="claims-form-section-title">Claim information</div>

            <div className="claims-form-grid">
              <div className="claims-field">
                <label>Claim ID</label>
                <input value={editingId !== null ? form.claim_number : "Generated automatically when saved"} readOnly />
              </div>

              <div className="claims-field">
                <label htmlFor="policy_id">Policy ID *</label>
                <select
                  id="policy_id"
                  name="policy_id"
                  value={form.policy_id}
                  onChange={handleChange}
                  required
                >
                  <option value="">Select Policy</option>
                  {customerPolicies.map((policy) => (
                    <option key={policy.policy_id} value={policy.policy_id}>
                      {policy.policy_number} - {policy.policy_type}
                    </option>
                  ))}
                </select>
                {form.customer_id && customerPolicies.length === 0 && (
                  <small>No policies found for this customer. Create a policy first in Policies Management.</small>
                )}
              </div>

              {editingId === null && selectedPolicyType === "Vehicle" && (
                <div className="claims-form-grid full">
                  <div className="claims-form-section-title">Vehicle damage evidence</div>
                  {[1, 2].map((number) => {
                    const field = `vehicle_damage_${number}`;
                    return (
                      <div className="claims-field" key={field}>
                        <label htmlFor={field}>Vehicle damage image {number} *</label>
                        <input
                          id={field}
                          type="file"
                          accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                          required
                          onChange={(e) => setUploadFiles((old) => ({ ...old, [field]: e.target.files?.[0] || null }))}
                        />
                        <small>JPG, PNG or WEBP. Maximum 5 MB.</small>
                      </div>
                    );
                  })}
                </div>
              )}

              {editingId === null && selectedPolicyType === "Health" && (
                <div className="claims-form-grid full">
                  <div className="claims-form-section-title">Medical evidence</div>
                  {[1, 2].map((number) => {
                    const field = `medical_image_${number}`;
                    return (
                      <div className="claims-field" key={field}>
                        <label htmlFor={field}>Medical image {number} *</label>
                        <input
                          id={field}
                          type="file"
                          accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                          required
                          onChange={(e) => setUploadFiles((old) => ({ ...old, [field]: e.target.files?.[0] || null }))}
                        />
                        <small>JPG, PNG or WEBP. Maximum 5 MB.</small>
                      </div>
                    );
                  })}
                  <div className="claims-field">
                    <label htmlFor="medical_report">Medical report (image or PDF) *</label>
                    <input
                      id="medical_report"
                      type="file"
                      accept=".jpg,.jpeg,.png,.webp,.pdf,image/jpeg,image/png,image/webp,application/pdf"
                      required
                      onChange={(e) => setUploadFiles((old) => ({ ...old, medical_report: e.target.files?.[0] || null }))}
                    />
                    <small>JPG, PNG, WEBP or PDF. Maximum 10 MB for PDF.</small>
                  </div>
                </div>
              )}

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
            placeholder="Search Claim ID, policy ID or status..."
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
                  <th>Claim ID</th>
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
                          className="claims-edit"
                          type="button"
                          onClick={() => handleDone(claim)}
                          disabled={claim.status === "Assigned"}
                        >
                          {claim.status === "Assigned" ? "Assigned" : "Done"}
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
