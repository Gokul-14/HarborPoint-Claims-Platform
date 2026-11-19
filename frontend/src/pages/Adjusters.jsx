
import { useEffect, useState } from "react";
import {
  getAdjusters,
  createAdjuster,
  updateAdjuster,
  deleteAdjuster,
} from "../services/adjustersService";

const emptyForm = {
  full_name: "",
  email: "",
  phone: "",
  department: "",
  active: true,
};

function Adjusters() {
  const [adjusters, setAdjusters] = useState([]);
  const [form, setForm] = useState(emptyForm);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [search, setSearch] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);

  const loadAdjusters = async () => {
    try {
      setLoading(true);
      setError("");
      const response = await getAdjusters();
      setAdjusters(response.data);
    } catch (err) {
      setError(
        err.response?.data?.message ||
        err.response?.data?.error ||
        "Unable to load adjusters."
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAdjusters();
  }, []);

  const handleChange = (e) => {
    const { name, value } = e.target;

    setForm((previous) => ({
      ...previous,
      [name]: name === "active" ? value === "true" : value,
    }));
  };

  const openAdd = () => {
    setForm(emptyForm);
    setEditingId(null);
    setShowForm(true);
    setError("");
    setMessage("");
  };

  const handleEdit = (adjuster) => {
    setForm({
      full_name: adjuster.full_name || "",
      email: adjuster.email || "",
      phone: adjuster.phone || "",
      department: adjuster.department || "",
      active: adjuster.active,
    });

    setEditingId(adjuster.adjuster_id);
    setShowForm(true);
    setError("");
    setMessage("");
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    try {
      setError("");
      setMessage("");

      if (editingId) {
        await updateAdjuster(editingId, form);
        setMessage("Adjuster updated successfully.");
      } else {
        await createAdjuster(form);
        setMessage("Adjuster created successfully.");
      }

      setForm(emptyForm);
      setEditingId(null);
      setShowForm(false);
      await loadAdjusters();
    } catch (err) {
      setError(
        err.response?.data?.message ||
        err.response?.data?.error ||
        "Unable to save adjuster."
      );
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm("Are you sure you want to delete this adjuster?")) {
      return;
    }

    try {
      setError("");
      setMessage("");
      await deleteAdjuster(id);
      setMessage("Adjuster deleted successfully.");
      await loadAdjusters();
    } catch (err) {
      setError(
        err.response?.data?.reason ||
        err.response?.data?.message ||
        err.response?.data?.error ||
        "Unable to delete adjuster."
      );
    }
  };

  const handleCancel = () => {
    setForm(emptyForm);
    setEditingId(null);
    setShowForm(false);
    setError("");
  };

  const filteredAdjusters = adjusters.filter((adjuster) =>
    `${adjuster.full_name} ${adjuster.email} ${adjuster.department}`
      .toLowerCase()
      .includes(search.toLowerCase())
  );

  const inputStyle = {
    width: "100%",
    padding: "12px",
    marginTop: "8px",
    borderRadius: "7px",
    border: "1px solid #475569",
    background: "#0f172a",
    color: "#e5e7eb",
    boxSizing: "border-box",
    fontSize: "14px",
  };

  const fieldStyle = {
    display: "flex",
    flexDirection: "column",
    minWidth: 0,
    marginBottom: "18px",
  };

  const buttonStyle = {
    padding: "11px 17px",
    border: "none",
    borderRadius: "7px",
    cursor: "pointer",
    fontWeight: "600",
    color: "white",
  };

  const cellStyle = {
    padding: "14px",
    borderBottom: "1px solid #334155",
    color: "#cbd5e1",
    textAlign: "left",
  };

  return (
    <div style={{
      width: "100%",
      minHeight: "100vh",
      padding: "28px",
      boxSizing: "border-box",
      color: "#e5e7eb",
    }}>

      {/* Header */}
      <div style={{
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
        flexWrap: "wrap",
        gap: "15px",
        marginBottom: "25px",
      }}>
        <div>
          <h1 style={{ fontSize: "26px", marginBottom: "7px" }}>
            Adjusters Management
          </h1>
          <p style={{ color: "#94a3b8" }}>
            Manage insurance claim adjuster records.
          </p>
        </div>

        <button
          onClick={openAdd}
          style={{ ...buttonStyle, background: "#2563eb" }}
        >
          + Add Adjuster
        </button>
      </div>

      {/* Messages */}
      {message && (
        <div style={{
          background: "#14532d",
          color: "#bbf7d0",
          padding: "13px",
          borderRadius: "8px",
          marginBottom: "16px",
        }}>
          {message}
        </div>
      )}

      {error && (
        <div style={{
          background: "#7f1d1d",
          color: "#fecaca",
          padding: "13px",
          borderRadius: "8px",
          marginBottom: "16px",
        }}>
          {error}
        </div>
      )}

      {/* Add / Edit Form */}
      {showForm && (
        <form
          onSubmit={handleSubmit}
          style={{
            width: "100%",
            boxSizing: "border-box",
            background: "#1e293b",
            border: "1px solid #334155",
            borderRadius: "12px",
            padding: "26px",
            marginBottom: "25px",
          }}
        >
          <h2 style={{ marginBottom: "22px" }}>
            {editingId ? "Edit Adjuster" : "Add New Adjuster"}
          </h2>

          <div
            className="adjuster-form-grid"
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
              gap: "0 22px",
            }}
          >
            <div style={fieldStyle}>
              <label>Full Name</label>
              <input
                style={inputStyle}
                type="text"
                name="full_name"
                value={form.full_name}
                onChange={handleChange}
                placeholder="Enter full name"
                required
              />
            </div>

            <div style={fieldStyle}>
              <label>Email Address</label>
              <input
                style={inputStyle}
                type="email"
                name="email"
                value={form.email}
                onChange={handleChange}
                placeholder="Enter email address"
                required
              />
            </div>

            <div style={fieldStyle}>
              <label>Phone Number</label>
              <input
                style={inputStyle}
                type="text"
                name="phone"
                value={form.phone}
                onChange={handleChange}
                placeholder="Enter phone number"
                required
              />
            </div>

            <div style={fieldStyle}>
              <label>Department</label>
              <input
                style={inputStyle}
                type="text"
                name="department"
                value={form.department}
                onChange={handleChange}
                placeholder="Enter department"
                required
              />
            </div>

            <div style={{ ...fieldStyle, gridColumn: "1 / -1" }}>
              <label>Employment Status</label>
              <select
                style={inputStyle}
                name="active"
                value={String(form.active)}
                onChange={handleChange}
              >
                <option value="true">Active</option>
                <option value="false">Inactive</option>
              </select>
            </div>
          </div>

          <div style={{
            display: "flex",
            gap: "10px",
            flexWrap: "wrap",
            marginTop: "5px",
          }}>
            <button
              type="submit"
              style={{ ...buttonStyle, background: "#16a34a" }}
            >
              {editingId ? "Update Adjuster" : "Save Adjuster"}
            </button>

            <button
              type="button"
              onClick={handleCancel}
              style={{ ...buttonStyle, background: "#475569" }}
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {/* Adjusters Table */}
      <div style={{
        width: "100%",
        background: "#1e293b",
        border: "1px solid #334155",
        borderRadius: "12px",
        padding: "20px",
        boxSizing: "border-box",
      }}>
        <h2 style={{ marginBottom: "17px", fontSize: "19px" }}>
          Adjuster Directory
        </h2>

        <input
          type="text"
          placeholder="Search by name, email or department..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          style={{
            ...inputStyle,
            maxWidth: "420px",
            marginTop: 0,
            marginBottom: "20px",
          }}
        />

        {loading ? (
          <p>Loading adjusters...</p>
        ) : filteredAdjusters.length === 0 ? (
          <p style={{ color: "#94a3b8" }}>No adjusters found.</p>
        ) : (
          <div style={{ width: "100%", overflowX: "auto" }}>
            <table style={{
              width: "100%",
              minWidth: "750px",
              borderCollapse: "collapse",
            }}>
              <thead>
                <tr style={{
                  background: "#0f172a",
                  textAlign: "left",
                }}>
                  {[
                    "ID",
                    "Full Name",
                    "Email",
                    "Phone",
                    "Department",
                    "Status",
                    "Actions",
                  ].map((heading) => (
                    <th key={heading} style={{
                      padding: "14px",
                      borderBottom: "1px solid #334155",
                    }}>
                      {heading}
                    </th>
                  ))}
                </tr>
              </thead>

              <tbody>
                {filteredAdjusters.map((adjuster) => (
                  <tr key={adjuster.adjuster_id}>
                    <td style={cellStyle}>{adjuster.adjuster_id}</td>
                    <td style={cellStyle}>{adjuster.full_name}</td>
                    <td style={cellStyle}>{adjuster.email}</td>
                    <td style={cellStyle}>{adjuster.phone}</td>
                    <td style={cellStyle}>{adjuster.department}</td>

                    <td style={cellStyle}>
                      <span style={{
                        color: adjuster.active ? "#4ade80" : "#f87171",
                        fontWeight: "600",
                      }}>
                        {adjuster.active ? "Active" : "Inactive"}
                      </span>
                    </td>

                    <td style={cellStyle}>
                      <div style={{
                        display: "flex",
                        gap: "8px",
                      }}>
                        <button
                          onClick={() => handleEdit(adjuster)}
                          style={{
                            ...buttonStyle,
                            background: "#2563eb",
                          }}
                        >
                          Edit
                        </button>

                        <button
                          onClick={() => handleDelete(adjuster.adjuster_id)}
                          style={{
                            ...buttonStyle,
                            background: "#dc2626",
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

export default Adjusters;
