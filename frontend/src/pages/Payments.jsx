
import { useEffect, useState } from "react";
import { NavLink, useLocation } from "react-router-dom";
import {
  getPayments,
  getPaymentRequests,
  getPaymentRequestDetails,
  createPayment,
  createPaymentRequest,
  updatePayment,
  deletePayment,
  uploadPaymentDocument,
  getPaymentProof,
} from "../services/paymentsService";
import {
  getTasks,
  getTask,
  getTaskUpload,
} from "../services/tasksService";
import { getClaimAttachment } from "../services/claimsService";

function Payments() {
  const location = useLocation();

  const emptyForm = {
    claim_id: "",
    amount: "",
    payment_date: "",
    payment_method: "Bank Transfer",
    payment_status: "Pending",
  };

  const [payments, setPayments] = useState([]);
  const [paymentRequests, setPaymentRequests] = useState([]);
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const currentUser = JSON.parse(sessionStorage.getItem("user") || "{}");
  const isAdmin = currentUser.role === "Admin";
  const isPayment = currentUser.role === "Payment";
  const isApprovalsView = isPayment && location.search === "?view=approvals";
  const canViewSubmittedTasks = isAdmin || isPayment;

  const [submittedTasks, setSubmittedTasks] = useState([]);
  const [submittedTasksLoading, setSubmittedTasksLoading] = useState(true);
  const [submittedTasksError, setSubmittedTasksError] = useState("");
  const [selectedTask, setSelectedTask] = useState(null);
  const [taskImages, setTaskImages] = useState({});
  const [taskDetailsLoading, setTaskDetailsLoading] = useState(false);
  const [paymentFormInTaskView, setPaymentFormInTaskView] = useState(false);
  const [paymentDocument, setPaymentDocument] = useState(null);

  const [selectedApproval, setSelectedApproval] = useState(null);
  const [approvalEvidence, setApprovalEvidence] = useState({ attachments: [], adjuster: null, vehicle: null });
  const [approvalDetails, setApprovalDetails] = useState({
    payment_date: "",
    payment_method: "Bank Transfer",
    upi_id: "",
    transaction_reference: "",
    bank_account_number: "",
    bank_ifsc: "",
    cheque_number: "",
    cash_receipt_details: "",
    payment_details: "",
  });
  const [finalPaymentProof, setFinalPaymentProof] = useState(null);
  const [approvalDetailsLoading, setApprovalDetailsLoading] = useState(false);
  const [approvalSaving, setApprovalSaving] = useState(false);

  const inputStyle = {
    width: "100%",
    padding: "12px",
    marginTop: "7px",
    borderRadius: "7px",
    border: "1px solid #334155",
    background: "#0f172a",
    color: "#e5e7eb",
    boxSizing: "border-box",
  };

  const buttonStyle = {
    padding: "10px 16px",
    border: "none",
    borderRadius: "6px",
    cursor: "pointer",
    fontWeight: "600",
  };

  const cellStyle = {
    padding: "14px",
    borderBottom: "1px solid #334155",
    color: "#cbd5e1",
    whiteSpace: "nowrap",
  };

  const loadPayments = async () => {
    try {
      setLoading(true);
      setError("");

      const response = await getPayments();
      setPayments(Array.isArray(response.data) ? response.data : []);
    } catch (err) {
      setError(
        err.response?.data?.message ||
        err.response?.data?.error ||
        "Unable to load payments."
      );
    } finally {
      setLoading(false);
    }
  };

  const loadPaymentRequests = async () => {
    if (!isAdmin && !isPayment) return;

    try {
      const response = await getPaymentRequests();
      setPaymentRequests(Array.isArray(response.data) ? response.data : []);
    } catch (err) {
      console.error("Unable to load payment approval requests:", err);
    }
  };

  const loadSubmittedTasks = async () => {
    if (!canViewSubmittedTasks) {
      setSubmittedTasksLoading(false);
      return;
    }

    try {
      setSubmittedTasksLoading(true);
      setSubmittedTasksError("");

      const response = await getTasks();
      const tasks = Array.isArray(response.data) ? response.data : [];

      setSubmittedTasks(
        tasks.filter(
          (task) => String(task.status || "").toLowerCase() === "submitted"
        )
      );
    } catch (err) {
      setSubmittedTasksError(
        err.response?.data?.message ||
        err.response?.data?.error ||
        "Unable to load submitted Adjuster tasks."
      );
    } finally {
      setSubmittedTasksLoading(false);
    }
  };

  useEffect(() => {
    loadPayments();
    loadSubmittedTasks();
    loadPaymentRequests();
  }, []);

  useEffect(() => {
    let cancelled = false;
    const objectUrls = [];

    const loadApprovalEvidence = async () => {
      setApprovalEvidence({ attachments: [], adjuster: null, vehicle: null });

      if (!selectedApproval) return;

      const task = selectedApproval.task || {};
      const claim = task.claim || {};
      const claimId = claim.claim_id || task.claim_id || selectedApproval.claim_id;

      const makePreview = async (request) => {
        try {
          const response = await request;
          const url = URL.createObjectURL(response.data);
          objectUrls.push(url);
          return { url, type: response.data.type };
        } catch (err) {
          console.warn("Unable to load payment evidence:", err);
          return null;
        }
      };

      const attachmentResults = await Promise.all(
        (claim.attachments || []).map(async (file) => ({
          ...file,
          preview: await makePreview(
            getClaimAttachment(claimId, file.attachment_id)
          ),
        }))
      );

      const [adjuster, vehicle] = await Promise.all([
        task.adjuster_photo_url && task.task_id
          ? makePreview(getTaskUpload(task.task_id, "adjuster"))
          : null,
        task.vehicle_inspection_photo_url && task.task_id
          ? makePreview(getTaskUpload(task.task_id, "vehicle"))
          : null,
      ]);

      if (!cancelled) {
        setApprovalEvidence({
          attachments: attachmentResults,
          adjuster,
          vehicle,
        });
      }
    };

    loadApprovalEvidence();

    return () => {
      cancelled = true;
      objectUrls.forEach((url) => URL.revokeObjectURL(url));
    };
  }, [selectedApproval]);

  const closeTaskDetails = () => {
    Object.values(taskImages).forEach((file) => {
      if (file?.url) URL.revokeObjectURL(file.url);
    });

    setTaskImages({});
    setSelectedTask(null);
    setTaskDetailsLoading(false);
  };

  const openTaskDetails = async (taskId) => {
    closeTaskDetails();
    setTaskDetailsLoading(true);

    try {
      const response = await getTask(taskId);
      const task = response.data;

      setSelectedTask(task);

      const results = await Promise.all(
        [
          ["adjuster", task.adjuster_photo_url],
          ["vehicle", task.vehicle_inspection_photo_url],
        ].map(async ([key, fileUrl]) => {
          if (!fileUrl) return [key, null];

          try {
            const fileResponse = await getTaskUpload(taskId, key);
            return [
              key,
              {
                url: URL.createObjectURL(fileResponse.data),
                type: fileResponse.data.type,
              },
            ];
          } catch (fileError) {
            console.warn(`Unable to load ${key} file:`, fileError);
            return [key, null];
          }
        })
      );

      setTaskImages(Object.fromEntries(results));
    } catch (err) {
      setError(
        err.response?.data?.message ||
        err.response?.data?.error ||
        "Unable to load submitted task details."
      );
    } finally {
      setTaskDetailsLoading(false);
    }
  };

  const handleCreatePaymentFromTask = (task) => {
    const existingRequest = paymentRequests.find(
      (request) => String(request.task_id) === String(task.task_id)
    );

    if (existingRequest) {
      setError(`Payment request #${existingRequest.request_id} already exists. Status: ${existingRequest.request_status}.`);
      return;
    }

    const claim = task.claim || {};

    setForm({
      ...emptyForm,
      claim_id: String(task.claim_id || claim.claim_id || ""),
      amount: String(task.recommended_amount || ""),
    });

    setPaymentDocument(null);
    setEditingId(null);
    setPaymentFormInTaskView(true);
    setShowForm(true);
    setError("");
    setMessage("");
  };

  const handleChange = (e) => {
    setForm({
      ...form,
      [e.target.name]: e.target.value,
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    const data = isAdmin
      ? {
          ...form,
          claim_id: Number(form.claim_id),
          amount: Number(form.amount),
          payment_date: form.payment_date || null,
        }
      : {
          payment_date: form.payment_date || null,
          payment_method: form.payment_method,
          payment_status: form.payment_status,
        };

    try {
      setError("");
      setMessage("");

      if (
        paymentFormInTaskView &&
        selectedTask?.task_id &&
        paymentRequests.some(
          (request) => String(request.task_id) === String(selectedTask.task_id)
        )
      ) {
        setError("A payment request already exists for this task.");
        return;
      }

      if (editingId) {
        if (paymentDocument) {
          const proofData = new FormData();
          proofData.append("payment_document", paymentDocument);
          await uploadPaymentDocument(editingId, proofData);
        }

        await updatePayment(editingId, data);
        setMessage("Payment updated successfully.");
      } else if (paymentFormInTaskView && selectedTask?.task_id) {
        const requestData = new FormData();
        requestData.append("amount", String(form.amount));
        requestData.append("payment_date", form.payment_date || "");
        requestData.append("payment_method", form.payment_method);
        requestData.append("payment_status", form.payment_status);

        if (paymentDocument) {
          requestData.append("payment_document", paymentDocument);
        }

        await createPaymentRequest(selectedTask.task_id, requestData);
        setMessage(
          "Payment request submitted for approval. No payment has been created yet."
        );
      } else {
        await createPayment(data);
        setMessage("Payment created successfully.");
      }

      setForm(emptyForm);
      setPaymentDocument(null);
      setEditingId(null);
      setShowForm(false);
      setPaymentFormInTaskView(false);

      await loadPayments();
      await loadSubmittedTasks();
      await loadPaymentRequests();
    } catch (err) {
      setError(
        err.response?.data?.message ||
        err.response?.data?.error ||
        "Unable to save payment."
      );
    }
  };

  const handleEdit = (payment) => {
    setForm({
      claim_id: String(payment.claim_id),
      amount: String(payment.amount),
      payment_date: payment.payment_date || "",
      payment_method: payment.payment_method || "Bank Transfer",
      payment_status: payment.payment_status || "Pending",
    });

    setPaymentDocument(null);
    setEditingId(payment.payment_id);
    setShowForm(true);
    setError("");
    setMessage("");
  };

  const handlePaymentDone = async (payment) => {
    if (!window.confirm(
      `Mark payment #${payment.payment_id} as Completed?`
    )) return;

    try {
      setError("");
      setMessage("");
      await updatePayment(payment.payment_id, {
        payment_status: "Completed",
      });
      setMessage("Payment Done.");
      await loadPayments();
    } catch (err) {
      setError(
        err.response?.data?.error ||
        "Unable to complete this payment."
      );
    }
  };

  const handleDownloadPaymentProof = async (payment) => {
    try {
      setError("");
      const response = await getPaymentProof(payment.payment_id);
      const fileUrl = window.URL.createObjectURL(
        new Blob([response.data])
      );
      const link = document.createElement("a");
      link.href = fileUrl;
      link.download = `payment-proof-${payment.payment_id}`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(fileUrl);
    } catch (err) {
      setError(
        err.response?.data?.error ||
        "No payment proof is available to download."
      );
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm("Are you sure you want to delete this payment?")) {
      return;
    }

    try {
      setError("");
      setMessage("");

      await deletePayment(id);

      setMessage("Payment deleted successfully.");
      await loadPayments();
    } catch (err) {
      setError(
        err.response?.data?.message ||
        err.response?.data?.error ||
        "Unable to delete payment. Admin permission may be required."
      );
    }
  };

  const handleCancel = () => {
    setForm(emptyForm);
    setPaymentDocument(null);
    setEditingId(null);
    setShowForm(false);
    setError("");
    setMessage("");
  };

  const filteredPayments = payments.filter((payment) =>
    `${payment.payment_id} ${payment.claim_id} ${payment.payment_method} ${payment.payment_status}`
      .toLowerCase()
      .includes(search.toLowerCase())
  );

  const approvedPaymentRequests = paymentRequests.filter(
    (item) =>
      item.request_status === "Approved" &&
      item.payment_id &&
      !payments.some(
        (payment) =>
          Number(payment.payment_id) === Number(item.payment_id) &&
          payment.payment_status === "Completed"
      )
  );

  const handleApprovalDetailChange = (event) => {
    const { name, value } = event.target;
    setApprovalDetails((previous) => ({
      ...previous,
      [name]: value,
    }));
  };

  const handleOpenApproval = async (request) => {
    setApprovalDetailsLoading(true);
    setError("");
    setMessage("");
    setSelectedApproval(null);
    setFinalPaymentProof(null);

    try {
      const [requestResponse, paymentsResponse] = await Promise.all([
        getPaymentRequestDetails(request.request_id),
        getPayments(),
      ]);

      const details = requestResponse.data.request;
      const paymentList = Array.isArray(paymentsResponse.data)
        ? paymentsResponse.data
        : [];

      if (
        details.request_status !== "Approved" ||
        !details.payment_id
      ) {
        throw new Error("This request has not been approved or has no linked payment.");
      }

      const payment = paymentList.find(
        (item) => Number(item.payment_id) === Number(details.payment_id)
      );

      if (!payment) {
        throw new Error("The linked payment could not be found.");
      }

      if (payment.payment_status === "Completed") {
        throw new Error("This payment has already been completed.");
      }

      setSelectedApproval({
        ...details,
        task: requestResponse.data.task,
        payment_id: payment.payment_id,
        claim_id: payment.claim_id,
        amount: payment.amount,
      });

      setApprovalDetails({
        payment_date: payment.payment_date || details.payment_date || "",
        payment_method: details.payment_method || payment.payment_method || "Bank Transfer",
        upi_id: payment.upi_id || "",
        transaction_reference: payment.transaction_reference || "",
        bank_account_number: payment.bank_account_number || "",
        bank_ifsc: payment.bank_ifsc || "",
        cheque_number: payment.cheque_number || "",
        cash_receipt_details: payment.cash_receipt_details || "",
        payment_details: payment.payment_details || "",
      });
    } catch (err) {
      setError(
        err.response?.data?.error ||
        err.message ||
        "Unable to load approved payment details."
      );
    } finally {
      setApprovalDetailsLoading(false);
    }
  };

  const handleCompleteApprovedPayment = async (event) => {
    event.preventDefault();

    if (!selectedApproval?.payment_id) {
      setError("Select an approved payment request first.");
      return;
    }

    if (!finalPaymentProof) {
      setError("Upload the final payment proof before completing this payment.");
      return;
    }

    const method = approvalDetails.payment_method;
    const requiredFields = {
      UPI: ["upi_id", "transaction_reference"],
      "Bank Transfer": [
        "bank_account_number",
        "bank_ifsc",
        "transaction_reference",
      ],
      Cheque: ["cheque_number"],
      Cash: ["cash_receipt_details"],
      Card: ["transaction_reference", "payment_details"],
      Other: ["payment_details"],
    };

    const missing = (requiredFields[method] || []).filter(
      (field) => !String(approvalDetails[field] || "").trim()
    );

    if (missing.length) {
      setError("Complete all required details for " + method + ".");
      return;
    }

    if (!window.confirm(
      `Mark payment #${selectedApproval.payment_id} as Completed?`
    )) return;

    setApprovalSaving(true);
    setError("");
    setMessage("");

    try {
      const proofData = new FormData();
      proofData.append("payment_document", finalPaymentProof);

      await uploadPaymentDocument(
        selectedApproval.payment_id,
        proofData
      );

      await updatePayment(selectedApproval.payment_id, {
        ...approvalDetails,
        payment_date: approvalDetails.payment_date || null,
        payment_status: "Completed",
      });

      setMessage("Payment Done.");
      setSelectedApproval(null);
      setFinalPaymentProof(null);

      await loadPayments();
      await loadPaymentRequests();
    } catch (err) {
      setError(
        err.response?.data?.error ||
        err.response?.data?.message ||
        "Unable to complete this payment."
      );
    } finally {
      setApprovalSaving(false);
    }
  };

  const statusColor = (status) => {
    switch (status) {
      case "Completed":
        return "#4ade80";
      case "Failed":
      case "Cancelled":
        return "#f87171";
      case "Processing":
        return "#60a5fa";
      default:
        return "#fbbf24";
    }
  };

  if (isApprovalsView) {
    const fieldStyle = {
      ...inputStyle,
      marginTop: "7px",
    };

    const detailInput = (name, label, placeholder = "") => (
      <label key={name} style={{ display: "block" }}>
        {label}
        <input
          style={fieldStyle}
          name={name}
          value={approvalDetails[name]}
          onChange={handleApprovalDetailChange}
          placeholder={placeholder}
          required
        />
      </label>
    );

    return (
      <div style={{ width: "100%", color: "#e5e7eb" }}>
        <div style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: "12px",
          marginBottom: "22px",
        }}>
          <div>
            <h2 style={{ fontSize: "26px", margin: "0 0 7px" }}>
              Payment Approvals
            </h2>
            <p style={{ color: "#94a3b8", margin: 0 }}>
              Complete payments approved by Admin.
            </p>
          </div>
          <NavLink
            to="/payments"
            style={{
              ...buttonStyle,
              background: "#475569",
              color: "white",
              textDecoration: "none",
            }}
          >
            Back to Payments
          </NavLink>
        </div>

        {error && (
          <div style={{
            background: "#7f1d1d",
            color: "#fecaca",
            padding: "12px",
            borderRadius: "7px",
            marginBottom: "15px",
          }}>
            {error}
          </div>
        )}

        {message && (
          <div style={{
            background: "#14532d",
            color: "#bbf7d0",
            padding: "12px",
            borderRadius: "7px",
            marginBottom: "15px",
          }}>
            {message}
          </div>
        )}

        <section style={{
          background: "#1e293b",
          border: "1px solid #334155",
          borderRadius: "10px",
          padding: "20px",
          marginBottom: "22px",
        }}>
          <h3 style={{ marginTop: 0 }}>Admin-approved requests</h3>

          {loading ? (
            <p style={{ color: "#94a3b8" }}>Loading payments...</p>
          ) : approvedPaymentRequests.length === 0 ? (
            <p style={{ color: "#94a3b8" }}>
              No approved payment requests are waiting for completion.
            </p>
          ) : (
            <div style={{ overflowX: "auto" }}>
              <table style={{
                width: "100%",
                borderCollapse: "collapse",
                minWidth: "650px",
              }}>
                <thead>
                  <tr>
                    {["Request ID", "Claim Number", "Amount", "Method", "Payment ID", "Action"].map((heading) => (
                      <th key={heading} style={{
                        ...cellStyle,
                        color: "#e2e8f0",
                        textAlign: "left",
                      }}>
                        {heading}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {approvedPaymentRequests.map((request) => (
                    <tr key={request.request_id}>
                      <td style={cellStyle}>{request.request_id}</td>
                      <td style={cellStyle}>{request.claim_number || request.claim_id}</td>
                      <td style={cellStyle}>
                        ₹{Number(request.amount).toLocaleString("en-IN")}
                      </td>
                      <td style={cellStyle}>{request.payment_method}</td>
                      <td style={cellStyle}>{request.payment_id}</td>
                      <td style={cellStyle}>
                        <button
                          onClick={() => handleOpenApproval(request)}
                          disabled={approvalDetailsLoading}
                          style={{
                            ...buttonStyle,
                            background: "#2563eb",
                            color: "white",
                          }}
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

        {approvalDetailsLoading && (
          <p style={{ color: "#94a3b8" }}>Loading payment details...</p>
        )}

        {selectedApproval && (
          <section style={{
            background: "#e0f2fe",
            border: "1px solid #7dd3fc",
            borderRadius: "12px",
            padding: "24px",
            color: "#0c4a6e",
            boxShadow: "0 4px 14px rgba(14, 165, 233, 0.10)",
          }}>
            <h3 style={{ marginTop: 0, color: "#0369a1" }}>Complete Payment</h3>

            {(() => {
              const task = selectedApproval.task || {};
              const claim = task.claim || {};
              const policy = task.policy || {};
              const customer = task.customer || {};
              const adjuster = task.adjuster || {};
              const infoStyle = {
                background: "#f0f9ff",
                color: "#0c4a6e",
                padding: "15px",
                border: "1px solid #bae6fd",
                borderRadius: "9px",
                overflowWrap: "anywhere",
                minWidth: 0,
                lineHeight: 1.6,
              };
              const value = (item) =>
                item === null || item === undefined || item === ""
                  ? "Not available"
                  : String(item);

              return (
                <div style={{ margin: "8px 0 28px" }}>
                  {[
                    ["Customer Details", [
                      ["Customer Name", customer.customer_name || task.customer_name],
                      ["Customer Code", customer.customer_code],
                      ["Email", customer.email],
                      ["Phone", customer.phone],
                      ["Address", customer.address],
                    ]],
                    ["Claim Details", [
                      ["Claim Number", claim.claim_number],
                      ["Claim Status", claim.status],
                      ["Claim Amount", claim.claim_amount],
                      ["Incident Date", claim.incident_date],
                      ["Filed Date", claim.filed_date],
                      ["Description", claim.description],
                    ]],
                    ["Policy Details", [
                      ["Policy Number", policy.policy_number],
                      ["Policy Name", policy.policy_name],
                      ["Policy Type", policy.policy_type],
                      ["Coverage Amount", policy.coverage_amount],
                      ["Policy Start", policy.start_date],
                      ["Policy End", policy.end_date],
                      ["Policy Status", policy.status],
                    ]],
                    ["Adjuster Details", [
                      ["Adjuster Name", adjuster.full_name],
                      ["Email", adjuster.email],
                      ["Phone", adjuster.phone],
                      ["Department", adjuster.department],
                    ]],
                    ["Task Details", [
                      ["Task ID", task.task_id],
                      ["Task Title", task.title],
                      ["Description", task.description],
                      ["Priority", task.priority],
                      ["Task Status", task.status],
                      ["Recommended Amount", task.recommended_amount],
                      ["Due Date", task.due_date],
                      ["Submitted At", task.submitted_at],
                    ]],
                    ["Payment Request Details", [
                      ["Request ID", selectedApproval.request_id],
                      ["Request Status", selectedApproval.request_status],
                      ["Requested Amount", selectedApproval.amount],
                      ["Requested Method", selectedApproval.payment_method],
                      ["Requested Payment Status", selectedApproval.requested_payment_status],
                      ["Created At", selectedApproval.created_at],
                      ["Approved At", selectedApproval.approved_at],
                      ["Original Document", selectedApproval.original_filename],
                    ]],
                  ].map(([heading, fields]) => (
                    <div key={heading} style={{ marginBottom: "24px" }}>
                      <h4 style={{ color: "#0284c7", marginBottom: "10px" }}>
                        {heading}
                      </h4>
                      <div style={{
                        display: "grid",
                        gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 230px), 1fr))",
                        gap: "14px",
                      }}>
                        {fields.map(([label, item]) => (
                          <div key={label} style={infoStyle}>
                            <small style={{ color: "#0369a1", fontWeight: 600 }}>{label}</small>
                            <div style={{ marginTop: "5px" }}>{value(item)}</div>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}

                  <h4 style={{ color: "#0284c7", marginTop: "26px" }}>Claim Attachments</h4>
                  {approvalEvidence.attachments.length ? (
                    <div style={{
                      display: "grid",
                      gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 230px), 1fr))",
                      gap: "14px",
                    }}>
                      {approvalEvidence.attachments.map((file) => (
                        <div key={file.attachment_id} style={infoStyle}>
                          <div style={{ color: "#94a3b8", marginBottom: "8px" }}>
                            {value(file.attachment_type)}
                          </div>
                          {file.preview ? (
                            <a
                              href={file.preview.url}
                              target="_blank"
                              rel="noreferrer"
                              style={{ color: "#0284c7", overflowWrap: "anywhere" }}
                            >
                              {file.original_filename || "Open attachment"}
                            </a>
                          ) : (
                            <span style={{ color: "#fca5a5" }}>
                              {file.original_filename || "Attachment"} — Unable to load
                            </span>
                          )}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p style={{ color: "#94a3b8" }}>No claim attachments available.</p>
                  )}

                  <h4 style={{ color: "#0284c7", marginTop: "26px" }}>Adjuster Inspection Evidence</h4>
                  <div style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 230px), 1fr))",
                    gap: "14px",
                  }}>
                    {[
                      ["Adjuster Photo", approvalEvidence.adjuster],
                      ["Vehicle Inspection Photo", approvalEvidence.vehicle],
                    ].map(([heading, file]) => (
                      <div key={heading} style={infoStyle}>
                        <strong>{heading}</strong>
                        {file ? (
                          <a href={file.url} target="_blank" rel="noreferrer">
                            {file.type?.startsWith("image/") ? (
                              <img
                                src={file.url}
                                alt={heading}
                                style={{
                                  display: "block",
                                  width: "100%",
                                  maxHeight: "220px",
                                  objectFit: "contain",
                                  marginTop: "12px",
                                  borderRadius: "6px",
                                }}
                              />
                            ) : (
                              <span style={{ display: "block", marginTop: "10px", color: "#0284c7" }}>
                                Open uploaded file
                              </span>
                            )}
                          </a>
                        ) : (
                          <p style={{ color: "#94a3b8" }}>Not uploaded or unavailable</p>
                        )}
                      </div>
                    ))}
                  </div>

                  {policy.policy_details && (
                    <>
                      <h4 style={{ color: "#0284c7" }}>Additional Policy Information</h4>
                      <pre style={{
                        ...infoStyle,
                        whiteSpace: "pre-wrap",
                      }}>
                        {JSON.stringify(policy.policy_details, null, 2)}
                      </pre>
                    </>
                  )}
                </div>
              );
            })()}

            <h3 style={{ marginTop: "26px", color: "#0369a1" }}>Payment Completion Form</h3>

            <div style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))",
              gap: "12px",
              marginBottom: "20px",
            }}>
              <div><span style={{ color: "#94a3b8" }}>Request ID</span><br />{selectedApproval.request_id}</div>
              <div><span style={{ color: "#94a3b8" }}>Claim</span><br />{selectedApproval.claim_number || selectedApproval.claim_id}</div>
              <div><span style={{ color: "#94a3b8" }}>Amount</span><br />₹{Number(selectedApproval.amount).toLocaleString("en-IN")}</div>
              <div><span style={{ color: "#94a3b8" }}>Payment ID</span><br />{selectedApproval.payment_id}</div>
            </div>

            <form onSubmit={handleCompleteApprovedPayment}>
              <div style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(230px, 1fr))",
                gap: "18px",
              }}>
                <label style={{ display: "flex", flexDirection: "column", gap: "8px", minWidth: 0 }}>
                  Payment Date
                  <input
                    style={fieldStyle}
                    type="date"
                    name="payment_date"
                    value={approvalDetails.payment_date}
                    onChange={handleApprovalDetailChange}
                  />
                </label>

                <label style={{ display: "flex", flexDirection: "column", gap: "8px", minWidth: 0 }}>
                  Payment Method
                  <select
                    style={fieldStyle}
                    name="payment_method"
                    value={approvalDetails.payment_method}
                    onChange={handleApprovalDetailChange}
                  >
                    {["Bank Transfer", "Cheque", "UPI", "Cash", "Card", "Other"].map((method) => (
                      <option key={method} value={method}>{method}</option>
                    ))}
                  </select>
                </label>

                {approvalDetails.payment_method === "UPI" && (
                  <>
                    {detailInput("upi_id", "UPI ID")}
                    {detailInput("transaction_reference", "Transaction Reference")}
                  </>
                )}

                {approvalDetails.payment_method === "Bank Transfer" && (
                  <>
                    {detailInput("bank_account_number", "Bank Account Number")}
                    {detailInput("bank_ifsc", "Bank IFSC")}
                    {detailInput("transaction_reference", "Transaction Reference")}
                  </>
                )}

                {approvalDetails.payment_method === "Cheque" &&
                  detailInput("cheque_number", "Cheque Number")}

                {approvalDetails.payment_method === "Cash" &&
                  detailInput("cash_receipt_details", "Cash Receipt Details")}

                {approvalDetails.payment_method === "Card" && (
                  <>
                    {detailInput("transaction_reference", "Transaction Reference")}
                    {detailInput("payment_details", "Card Payment Details")}
                  </>
                )}

                {approvalDetails.payment_method === "Other" &&
                  detailInput("payment_details", "Payment Details")}

                <label style={{ gridColumn: "1 / -1" }}>
                  Final Payment Proof (Required — PDF, JPG, PNG or WEBP; max 5 MB)
                  <input
                    style={{ ...fieldStyle, background: "#1e293b" }}
                    type="file"
                    accept=".pdf,.jpg,.jpeg,.png,.webp"
                    onChange={(event) =>
                      setFinalPaymentProof(event.target.files?.[0] || null)
                    }
                    required
                  />
                  {finalPaymentProof && (
                    <small style={{ display: "block", marginTop: "6px", color: "#94a3b8" }}>
                      Selected: {finalPaymentProof.name}
                    </small>
                  )}
                </label>
              </div>

              <div style={{
                display: "flex",
                gap: "10px",
                flexWrap: "wrap",
                marginTop: "22px",
              }}>
                <button
                  type="submit"
                  disabled={approvalSaving}
                  style={{
                    ...buttonStyle,
                    background: "#16a34a",
                    color: "white",
                    opacity: approvalSaving ? 0.6 : 1,
                  }}
                >
                  {approvalSaving ? "Saving..." : "Done"}
                </button>
                <button
                  type="button"
                  disabled={approvalSaving}
                  onClick={() => {
                    setSelectedApproval(null);
                    setFinalPaymentProof(null);
                    setError("");
                  }}
                  style={{
                    ...buttonStyle,
                    background: "#475569",
                    color: "white",
                  }}
                >
                  Cancel
                </button>
              </div>
            </form>
          </section>
        )}
      </div>
    );
  }

  return (
    <div style={{ width: "100%", color: "#e5e7eb" }}>
      {isAdmin && (
        <nav
          aria-label="Payments and Claims navigation"
          style={{
            display: "flex",
            alignItems: "center",
            gap: "10px",
            padding: "12px 16px",
            marginBottom: "22px",
            background: "#0f1f33",
            border: "1px solid #29394d",
            borderRadius: "10px",
          }}
        >
          {[
            { name: "Payments", path: "/payments" },
            { name: "Claims", path: "/claims" },
          ].map((item) => (
            <NavLink
              key={item.path}
              to={item.path}
              style={({ isActive }) => ({
                padding: "10px 22px",
                borderRadius: "7px",
                textDecoration: "none",
                fontWeight: "600",
                fontSize: "14px",
                color: isActive ? "#ffffff" : "#9aafc5",
                background: isActive ? "#087fae" : "transparent",
                border: isActive ? "1px solid #38bdf8" : "1px solid transparent",
              })}
            >
              {item.name}
            </NavLink>
          ))}
        </nav>
      )}

      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: "15px",
          marginBottom: "24px",
        }}
      >
        <div>
          <h2 style={{ fontSize: "26px", margin: "0 0 7px" }}>
            Payments Management
          </h2>
          <p style={{ color: "#94a3b8", margin: 0 }}>
            Manage claim payments, transactions and payment status.
          </p>
        </div>

      </div>

      {message && (
        <div
          style={{
            background: "#14532d",
            color: "#bbf7d0",
            padding: "12px",
            borderRadius: "7px",
            marginBottom: "16px",
          }}
        >
          {message}
        </div>
      )}

      {error && (
        <div
          style={{
            background: "#7f1d1d",
            color: "#fecaca",
            padding: "12px",
            borderRadius: "7px",
            marginBottom: "16px",
          }}
        >
          {error}
        </div>
      )}

      {canViewSubmittedTasks && (
        <div
          style={{
            background: "#1e293b",
            border: "1px solid #334155",
            borderRadius: "10px",
            padding: "20px",
            marginBottom: "22px",
          }}
        >
          <h3 style={{ marginTop: 0 }}>Submitted Adjuster Tasks</h3>
          <p style={{ color: "#94a3b8", marginTop: "-5px" }}>
            Review Adjuster inspection details and recommended amounts before creating a payment.
          </p>

          {submittedTasksError && (
            <p style={{ color: "#fca5a5" }}>{submittedTasksError}</p>
          )}

          {submittedTasksLoading ? (
            <p style={{ color: "#94a3b8" }}>Loading submitted tasks...</p>
          ) : submittedTasks.length === 0 ? (
            <p style={{ color: "#94a3b8" }}>No submitted Adjuster tasks found.</p>
          ) : (
            <div style={{ width: "100%", overflowX: "auto" }}>
              <table style={{
                width: "100%",
                minWidth: "850px",
                borderCollapse: "collapse",
                textAlign: "left",
              }}>
                <thead>
                  <tr style={{ background: "#0f172a" }}>
                    {[
                      "Task ID",
                      "Claim Number",
                      "Customer",
                      "Adjuster",
                      "Recommended Amount",
                      "Submitted At",
                      "Action",
                    ].map((heading) => (
                      <th key={heading} style={{
                        padding: "13px",
                        borderBottom: "1px solid #334155",
                      }}>
                        {heading}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {submittedTasks.map((task) => (
                    <tr key={task.task_id}>
                      <td style={cellStyle}>{task.task_id}</td>
                      <td style={cellStyle}>
                        {task.claim?.claim_number || task.claim_number || "—"}
                      </td>
                      <td style={cellStyle}>
                        {task.customer?.customer_name || task.customer_name || "—"}
                      </td>
                      <td style={cellStyle}>
                        {task.adjuster?.full_name || "—"}
                      </td>
                      <td style={cellStyle}>
                        ₹{Number(task.recommended_amount || 0).toLocaleString("en-IN")}
                      </td>
                      <td style={cellStyle}>
                        {task.submitted_at
                          ? new Date(task.submitted_at).toLocaleString()
                          : "—"}
                      </td>
                      <td style={cellStyle}>
                        <button
                          onClick={() => openTaskDetails(task.task_id)}
                          style={{
                            ...buttonStyle,
                            background: "#2563eb",
                            color: "white",
                          }}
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
        </div>
      )}

      {(taskDetailsLoading || selectedTask) && (
        <div style={{
          background: "#1e293b",
          border: "1px solid #475569",
          borderRadius: "10px",
          padding: "22px",
          marginBottom: "22px",
        }}>
          <div style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: "12px",
            flexWrap: "wrap",
          }}>
            <h3 style={{ marginTop: 0 }}>Adjuster Submission Details</h3>
            <button
              onClick={closeTaskDetails}
              style={{ ...buttonStyle, background: "#475569", color: "white" }}
            >
              Close
            </button>
          </div>

          {taskDetailsLoading && !selectedTask ? (
            <p>Loading task details...</p>
          ) : selectedTask && (
            <>
              {(() => {
                const task = selectedTask;
                const claim = task.claim || {};
                const customer = task.customer || {};
                const policy = task.policy || {};
                const adjuster = task.adjuster || {};
                const existingPaymentRequest = paymentRequests.find(
                  (request) => String(request.task_id) === String(task.task_id)
                );

                const infoCard = (heading, entries) => (
                  <section style={{
                    background: "#0f172a",
                    border: "1px solid #334155",
                    borderRadius: "8px",
                    padding: "16px",
                    minWidth: 0,
                  }}>
                    <h4 style={{ marginTop: 0 }}>{heading}</h4>
                    <div style={{ display: "grid", gap: "12px" }}>
                      {entries.map(([label, value]) => (
                        <div key={label}>
                          <div style={{ color: "#94a3b8", fontSize: "12px" }}>
                            {label}
                          </div>
                          <div style={{
                            color: "#e5e7eb",
                            overflowWrap: "anywhere",
                          }}>
                            {value === null || value === undefined || value === ""
                              ? "—"
                              : String(value)}
                          </div>
                        </div>
                      ))}
                    </div>
                  </section>
                );

                const fileCard = (heading, file) => (
                  <section style={{
                    background: "#0f172a",
                    border: "1px solid #334155",
                    borderRadius: "8px",
                    padding: "16px",
                  }}>
                    <h4 style={{ marginTop: 0 }}>{heading}</h4>
                    {!file ? (
                      <p style={{ color: "#94a3b8" }}>
                        File unavailable or not uploaded.
                      </p>
                    ) : (
                      <>
                        {file.type?.startsWith("image/") && (
                          <img
                            src={file.url}
                            alt={heading}
                            style={{
                              display: "block",
                              maxWidth: "100%",
                              maxHeight: "280px",
                              objectFit: "contain",
                              borderRadius: "6px",
                              marginBottom: "12px",
                            }}
                          />
                        )}
                        <a
                          href={file.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          style={{ color: "#60a5fa" }}
                        >
                          View / Open File
                        </a>
                      </>
                    )}
                  </section>
                );

                return (
                  <>
                    <div style={{
                      display: "grid",
                      gridTemplateColumns: "repeat(auto-fit, minmax(230px, 1fr))",
                      gap: "14px",
                    }}>
                      {infoCard("Task Information", [
                        ["Task ID", task.task_id],
                        ["Title", task.title],
                        ["Description", task.description],
                        ["Due Date", task.due_date],
                        ["Priority", task.priority],
                        ["Status", task.status],
                        ["Recommended Amount", task.recommended_amount
                          ? `₹ ${task.recommended_amount}` : "—"],
                        ["Submitted At", task.submitted_at
                          ? new Date(task.submitted_at).toLocaleString() : "—"],
                      ])}

                      {infoCard("Claim Information", [
                        ["Claim ID", claim.claim_id || task.claim_id],
                        ["Claim Number", claim.claim_number || task.claim_number],
                        ["Claim Amount", claim.claim_amount ? `₹ ${claim.claim_amount}` : "—"],
                        ["Incident Date", claim.incident_date],
                        ["Filed Date", claim.filed_date],
                        ["Claim Status", claim.status],
                        ["Claim Description", claim.description],
                      ])}

                      {infoCard("Customer Information", [
                        ["Customer ID", customer.customer_id],
                        ["Customer Code", customer.customer_code],
                        ["Customer Name", customer.customer_name || task.customer_name],
                        ["Email", customer.email],
                        ["Phone", customer.phone],
                        ["Address", customer.address],
                      ])}

                      {infoCard("Policy Information", [
                        ["Policy ID", policy.policy_id || claim.policy_id],
                        ["Policy Number", policy.policy_number],
                        ["Policy Name", policy.policy_name],
                        ["Policy Type", policy.policy_type],
                        ["Policy Details", policy.policy_details],
                        ["Coverage Amount", policy.coverage_amount
                          ? `₹ ${policy.coverage_amount}` : "—"],
                        ["Start Date", policy.start_date],
                        ["End Date", policy.end_date],
                        ["Policy Status", policy.status],
                      ])}

                      {infoCard("Adjuster Information", [
                        ["Adjuster ID", task.adjuster_id],
                        ["Name", adjuster.full_name],
                        ["Email", adjuster.email],
                        ["Phone", adjuster.phone],
                        ["Department", adjuster.department],
                      ])}
                    </div>

                    <div style={{
                      display: "grid",
                      gridTemplateColumns: "repeat(auto-fit, minmax(230px, 1fr))",
                      gap: "14px",
                      marginTop: "14px",
                    }}>
                      {fileCard("Adjuster Photo", taskImages.adjuster)}
                      {fileCard("Vehicle Inspection Photo", taskImages.vehicle)}
                    </div>

                    {existingPaymentRequest && (
                      <div style={{
                        marginTop: "20px",
                        padding: "16px",
                        background: "#172554",
                        border: "1px solid #3b82f6",
                        borderRadius: "8px",
                      }}>
                        <strong>Payment Approval Request Already Exists</strong>
                        <p>Request ID: #{existingPaymentRequest.request_id}</p>
                        <p>Status: {existingPaymentRequest.request_status}</p>
                        <p>Requested Amount: ₹ {existingPaymentRequest.amount}</p>
                        <p>Claim Status: {existingPaymentRequest.claim_status || "Unknown"}</p>
                        <span style={{ color: "#bfdbfe" }}>
                          A second request cannot be created for this task.
                        </span>
                      </div>
                    )}

                    {(isAdmin || isPayment) && !existingPaymentRequest && (
                      <div style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "12px",
                        flexWrap: "wrap",
                        marginTop: "20px",
                      }}>
                        <button
                          onClick={() => handleCreatePaymentFromTask(task)}
                          style={{
                            ...buttonStyle,
                            background: "#16a34a",
                            color: "white",
                          }}
                        >
                          Add Payment
                        </button>

                        <span style={{ color: "#94a3b8" }}>
                          A real payment is created only after the claim is Approved
                          and this request is approved.
                        </span>
                      </div>
                    )}

                          {(isAdmin || isPayment) && showForm && paymentFormInTaskView && !existingPaymentRequest && (
        <div
          style={{
            background: "#1e293b",
            border: "1px solid #334155",
            borderRadius: "10px",
            padding: "22px",
            marginBottom: "22px",
          }}
        >
          <h3 style={{ marginTop: 0, marginBottom: "20px" }}>
            {editingId ? "Edit Payment" : "Request Payment Approval"}
          </h3>

          <form onSubmit={handleSubmit}>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
                gap: "18px",
              }}
            >
              <label>
                Claim ID
                <input
                  style={inputStyle}
                  type="number"
                  name="claim_id"
                  value={form.claim_id}
                  onChange={handleChange}
                  min="1"
                  required
                />
              </label>

              <label>
                Amount (₹)
                <input
                  style={inputStyle}
                  type="number"
                  name="amount"
                  value={form.amount}
                  onChange={handleChange}
                  min="0.01"
                  step="0.01"
                  required
                />
              </label>

              <label>
                Payment Date
                <input
                  style={inputStyle}
                  type="date"
                  name="payment_date"
                  value={form.payment_date}
                  onChange={handleChange}
                />
              </label>

              <label>
                Payment Method
                <select
                  style={inputStyle}
                  name="payment_method"
                  value={form.payment_method}
                  onChange={handleChange}
                >
                  <option value="Bank Transfer">Bank Transfer</option>
                  <option value="Cheque">Cheque</option>
                  <option value="UPI">UPI</option>
                  <option value="Cash">Cash</option>
                  <option value="Card">Card</option>
                  <option value="Other">Other</option>
                </select>
              </label>

              <label>
                Payment Status
                <select
                  style={inputStyle}
                  name="payment_status"
                  value={form.payment_status}
                  onChange={handleChange}
                >
                  <option value="Pending">Pending</option>
                  <option value="Processing">Processing</option>
                  <option value="Completed">Completed</option>
                  <option value="Failed">Failed</option>
                  <option value="Cancelled">Cancelled</option>
                </select>
              </label>

              <label style={{ gridColumn: "1 / -1" }}>
                Payment Document (Optional — PDF, JPG, PNG or WEBP; max 5 MB)
                <input
                  style={{ ...inputStyle, background: "#1e293b" }}
                  type="file"
                  accept=".pdf,.jpg,.jpeg,.png,.webp"
                  onChange={(e) =>
                    setPaymentDocument(e.target.files?.[0] || null)
                  }
                />
                {paymentDocument && (
                  <span style={{
                    display: "block",
                    marginTop: "6px",
                    color: "#94a3b8"
                  }}>
                    Selected: {paymentDocument.name}
                  </span>
                )}
              </label>
            </div>

            <div
              style={{
                display: "flex",
                gap: "10px",
                marginTop: "22px",
              }}
            >
              <button
                type="submit"
                style={{
                  ...buttonStyle,
                  background: "#2563eb",
                  color: "white",
                }}
              >
                {editingId ? "Update Payment" : "Done"}
              </button>

              <button
                type="button"
                onClick={() => { handleCancel(); setPaymentFormInTaskView(false); }}
                style={{
                  ...buttonStyle,
                  background: "#475569",
                  color: "white",
                }}
              >
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}

                  </>
                );
              })()}
            </>
          )}
        </div>
      )}

{showForm && !paymentFormInTaskView && editingId && (
        <div
          style={{
            background: "#1e293b",
            border: "1px solid #334155",
            borderRadius: "10px",
            padding: "22px",
            marginBottom: "22px",
          }}
        >
          <h3 style={{ marginTop: 0, marginBottom: "20px" }}>
            Edit Payment
          </h3>

          <form onSubmit={handleSubmit}>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(230px, 1fr))",
                gap: "18px",
              }}
            >
              {isAdmin && (
                <>
                  <label>
                    Claim ID
                    <input
                      style={inputStyle}
                      type="number"
                      name="claim_id"
                      value={form.claim_id}
                      onChange={handleChange}
                      min="1"
                      required
                    />
                  </label>

                  <label>
                    Amount (₹)
                    <input
                      style={inputStyle}
                      type="number"
                      name="amount"
                      value={form.amount}
                      onChange={handleChange}
                      min="0.01"
                      step="0.01"
                      required
                    />
                  </label>
                </>
              )}

              <label>
                Payment Date
                <input
                  style={inputStyle}
                  type="date"
                  name="payment_date"
                  value={form.payment_date}
                  onChange={handleChange}
                />
              </label>

              <label>
                Payment Method
                <select
                  style={inputStyle}
                  name="payment_method"
                  value={form.payment_method}
                  onChange={handleChange}
                >
                  <option value="Bank Transfer">Bank Transfer</option>
                  <option value="Cheque">Cheque</option>
                  <option value="UPI">UPI</option>
                  <option value="Cash">Cash</option>
                  <option value="Card">Card</option>
                  <option value="Other">Other</option>
                </select>
              </label>


              <label>
                Payment Proof (Optional — PDF, JPG, PNG or WEBP; max 5 MB)
                <input
                  style={inputStyle}
                  type="file"
                  accept=".pdf,.jpg,.jpeg,.png,.webp"
                  onChange={(e) => setPaymentDocument(e.target.files?.[0] || null)}
                />
                {paymentDocument && (
                  <small>Selected: {paymentDocument.name}</small>
                )}
              </label>

              <label>
                Payment Status
                <select
                  style={inputStyle}
                  name="payment_status"
                  value={form.payment_status}
                  onChange={handleChange}
                >
                  <option value="Pending">Pending</option>
                  <option value="Processing">Processing</option>
                  {!isPayment && (
                    <option value="Completed">Completed</option>
                  )}
                  <option value="Failed">Failed</option>
                  <option value="Cancelled">Cancelled</option>
                </select>
              </label>
            </div>

            <div style={{ display: "flex", gap: "10px", marginTop: "22px" }}>
              <button
                type="submit"
                style={{
                  ...buttonStyle,
                  background: "#2563eb",
                  color: "white",
                }}
              >
                Update Payment
              </button>

              <button
                type="button"
                onClick={handleCancel}
                style={{
                  ...buttonStyle,
                  background: "#475569",
                  color: "white",
                }}
              >
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}



      <div
        style={{
          background: "#1e293b",
          border: "1px solid #334155",
          borderRadius: "10px",
          padding: "20px",
          width: "100%",
          boxSizing: "border-box",
        }}
      >
        <input
          style={{
            ...inputStyle,
            maxWidth: "400px",
            marginTop: 0,
            marginBottom: "20px",
          }}
          type="text"
          placeholder="Search by payment ID, claim ID, method or status..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />

        {loading ? (
          <p>Loading payments...</p>
        ) : filteredPayments.length === 0 ? (
          <p style={{ color: "#94a3b8" }}>No payments found.</p>
        ) : (
          <div style={{ width: "100%", overflowX: "auto" }}>
            <table
              style={{
                width: "100%",
                minWidth: "850px",
                borderCollapse: "collapse",
                textAlign: "left",
              }}
            >
              <thead>
                <tr style={{ background: "#0f172a" }}>
                  {[
                    "Payment ID",
                    "Claim ID",
                    "Amount",
                    "Payment Date",
                    "Method",
                    "Verification",
                    "Status",
                    "Payment Proof",
                    "Actions",
                  ].map((heading) => (
                    <th
                      key={heading}
                      style={{
                        padding: "14px",
                        borderBottom: "1px solid #334155",
                      }}
                    >
                      {heading}
                    </th>
                  ))}
                </tr>
              </thead>

              <tbody>
                {filteredPayments.map((payment) => (
                  <tr key={payment.payment_id}>
                    <td style={cellStyle}>{payment.payment_id}</td>
                    <td style={cellStyle}>{payment.claim_id}</td>
                    <td style={cellStyle}>
                      ₹{Number(payment.amount).toLocaleString("en-IN")}
                    </td>
                    <td style={cellStyle}>
                      {payment.payment_date || "Not scheduled"}
                    </td>
                    <td style={cellStyle}>{payment.payment_method}</td>
                    <td style={cellStyle}>
                      {payment.verification_status || "Not Required"}
                    </td>
                    <td style={cellStyle}>
                      <span
                        style={{
                          color: statusColor(payment.payment_status),
                          fontWeight: "600",
                        }}
                      >
                        {payment.payment_status === "Completed"
                          ? "Payment Done"
                          : payment.payment_status}
                      </span>
                    </td>
                    <td style={cellStyle}>
                      {payment.payment_request_id ? (
                        <button
                          onClick={() => handleDownloadPaymentProof(payment)}
                          style={{
                            ...buttonStyle,
                            background: "#475569",
                            color: "white",
                          }}
                        >
                          Download Proof
                        </button>
                      ) : "—"}
                    </td>
                    <td style={cellStyle}>
                      <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                        <button
                          onClick={() => handleEdit(payment)}
                          style={{
                            ...buttonStyle,
                            background: "#2563eb",
                            color: "white",
                          }}
                        >
                          Edit
                        </button>

                        {isAdmin && payment.payment_status !== "Completed" && (
                          <button
                            onClick={() => handlePaymentDone(payment)}
                            style={{
                              ...buttonStyle,
                              background: "#16a34a",
                              color: "white",
                            }}
                          >
                            Done
                          </button>
                        )}

                        <button
                          onClick={() => handleDelete(payment.payment_id)}
                          style={{
                            ...buttonStyle,
                            background: "#dc2626",
                            color: "white",
                          }}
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
      </div>
    </div>
  );
}

export default Payments;
