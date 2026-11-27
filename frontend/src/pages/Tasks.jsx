
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  getTasks,
  createTask,
  updateTask,
  deleteTask,
  rejectTask,
  getTaskUpload,
} from "../services/tasksService";

const emptyForm = {
  claim_id: "",
  adjuster_id: "",
  title: "",
  description: "",
  due_date: "",
  priority: "Medium",
  status: "Pending",
};

function Tasks() {
  const currentUser = JSON.parse(sessionStorage.getItem("user") || "{}");
  const isAdmin = currentUser.role === "Admin";
  const isAdjuster = currentUser.role === "Adjuster";
  const navigate = useNavigate();
  const [tasks, setTasks] = useState([]);
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const loadTasks = async () => {
    try {
      setLoading(true);
      setError("");
      const response = await getTasks();
      setTasks(response.data);
    } catch (err) {
      setError(
        err.response?.data?.message ||
        err.response?.data?.error ||
        "Unable to load tasks."
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTasks();
  }, []);

  const handleChange = (e) => {
    setForm({
      ...form,
      [e.target.name]: e.target.value,
    });
  };

  const openAdd = () => {
    setForm(emptyForm);
    setEditingId(null);
    setShowForm(true);
    setError("");
    setMessage("");
  };

  const handleEdit = (task) => {
    setForm({
      claim_id: String(task.claim_id),
      adjuster_id: String(task.adjuster_id),
      title: task.title || "",
      description: task.description || "",
      due_date: task.due_date || "",
      priority: task.priority || "Medium",
      status: task.status || "Pending",
    });

    setEditingId(task.task_id);
    setShowForm(true);
    setError("");
    setMessage("");
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    const data = {
      ...form,
      claim_id: Number(form.claim_id),
      adjuster_id: Number(form.adjuster_id),
    };

    try {
      setError("");
      setMessage("");

      if (editingId) {
        await updateTask(editingId, data);
        setMessage("Task updated successfully.");
      } else {
        await createTask(data);
        setMessage("Task created successfully.");
      }

      setForm(emptyForm);
      setEditingId(null);
      setShowForm(false);
      await loadTasks();
    } catch (err) {
      setError(
        err.response?.data?.message ||
        err.response?.data?.error ||
        "Unable to save task."
      );
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm("Are you sure you want to delete this task?")) {
      return;
    }

    try {
      setError("");
      setMessage("");
      await deleteTask(id);
      setMessage("Task deleted successfully.");
      await loadTasks();
    } catch (err) {
      setError(
        err.response?.data?.message ||
        err.response?.data?.error ||
        "Unable to delete task. Admin permission may be required."
      );
    }
  };

  const handleRejectTask = async (id) => {
    if (!window.confirm("Are you sure you want to reject this task?")) {
      return;
    }

    try {
      setError("");
      setMessage("");
      await rejectTask(id);
      setMessage("Task rejected successfully.");
      await loadTasks();
    } catch (err) {
      setError(
        err.response?.data?.message ||
        err.response?.data?.error ||
        "Unable to reject task."
      );
    }
  };

  const handleDownloadSubmission = async (taskId, imageType, label) => {
    try {
      const response = await getTaskUpload(taskId, imageType);
      const url = URL.createObjectURL(response.data);
      const link = document.createElement("a");
      link.href = url;
      link.download = `${label}_${taskId}`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1500);
    } catch (err) {
      setError(
        err.response?.data?.error ||
        `Unable to download ${label}.`
      );
    }
  };

  const handleCancel = () => {
    setForm(emptyForm);
    setEditingId(null);
    setShowForm(false);
    setError("");
  };

  const filteredTasks = tasks.filter((task) =>
    `${task.task_id} ${task.claim_id} ${task.adjuster_id} ${task.title} ${task.description} ${task.status} ${task.priority}`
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

  const priorityColor = {
    Low: "#94a3b8",
    Medium: "#60a5fa",
    High: "#fbbf24",
    Critical: "#f87171",
  };

  const statusColor = {
    Pending: "#fbbf24",
    "In Progress": "#60a5fa",
    Completed: "#4ade80",
    "On Hold": "#f87171",
    Rejected: "#ef4444",
    Submitted: "#c084fc",
  };

  return (
    <div style={{
      width: "100%",
      minHeight: "100vh",
      padding: "28px",
      boxSizing: "border-box",
      color: "#e5e7eb",
    }}>

      {/* Page Header */}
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
            Tasks Management
          </h1>
          <p style={{ color: "#94a3b8" }}>
            Manage claim assignments and operational tasks.
          </p>
        </div>

        {isAdmin && (
          <button
            onClick={openAdd}
            style={{ ...buttonStyle, background: "#2563eb" }}
          >
            + Add Task
          </button>
        )}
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

      {/* Add / Edit Task Form */}
      {isAdmin && showForm && (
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
            {editingId ? "Edit Task" : "Add New Task"}
          </h2>

          <div
            className="task-form-grid"
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
              gap: "0 22px",
            }}
          >
            <div style={fieldStyle}>
              <label>Claim ID</label>
              <input
                style={inputStyle}
                type="number"
                name="claim_id"
                value={form.claim_id}
                onChange={handleChange}
                min="1"
                placeholder="Enter claim ID"
                required
              />
            </div>

            <div style={fieldStyle}>
              <label>Adjuster ID</label>
              <input
                style={inputStyle}
                type="number"
                name="adjuster_id"
                value={form.adjuster_id}
                onChange={handleChange}
                min="1"
                placeholder="Enter adjuster ID"
                required
              />
            </div>

            <div style={fieldStyle}>
              <label>Task Title</label>
              <input
                style={inputStyle}
                type="text"
                name="title"
                value={form.title}
                onChange={handleChange}
                placeholder="Enter task title"
                required
              />
            </div>

            <div style={fieldStyle}>
              <label>Due Date</label>
              <input
                style={inputStyle}
                type="date"
                name="due_date"
                value={form.due_date}
                onChange={handleChange}
                required
              />
            </div>

            <div style={fieldStyle}>
              <label>Priority</label>
              <select
                style={inputStyle}
                name="priority"
                value={form.priority}
                onChange={handleChange}
              >
                <option value="Low">Low</option>
                <option value="Medium">Medium</option>
                <option value="High">High</option>
                <option value="Critical">Critical</option>
              </select>
            </div>

            <div style={fieldStyle}>
              <label>Status</label>
              <select
                style={inputStyle}
                name="status"
                value={form.status}
                onChange={handleChange}
              >
                <option value="Pending">Pending</option>
                <option value="In Progress">In Progress</option>
                <option value="Completed">Completed</option>
                <option value="On Hold">On Hold</option>
              </select>
            </div>

            <div style={{ ...fieldStyle, gridColumn: "1 / -1" }}>
              <label>Description</label>
              <textarea
                style={{
                  ...inputStyle,
                  minHeight: "100px",
                  resize: "vertical",
                }}
                name="description"
                value={form.description}
                onChange={handleChange}
                placeholder="Enter task description"
                required
              />
            </div>
          </div>

          <div style={{
            display: "flex",
            gap: "10px",
            flexWrap: "wrap",
          }}>
            <button
              type="submit"
              style={{ ...buttonStyle, background: "#16a34a" }}
            >
              {editingId ? "Update Task" : "Save Task"}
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

      {/* Task Directory */}
      <div style={{
        width: "100%",
        background: "#1e293b",
        border: "1px solid #334155",
        borderRadius: "12px",
        padding: "20px",
        boxSizing: "border-box",
      }}>
        <h2 style={{ marginBottom: "17px", fontSize: "19px" }}>
          Task Directory
        </h2>

        <input
          style={{
            ...inputStyle,
            maxWidth: "420px",
            marginTop: 0,
            marginBottom: "20px",
          }}
          type="text"
          placeholder="Search tasks by ID, title, status or priority..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />

        {loading ? (
          <p>Loading tasks...</p>
        ) : filteredTasks.length === 0 ? (
          <p style={{ color: "#94a3b8" }}>No tasks found.</p>
        ) : (
          <div style={{ width: "100%", overflowX: "auto" }}>
            <table style={{
              width: "100%",
              minWidth: "950px",
              borderCollapse: "collapse",
            }}>
              <thead>
                <tr style={{ background: "#0f172a", textAlign: "left" }}>
                  {[
                    "ID",
                    "Claim ID",
                    "Claim Number",
                    "Customer Name",
                    "Adjuster ID",
                    "Title",
                    "Due Date",
                    "Priority",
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
                {filteredTasks.map((task) => (
                  <tr key={task.task_id}>
                    <td style={cellStyle}>{task.task_id}</td>
                    <td style={cellStyle}>{task.claim_id}</td>
                    <td style={cellStyle}>{task.claim_number || "—"}</td>
                    <td style={cellStyle}>{task.customer_name || "—"}</td>
                    <td style={cellStyle}>{task.adjuster_id}</td>
                    <td style={cellStyle}>{task.title}</td>
                    <td style={cellStyle}>{task.due_date}</td>

                    <td style={cellStyle}>
                      <span style={{
                        color: priorityColor[task.priority] || "#cbd5e1",
                        fontWeight: "600",
                      }}>
                        {task.priority}
                      </span>
                    </td>

                    <td style={cellStyle}>
                      <span style={{
                        color: statusColor[task.status] || "#cbd5e1",
                        fontWeight: "600",
                      }}>
                        {task.status}
                      </span>
                    </td>

                    <td style={cellStyle}>
                      <div style={{
                        display: "flex",
                        gap: "8px",
                        flexWrap: "wrap",
                      }}>
                        {isAdjuster && (
                          <button
                            onClick={() => navigate(`/tasks/${task.task_id}`)}
                            style={{
                              ...buttonStyle,
                              background: "#0891b2",
                            }}
                          >
                            View
                          </button>
                        )}

                        {isAdjuster && ["Assigned", "Pending", "In Progress"].includes(task.status) && (
                          <button
                            onClick={() => handleRejectTask(task.task_id)}
                            style={{
                              ...buttonStyle,
                              background: "#dc2626",
                            }}
                          >
                            Reject
                          </button>
                        )}

                        {isAdmin && (
                          <>
                            <button
                              onClick={() => navigate(`/tasks/${task.task_id}`)}
                              style={{
                                ...buttonStyle,
                                background: "#0891b2",
                              }}
                            >
                              View
                            </button>

                            <button
                              onClick={() => handleEdit(task)}
                              style={{
                                ...buttonStyle,
                                background: "#2563eb",
                              }}
                            >
                              Edit
                            </button>

                            <button
                              onClick={() => handleDelete(task.task_id)}
                              style={{
                                ...buttonStyle,
                                background: "#dc2626",
                              }}
                            >
                              Delete
                            </button>
                          </>
                        )}
                      </div>

                      {isAdmin && task.recommended_amount && (
                        <div style={{
                          marginTop: "12px",
                          paddingTop: "10px",
                          borderTop: "1px solid #334155",
                          minWidth: "170px",
                        }}>
                          <div style={{
                            color: "#c4b5fd",
                            fontWeight: "700",
                            marginBottom: "8px",
                          }}>
                            Recommended: ₹ {task.recommended_amount}
                          </div>

                          {task.adjuster_photo_url && (
                            <button
                              onClick={() => handleDownloadSubmission(
                                task.task_id, "adjuster", "Adjuster_File"
                              )}
                              style={{
                                ...buttonStyle,
                                background: "#0e7490",
                                margin: "3px",
                              }}
                            >
                              Adjuster File
                            </button>
                          )}

                          {task.vehicle_inspection_photo_url && (
                            <button
                              onClick={() => handleDownloadSubmission(
                                task.task_id, "vehicle", "Vehicle_Inspection"
                              )}
                              style={{
                                ...buttonStyle,
                                background: "#0e7490",
                                margin: "3px",
                              }}
                            >
                              Vehicle File
                            </button>
                          )}
                        </div>
                      )}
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

export default Tasks;
