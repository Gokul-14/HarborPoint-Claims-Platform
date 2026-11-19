
import { useEffect, useState } from "react";
import {
  getPayments,
  createPayment,
  updatePayment,
  deletePayment,
} from "../services/paymentsService";

function Payments() {
  const emptyForm = {
    claim_id: "",
    amount: "",
    payment_date: "",
    payment_method: "Bank Transfer",
    payment_status: "Pending",
  };

  const [payments, setPayments] = useState([]);
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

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

  useEffect(() => {
    loadPayments();
  }, []);

  const handleChange = (e) => {
    setForm({
      ...form,
      [e.target.name]: e.target.value,
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    const data = {
      ...form,
      claim_id: Number(form.claim_id),
      amount: Number(form.amount),
      payment_date: form.payment_date || null,
    };

    try {
      setError("");
      setMessage("");

      if (editingId) {
        await updatePayment(editingId, data);
        setMessage("Payment updated successfully.");
      } else {
        await createPayment(data);
        setMessage("Payment created successfully.");
      }

      setForm(emptyForm);
      setEditingId(null);
      setShowForm(false);

      await loadPayments();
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

    setEditingId(payment.payment_id);
    setShowForm(true);
    setError("");
    setMessage("");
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

  return (
    <div style={{ width: "100%", color: "#e5e7eb" }}>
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

        <button
          onClick={() => {
            setForm(emptyForm);
            setEditingId(null);
            setShowForm(true);
            setError("");
            setMessage("");
          }}
          style={{
            ...buttonStyle,
            background: "#2563eb",
            color: "white",
          }}
        >
          + Add Payment
        </button>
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

      {showForm && (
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
            {editingId ? "Edit Payment" : "Add New Payment"}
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
                {editingId ? "Update Payment" : "Save Payment"}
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
                    "Status",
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
                      <span
                        style={{
                          color: statusColor(payment.payment_status),
                          fontWeight: "600",
                        }}
                      >
                        {payment.payment_status}
                      </span>
                    </td>
                    <td style={cellStyle}>
                      <div style={{ display: "flex", gap: "8px" }}>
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
