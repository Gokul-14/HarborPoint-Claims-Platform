import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  getClaims,
  createClaim,
  updateClaim,
  deleteClaim,
  assignClaim
} from "../services/claimsService";
import {
  getPaymentRequests,
  approvePaymentRequest,
  getPaymentRequestDocument,
  getPaymentRequestDetails,
  updatePaymentRequest,
} from "../services/paymentsService";
import { getTaskUpload } from "../services/tasksService";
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

const policyDetailFields = {
  Vehicle: [
    ["registration_number", "Vehicle Registration Number"],
    ["vehicle_make", "Vehicle Make"],
    ["vehicle_model", "Vehicle Model"],
    ["vehicle_year", "Manufacturing Year"],
    ["owner_name", "Vehicle Owner"],
    ["rc_number", "RC Number"],
  ],
  Health: [
    ["patient_name", "Patient Name"],
    ["date_of_birth", "Date of Birth"],
    ["medical_document", "Medical Document Reference"],
    ["hospital_name", "Hospital Name"],
  ],
};


function Claims() {
  const currentUser = JSON.parse(sessionStorage.getItem("user") || "{}");
  const isAdmin = currentUser.role === "Admin";
  const isClaims = currentUser.role === "Claims";
  const canViewPaymentRequests = isAdmin || isClaims;
  const [claims, setClaims] = useState([]);
  const [pendingPaymentRequests, setPendingPaymentRequests] = useState([]);
  const [approvedPaymentRequests, setApprovedPaymentRequests] = useState([]);
  const [searchParams] = useSearchParams();
  const paymentTabParam = searchParams.get("paymentTab");
  const selectedPaymentTab =
    paymentTabParam === "Approved"
      ? "Approved"
      : paymentTabParam === "Pending"
        ? "Pending"
        : "ClaimsRegister";
  const [paymentRequestsLoading, setPaymentRequestsLoading] = useState(false);
  const [approvingRequestId, setApprovingRequestId] = useState(null);
  const [paymentRequestPanel, setPaymentRequestPanel] = useState(null);
  const [paymentRequestDetails, setPaymentRequestDetails] = useState(null);
  const [paymentRequestLoading, setPaymentRequestLoading] = useState(false);
  const [paymentRequestSaving, setPaymentRequestSaving] = useState(false);
  const [paymentRequestPhotos, setPaymentRequestPhotos] = useState({});
  const [paymentRequestForm, setPaymentRequestForm] = useState({
    amount: "",
    payment_date: "",
    payment_method: "Bank Transfer",
    payment_status: "Pending",
    payment_document: null,
  });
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
  const [selectedPolicyIds, setSelectedPolicyIds] = useState([]);
  const [policyDetails, setPolicyDetails] = useState({});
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

  const loadPaymentRequests = async () => {
    if (!canViewPaymentRequests) return;

    setPaymentRequestsLoading(true);

    try {
      const response = await getPaymentRequests();
      const records = Array.isArray(response.data) ? response.data : [];

      setPendingPaymentRequests(
        records.filter(
          (item) => String(item.request_status || "").toLowerCase() === "pending"
        )
      );
      setApprovedPaymentRequests(
        records.filter(
          (item) => String(item.request_status || "").toLowerCase() === "approved"
        )
      );
    } catch (err) {
      console.error("Payment approval requests loading error:", err);
    } finally {
      setPaymentRequestsLoading(false);
    }
  };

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
      if (canViewPaymentRequests) {
        await loadPaymentRequests();
      }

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
      setUploadFiles({});
    }
  };

  const showNotice = (text, type = "success") => {
    setMessage(text);
    setMessageType(type);
  };

  const openAddForm = () => {
    setEditingId(null);
    setSelectedPolicyIds([]);
    setPolicyDetails({});
    setUploadFiles({});
    setForm(emptyForm);
    setMessage("");
    setShowForm(true);
  };

  const openEditForm = (claim) => {
    setSelectedPolicyIds([String(claim.policy_id)]);
    setUploadFiles({});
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
    setSelectedPolicyIds([]);
    setPolicyDetails({});
    setUploadFiles({});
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
        const policyIds = selectedPolicyIds.filter(Boolean);
        if (!policyIds.length) {
          throw new Error("Please select at least one policy.");
        }
        if (policyIds.length !== new Set(policyIds).size) {
          throw new Error("Please do not select the same policy more than once.");
        }

        const policyDetailsPayload = policyIds.map((policyId) => {
          const details = policyDetails[String(policyId)] || {};

          if (!details.incident_date) {
            throw new Error(`Please enter the incident date for policy ${policyId}.`);
          }
          if (!details.claim_amount || Number(details.claim_amount) <= 0) {
            throw new Error(`Please enter a valid claim amount for policy ${policyId}.`);
          }

          return {
            policy_id: Number(policyId),
            incident_date: details.incident_date,
            filed_date: details.filed_date || "",
            claim_amount: Number(details.claim_amount),
            status: details.status || "Submitted",
            description: details.description || ""
          };
        });

        const payload = new FormData();
        payload.append("policy_ids", JSON.stringify(policyIds));
        payload.append("policy_claim_details", JSON.stringify(policyDetailsPayload));

        Object.entries(uploadFiles).forEach(([key, file]) => {
          if (file) payload.append(key, file);
        });

        await createClaim(payload);
        showNotice(`${policyIds.length} claim record(s) created successfully.`);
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

  const handleApprovePayment = async (request) => {
    const confirmed = window.confirm(
      `Mark ${request.claim_number} as Approved and move ${formatAmount(request.amount)} to Payments?`
    );

    if (!confirmed) return;

    setApprovingRequestId(request.request_id);

    try {
      const response = await approvePaymentRequest(request.request_id);
      showNotice(
        response.data.message || "Payment approved and created successfully."
      );
      await loadPaymentRequests();
    } catch (err) {
      showNotice(
        err.response?.data?.error || "Unable to approve this payment request.",
        "error"
      );
      await loadPaymentRequests();
    } finally {
      setApprovingRequestId(null);
    }
  };

  const handlePaymentRequestDocument = async (request) => {
    try {
      const response = await getPaymentRequestDocument(request.request_id);
      const fileUrl = window.URL.createObjectURL(
        new Blob([response.data], {
          type: request.mime_type || "application/octet-stream",
        })
      );

      const link = document.createElement("a");
      link.href = fileUrl;
      link.download = request.original_filename || "payment-document";
      document.body.appendChild(link);
      link.click();
      link.remove();

      window.URL.revokeObjectURL(fileUrl);
    } catch (err) {
      showNotice(
        err.response?.data?.error || "Unable to download payment document.",
        "error"
      );
    }
  };


  const clearPaymentRequestPhotos = () => {
    Object.values(paymentRequestPhotos).forEach((url) => {
      if (url) window.URL.revokeObjectURL(url);
    });
    setPaymentRequestPhotos({});
  };

  const openPaymentRequestPanel = async (request, mode = "view") => {
    clearPaymentRequestPhotos();
    setPaymentRequestPanel({ mode });
    setPaymentRequestDetails(null);
    setPaymentRequestLoading(true);
    setPaymentRequestForm({
      amount: request.amount ?? "",
      payment_date: request.payment_date
        ? String(request.payment_date).slice(0, 10)
        : "",
      payment_method: request.payment_method || "Bank Transfer",
      payment_status: request.requested_payment_status || "Pending",
      payment_document: null,
    });

    try {
      const response = await getPaymentRequestDetails(request.request_id);
      const details = response.data;
      setPaymentRequestDetails(details);

      const task = details.task || {};
      const photos = {};

      if (task.adjuster_photo_url) {
        try {
          const photo = await getTaskUpload(task.task_id, "adjuster");
          photos.adjuster = window.URL.createObjectURL(
            new Blob([photo.data])
          );
        } catch (error) {
          console.error("Unable to load adjuster photo:", error);
        }
      }

      if (task.vehicle_inspection_photo_url) {
        try {
          const photo = await getTaskUpload(task.task_id, "vehicle");
          photos.vehicle = window.URL.createObjectURL(
            new Blob([photo.data])
          );
        } catch (error) {
          console.error("Unable to load vehicle photo:", error);
        }
      }

      setPaymentRequestPhotos(photos);
    } catch (err) {
      setPaymentRequestPanel(null);
      showNotice(
        err.response?.data?.error || "Unable to load payment request details.",
        "error"
      );
    } finally {
      setPaymentRequestLoading(false);
    }
  };

  const closePaymentRequestPanel = () => {
    clearPaymentRequestPhotos();
    setPaymentRequestPanel(null);
    setPaymentRequestDetails(null);
  };

  const handlePaymentRequestSave = async (event) => {
    event.preventDefault();

    if (!paymentRequestDetails?.request?.request_id) return;

    const formData = new FormData();
    formData.append("amount", paymentRequestForm.amount);
    formData.append("payment_date", paymentRequestForm.payment_date);
    formData.append("payment_method", paymentRequestForm.payment_method);
    formData.append("payment_status", paymentRequestForm.payment_status);

    if (paymentRequestForm.payment_document) {
      formData.append(
        "payment_document",
        paymentRequestForm.payment_document
      );
    }

    setPaymentRequestSaving(true);

    try {
      await updatePaymentRequest(
        paymentRequestDetails.request.request_id,
        formData
      );

      showNotice("Payment request updated successfully. No payment was created.");
      await loadPaymentRequests();
      closePaymentRequestPanel();
    } catch (err) {
      showNotice(
        err.response?.data?.error || "Unable to update payment request.",
        "error"
      );
    } finally {
      setPaymentRequestSaving(false);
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

        {isAdmin && (
          <button className="claims-primary" onClick={openAddForm}>
            + Create New Claim
          </button>
        )}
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

      {canViewPaymentRequests && (!isClaims || selectedPaymentTab !== "ClaimsRegister") && (
        <section className="claims-table-panel" style={{ marginBottom: 24 }}>
          <div className="claims-table-heading">
            <div>
              <h2>
                {isClaims && selectedPaymentTab === "Approved"
                  ? "Approved Payment Requests"
                  : "Pending Payment Approvals"}
              </h2>
              <p>Review payment requests submitted from Adjuster tasks.</p>
            </div>
            <span className="claims-record-count">
              {isClaims && selectedPaymentTab === "Approved"
                ? `${approvedPaymentRequests.length} APPROVED`
                : `${pendingPaymentRequests.length} PENDING`}
            </span>
          </div>


          {paymentRequestsLoading ? (
            <div className="claims-loading">Loading payment requests...</div>
          ) : (isClaims && selectedPaymentTab === "Approved"
                ? approvedPaymentRequests
                : pendingPaymentRequests).length === 0 ? (
            <div className="claims-empty">
              {isClaims && selectedPaymentTab === "Approved"
                ? "No approved payment requests."
                : "No pending payment approval requests."}
            </div>
          ) : (
            <div className="claims-table-scroll">
              <table className="claims-data-table">
                <thead>
                  <tr>
                    <th>ID</th>
                    <th>Claim Number</th>
                    <th>Amount</th>
                    <th>Payment Method</th>
                    <th>Claim Status</th>
                    <th>Payment Document</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {(isClaims && selectedPaymentTab === "Approved"
                    ? approvedPaymentRequests
                    : pendingPaymentRequests).map((request) => {
                    const claimApproved =
                      String(request.claim_status || "").toLowerCase() === "approved";

                    return (
                      <tr key={request.request_id}>
                        <td>{request.request_id}</td>
                        <td className="claims-id">
                          {request.claim_number || request.claim_id}
                        </td>
                        <td className="claims-amount">
                          {formatAmount(request.amount)}
                        </td>
                        <td>{request.payment_method}</td>
                        <td>
                          <span className={`claims-status ${statusClass(request.claim_status)}`}>
                            {request.claim_status || "Unknown"}
                          </span>
                        </td>
                        <td>
                          {request.original_filename ? (
                            <button
                              type="button"
                              className="claims-edit"
                              onClick={() => handlePaymentRequestDocument(request)}
                            >
                              Download
                            </button>
                          ) : (
                            "—"
                          )}
                        </td>
                        <td>
                          <div className="claims-actions">
                            <button
                              type="button"
                              className="claims-secondary"
                              onClick={() => openPaymentRequestPanel(request, "view")}
                            >
                              View
                            </button>
                            {isAdmin && (
                              <button
                                type="button"
                                className="claims-edit"
                                onClick={() => openPaymentRequestPanel(request, "edit")}
                              >
                                Edit
                              </button>
                            )}
                            {isAdmin && (
                              <button
                                type="button"
                                className="claims-edit"
                                disabled={approvingRequestId === request.request_id}
                                onClick={() => handleApprovePayment(request)}
                                title="Approve claim and move payment to Payments"
                              >
                                {approvingRequestId === request.request_id
                                  ? "Processing..."
                                  : "Done"}
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}


      {canViewPaymentRequests && paymentRequestPanel && (!isClaims || selectedPaymentTab !== "ClaimsRegister") && (
        <section className="claims-form-panel" style={{ marginBottom: 24 }}>
          <div className="claims-form-heading">
            <div>
              <h2>
                {paymentRequestPanel.mode === "edit"
                  ? "Edit Payment Approval Request"
                  : "Payment Approval Request Details"}
              </h2>
              <p>
                Review the complete task and claim information. Saving edits
                does not create an actual payment.
              </p>
            </div>
            <button
              type="button"
              className="claims-secondary"
              onClick={closePaymentRequestPanel}
            >
              Close
            </button>
          </div>

          {paymentRequestLoading || !paymentRequestDetails ? (
            <div className="claims-loading">Loading complete details...</div>
          ) : (
            <>
              {(() => {
                const request = paymentRequestDetails.request || {};
                const task = paymentRequestDetails.task || {};
                const claim = task.claim || {};
                const customer = task.customer || {};
                const policy = task.policy || {};
                const adjuster = task.adjuster || {};

                const detail = (label, value) => (
                  <div className="claims-field" key={label}>
                    <label>{label}</label>
                    <div style={{
                      padding: "10px 12px",
                      background: "#0b1728",
                      border: "1px solid #29394f",
                      borderRadius: 7,
                      minHeight: 38,
                      overflowWrap: "anywhere",
                    }}>
                      {value === null || value === undefined || value === ""
                        ? "—"
                        : String(value)}
                    </div>
                  </div>
                );

                return (
                  <>
                    <div className="claims-form-section-title">Payment request</div>
                    <div className="claims-form-grid">
                      {detail("Request ID", request.request_id)}
                      {detail("Task ID", request.task_id)}
                      {detail("Claim Number", request.claim_number || claim.claim_number)}
                      {detail("Request Status", request.request_status)}
                      {detail("Claim Status", request.claim_status || claim.status)}
                      {detail("Task Status", request.task_status || task.status)}
                    </div>

                    {isAdmin && paymentRequestPanel.mode === "edit" ? (
                      <form className="claims-form" onSubmit={handlePaymentRequestSave}>
                        <div className="claims-form-section-title">Edit payment information</div>
                        <div className="claims-form-grid">
                          <div className="claims-field">
                            <label htmlFor="request_amount">Amount (₹)</label>
                            <input
                              id="request_amount"
                              type="number"
                              min="0.01"
                              step="0.01"
                              required
                              value={paymentRequestForm.amount}
                              onChange={(e) => setPaymentRequestForm((old) => ({
                                ...old, amount: e.target.value
                              }))}
                            />
                          </div>

                          <div className="claims-field">
                            <label htmlFor="request_payment_date">Payment Date</label>
                            <input
                              id="request_payment_date"
                              type="date"
                              value={paymentRequestForm.payment_date}
                              onChange={(e) => setPaymentRequestForm((old) => ({
                                ...old, payment_date: e.target.value
                              }))}
                            />
                          </div>

                          <div className="claims-field">
                            <label htmlFor="request_payment_method">Payment Method</label>
                            <select
                              id="request_payment_method"
                              value={paymentRequestForm.payment_method}
                              onChange={(e) => setPaymentRequestForm((old) => ({
                                ...old, payment_method: e.target.value
                              }))}
                            >
                              {["Bank Transfer", "Cheque", "UPI", "Cash", "Card"].map((item) => (
                                <option key={item} value={item}>{item}</option>
                              ))}
                            </select>
                          </div>

                          <div className="claims-field">
                            <label htmlFor="request_payment_status">Payment Status</label>
                            <select
                              id="request_payment_status"
                              value={paymentRequestForm.payment_status}
                              onChange={(e) => setPaymentRequestForm((old) => ({
                                ...old, payment_status: e.target.value
                              }))}
                            >
                              {["Pending", "Processing", "Completed", "Failed", "Cancelled"].map((item) => (
                                <option key={item} value={item}>{item}</option>
                              ))}
                            </select>
                          </div>

                          <div className="claims-field" style={{ gridColumn: "1 / -1" }}>
                            <label htmlFor="request_payment_document">
                              Replace Payment Document (PDF/JPG/PNG/WEBP, max 5 MB)
                            </label>
                            <input
                              id="request_payment_document"
                              type="file"
                              accept=".pdf,.jpg,.jpeg,.png,.webp"
                              onChange={(e) => setPaymentRequestForm((old) => ({
                                ...old,
                                payment_document: e.target.files?.[0] || null
                              }))}
                            />
                            <small style={{ color: "#91a2b9" }}>
                              Current document: {request.original_filename || "No document uploaded"}
                            </small>
                          </div>
                        </div>

                        <div className="claims-form-actions">
                          <button
                            type="submit"
                            className="claims-primary"
                            disabled={paymentRequestSaving}
                          >
                            {paymentRequestSaving ? "Saving..." : "Done"}
                          </button>
                          <button
                            type="button"
                            className="claims-secondary"
                            onClick={closePaymentRequestPanel}
                            disabled={paymentRequestSaving}
                          >
                            Cancel
                          </button>
                        </div>
                      </form>
                    ) : (
                      <div className="claims-form-grid">
                        {detail("Requested Amount", formatAmount(request.amount))}
                        {detail("Payment Date", request.payment_date)}
                        {detail("Payment Method", request.payment_method)}
                        {detail("Requested Payment Status", request.requested_payment_status)}
                        {detail("Payment Document", request.original_filename)}
                        {detail("Request Created", request.created_at)}
                      </div>
                    )}

                    <div className="claims-form-section-title">Task information</div>
                    <div className="claims-form-grid">
                      {detail("Task Title", task.title)}
                      {detail("Task Description", task.description)}
                      {detail("Task Priority", task.priority)}
                      {detail("Task Due Date", task.due_date)}
                      {detail("Recommended Amount", formatAmount(task.recommended_amount))}
                      {detail("Task Submitted At", task.submitted_at)}
                    </div>

                    <div className="claims-form-section-title">Claim information</div>
                    <div className="claims-form-grid">
                      {detail("Claim ID", claim.claim_id)}
                      {detail("Claim Number", claim.claim_number)}
                      {detail("Claim Amount", formatAmount(claim.claim_amount))}
                      {detail("Incident Date", claim.incident_date)}
                      {detail("Filed Date", claim.filed_date)}
                      {detail("Claim Status", claim.status)}
                      {detail("Claim Description", claim.description)}
                    </div>

                    <div className="claims-form-section-title">Customer information</div>
                    <div className="claims-form-grid">
                      {detail("Customer ID", customer.customer_id)}
                      {detail("Customer Name", customer.customer_name)}
                      {detail("Customer Code", customer.customer_code)}
                      {detail("Email", customer.email)}
                      {detail("Phone", customer.phone)}
                      {detail("Address", customer.address)}
                    </div>

                    <div className="claims-form-section-title">Policy information</div>
                    <div className="claims-form-grid">
                      {detail("Policy ID", policy.policy_id)}
                      {detail("Policy Number", policy.policy_number)}
                      {detail("Policy Name", policy.policy_name)}
                      {detail("Policy Type", policy.policy_type)}
                      {detail("Coverage Amount", formatAmount(policy.coverage_amount))}
                      {detail("Policy Start Date", policy.start_date)}
                      {detail("Policy End Date", policy.end_date)}
                      {detail("Policy Status", policy.status)}
                      {detail("Policy Details", policy.policy_details)}
                    </div>

                    <div className="claims-form-section-title">Assigned adjuster information</div>
                    <div className="claims-form-grid">
                      {detail("Adjuster ID", task.adjuster_id)}
                      {detail("Adjuster Name", adjuster.full_name)}
                      {detail("Adjuster Email", adjuster.email)}
                      {detail("Adjuster Phone", adjuster.phone)}
                      {detail("Adjuster Department", adjuster.department)}
                    </div>

                    <div className="claims-form-section-title">Uploaded task photos</div>
                    <div className="claims-form-grid">
                      <div className="claims-field">
                        <label>Adjuster Photo</label>
                        {paymentRequestPhotos.adjuster ? (
                          <img
                            src={paymentRequestPhotos.adjuster}
                            alt="Adjuster uploaded evidence"
                            style={{ maxWidth: "100%", maxHeight: 280, borderRadius: 8 }}
                          />
                        ) : (
                          <p style={{ color: "#91a2b9" }}>No adjuster photo available.</p>
                        )}
                      </div>
                      <div className="claims-field">
                        <label>Vehicle Inspection Photo</label>
                        {paymentRequestPhotos.vehicle ? (
                          <img
                            src={paymentRequestPhotos.vehicle}
                            alt="Vehicle inspection evidence"
                            style={{ maxWidth: "100%", maxHeight: 280, borderRadius: 8 }}
                          />
                        ) : (
                          <p style={{ color: "#91a2b9" }}>No vehicle inspection photo available.</p>
                        )}
                      </div>
                    </div>

                    <div className="claims-form-section-title">Claim attachments</div>
                    {Array.isArray(claim.attachments) && claim.attachments.length > 0 ? (
                      <div className="claims-form-grid">
                        {claim.attachments.map((file) => (
                          <div className="claims-field" key={file.attachment_id}>
                            {detail("Attachment Type", file.attachment_type)}
                            {detail("File Name", file.original_filename)}
                            {detail("File Type", file.mime_type)}
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p style={{ color: "#91a2b9" }}>No claim attachments listed.</p>
                    )}

                    {paymentRequestPanel.mode === "view" && (
                      <div className="claims-form-actions" style={{ marginTop: 22 }}>
                        <button
                          type="button"
                          className="claims-edit"
                          onClick={() => setPaymentRequestPanel({ mode: "edit" })}
                        >
                          Edit Request
                        </button>
                        <button
                          type="button"
                          className="claims-secondary"
                          onClick={closePaymentRequestPanel}
                        >
                          Close
                        </button>
                      </div>
                    )}
                  </>
                );
              })()}
            </>
          )}
        </section>
      )}

      {isAdmin && showForm && (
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
                      setSelectedPolicyIds([]);
    setPolicyDetails({});
                      setUploadFiles({});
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

              <div className="claims-form-grid full">
                <div className="claims-field">
                  <label>Policy Selection *</label>
                  {selectedPolicyIds.map((policyId, index) => {
                    const selectedPolicy = customerPolicies.find(
                      (p) => String(p.policy_id) === String(policyId)
                    );
                    const prefix = `policy_${policyId}_`;

                    return (
                      <div className="claims-field" key={`policy-row-${index}`}>
                        <label>Policy {index + 1}</label>
                        <div style={{ display: "flex", gap: "10px", alignItems: "center" }}>
                          <select
                            value={policyId}
                            required
                            onChange={(e) => {
                              const nextId = e.target.value;
                              setSelectedPolicyIds((old) =>
                                old.map((id, i) => i === index ? nextId : id)
                              );
                              setPolicyDetails((old) => {
                                const next = { ...old };
                                delete next[String(policyId)];
                                if (nextId) {
                                  next[String(nextId)] = {
                                    incident_date: "",
                                    filed_date: "",
                                    claim_amount: "",
                                    status: "Submitted",
                                    description: ""
                                  };
                                }
                                return next;
                              });
                              setUploadFiles((old) => {
                                const next = { ...old };
                                Object.keys(next).forEach((key) => {
                                  if (key.startsWith(prefix)) delete next[key];
                                });
                                return next;
                              });
                            }}
                          >
                            <option value="">Select Policy</option>
                            {customerPolicies
                              .filter((p) =>
                                !selectedPolicyIds.some(
                                  (id, i) => i !== index && String(id) === String(p.policy_id)
                                )
                              )
                              .map((policy) => (
                                <option key={policy.policy_id} value={policy.policy_id}>
                                  {policy.policy_number} - {policy.policy_type}
                                </option>
                              ))}
                          </select>
                          {selectedPolicyIds.length > 1 && (
                            <button
                              type="button"
                              className="claims-secondary"
                              onClick={() => {
                                setSelectedPolicyIds((old) => old.filter((_, i) => i !== index));
                                setPolicyDetails((old) => {
                                  const next = { ...old };
                                  delete next[String(policyId)];
                                  return next;
                                });
                                setUploadFiles((old) => {
                                  const next = { ...old };
                                  Object.keys(next).forEach((key) => {
                                    if (key.startsWith(prefix)) delete next[key];
                                  });
                                  return next;
                                });
                              }}
                            >
                              Remove
                            </button>
                          )}
                        </div>
                        {selectedPolicy &&
                          ["Vehicle", "Health"].includes(selectedPolicy.policy_type) && (
                          <div className="claims-form-grid full">
                            <div className="claims-form-section-title">
                              Saved {selectedPolicy.policy_type} Policy Details
                            </div>

                            <div className="claims-field">
                              <label>Policy Name</label>
                              <input value={selectedPolicy.policy_name || "Not provided"} readOnly />
                            </div>

                            <div className="claims-field">
                              <label>Coverage Amount (₹)</label>
                              <input value={selectedPolicy.coverage_amount ?? "Not provided"} readOnly />
                            </div>

                            <div className="claims-field">
                              <label>Policy Start Date</label>
                              <input value={selectedPolicy.start_date || "Not provided"} readOnly />
                            </div>

                            <div className="claims-field">
                              <label>Policy End Date</label>
                              <input value={selectedPolicy.end_date || "Not provided"} readOnly />
                            </div>

                            <div className="claims-field">
                              <label>Policy Status</label>
                              <input value={selectedPolicy.status || "Not provided"} readOnly />
                            </div>

                            {(policyDetailFields[selectedPolicy.policy_type] || []).map(
                              ([field, label]) => (
                                <div className="claims-field" key={field}>
                                  <label>{label}</label>
                                  <input
                                    value={
                                      selectedPolicy.policy_details?.[field] ||
                                      "Not provided"
                                    }
                                    readOnly
                                  />
                                </div>
                              )
                            )}
                          </div>
                        )}


                        {selectedPolicy?.policy_type === "Vehicle" && editingId === null && (
                          <div className="claims-form-grid full">
                            <div className="claims-form-section-title">
                              Vehicle evidence - {selectedPolicy.policy_number}
                            </div>
                            {[1, 2].map((number) => {
                              const field = `${prefix}vehicle_damage_${number}`;
                              return (
                                <div className="claims-field" key={field}>
                                  <label>Vehicle damage image {number} *</label>
                                  <input
                                    type="file"
                                    accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                                    required
                                    onChange={(e) => setUploadFiles((old) => ({
                                      ...old,
                                      [field]: e.target.files?.[0] || null
                                    }))}
                                  />
                                  <small>JPG, PNG or WEBP. Maximum 5 MB.</small>
                                </div>
                              );
                            })}
                          </div>
                        )}
                        {selectedPolicy?.policy_type === "Health" && editingId === null && (
                          <div className="claims-form-grid full">
                            <div className="claims-form-section-title">
                              Medical evidence - {selectedPolicy.policy_number}
                            </div>
                            {[1, 2].map((number) => {
                              const field = `${prefix}medical_image_${number}`;
                              return (
                                <div className="claims-field" key={field}>
                                  <label>Medical image {number} *</label>
                                  <input
                                    type="file"
                                    accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                                    required
                                    onChange={(e) => setUploadFiles((old) => ({
                                      ...old,
                                      [field]: e.target.files?.[0] || null
                                    }))}
                                  />
                                  <small>JPG, PNG or WEBP. Maximum 5 MB.</small>
                                </div>
                              );
                            })}
                            <div className="claims-field">
                              <label>Medical Report Document (PDF/Image) *</label>
                              <input
                                type="file"
                                accept=".jpg,.jpeg,.png,.webp,.pdf,image/jpeg,image/png,image/webp,application/pdf"
                                required
                                onChange={(e) => setUploadFiles((old) => ({
                                  ...old,
                                  [`${prefix}medical_report`]: e.target.files?.[0] || null
                                }))}
                              />
                              <small>Upload a medical report as JPG, PNG, WEBP or PDF. PDF maximum: 10 MB.</small>
                            </div>

                            <div className="claims-field">
                              <label>Medical Bills (Optional)</label>
                              <input
                                type="file"
                                accept=".jpg,.jpeg,.png,.webp,.pdf,image/jpeg,image/png,image/webp,application/pdf"
                                onChange={(e) => setUploadFiles((old) => ({
                                  ...old,
                                  [`${prefix}medical_bills`]: e.target.files?.[0] || null
                                }))}
                              />
                              <small>JPG, PNG, WEBP or PDF. Images: 5 MB; PDF: 10 MB.</small>
                            </div>

                            <div className="claims-field">
                              <label>Hospital / Discharge Summary (Optional)</label>
                              <input
                                type="file"
                                accept=".jpg,.jpeg,.png,.webp,.pdf,image/jpeg,image/png,image/webp,application/pdf"
                                onChange={(e) => setUploadFiles((old) => ({
                                  ...old,
                                  [`${prefix}discharge_summary`]: e.target.files?.[0] || null
                                }))}
                              />
                              <small>JPG, PNG, WEBP or PDF. Images: 5 MB; PDF: 10 MB.</small>
                            </div>
                          </div>
                        )}
                        {selectedPolicy && editingId === null && (
                          <div className="claims-form-grid full">
                            <div className="claims-form-section-title">
                              Claim details - {selectedPolicy.policy_number}
                            </div>

                            <div className="claims-field">
                              <label>Incident Date *</label>
                              <input
                                type="date"
                                value={policyDetails[String(policyId)]?.incident_date || ""}
                                required
                                onChange={(e) => setPolicyDetails((old) => ({
                                  ...old,
                                  [String(policyId)]: {
                                    ...old[String(policyId)],
                                    incident_date: e.target.value
                                  }
                                }))}
                              />
                            </div>

                            <div className="claims-field">
                              <label>Filed Date</label>
                              <input
                                type="date"
                                value={policyDetails[String(policyId)]?.filed_date || ""}
                                onChange={(e) => setPolicyDetails((old) => ({
                                  ...old,
                                  [String(policyId)]: {
                                    ...old[String(policyId)],
                                    filed_date: e.target.value
                                  }
                                }))}
                              />
                            </div>

                            <div className="claims-field">
                              <label>Claim Amount (₹) *</label>
                              <input
                                type="number"
                                min="0.01"
                                step="0.01"
                                placeholder="Enter claim amount"
                                value={policyDetails[String(policyId)]?.claim_amount || ""}
                                required
                                onChange={(e) => setPolicyDetails((old) => ({
                                  ...old,
                                  [String(policyId)]: {
                                    ...old[String(policyId)],
                                    claim_amount: e.target.value
                                  }
                                }))}
                              />
                            </div>

                            <div className="claims-field">
                              <label>Claim Status</label>
                              <select
                                value={policyDetails[String(policyId)]?.status || "Submitted"}
                                onChange={(e) => setPolicyDetails((old) => ({
                                  ...old,
                                  [String(policyId)]: {
                                    ...old[String(policyId)],
                                    status: e.target.value
                                  }
                                }))}
                              >
                                <option value="Submitted">Submitted</option>
                                <option value="Under Review">Under Review</option>
                                <option value="Approved">Approved</option>
                                <option value="Rejected">Rejected</option>
                                <option value="Pending">Pending</option>
                              </select>
                            </div>

                            <div className="claims-field full">
                              <label>Claim Description</label>
                              <textarea
                                placeholder="Enter a short description of the claim..."
                                value={policyDetails[String(policyId)]?.description || ""}
                                onChange={(e) => setPolicyDetails((old) => ({
                                  ...old,
                                  [String(policyId)]: {
                                    ...old[String(policyId)],
                                    description: e.target.value
                                  }
                                }))}
                              />
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                  {editingId === null && (
                    <button
                      type="button"
                      className="claims-secondary"
                      disabled={!form.customer_id || customerPolicies.length <= selectedPolicyIds.length || selectedPolicyIds.some((id) => !id)}
                      onClick={() => setSelectedPolicyIds((old) => [...old, ""])}
                    >
                      + Add Another Policy
                    </button>
                  )}
                  {form.customer_id && customerPolicies.length === 0 && (
                    <small>No policies found for this customer. Create a policy first in Policies Management.</small>
                  )}
                </div>
              </div>

              {editingId !== null && (
                <>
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

              </>
              )}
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

      {(!isClaims || selectedPaymentTab === "ClaimsRegister") && (
          <>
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
                  <th>Customer Name</th>
                  <th>Policy ID</th>
                  <th>Incident Date</th>
                  <th>Claim Amount</th>
                  <th>Status</th>
                  <th>Filed Date</th>
                  {(isAdmin || isClaims) && <th>Actions</th>}
                </tr>
              </thead>

              <tbody>
                {filteredClaims.map((claim) => (
                  <tr key={claim.claim_id}>
                    <td className="claims-id">{claim.claim_number}</td>
                    <td>{claim.customer_name || "—"}</td>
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
                    {(isAdmin || isClaims) && (
                      <td>
                        <div className="claims-actions">
                          {isAdmin && (
                            <button
                              className="claims-edit"
                              onClick={() => openEditForm(claim)}
                            >
                              Edit
                            </button>
                          )}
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
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
            </>
      ) }
    </div>
  );
}

export default Claims;
