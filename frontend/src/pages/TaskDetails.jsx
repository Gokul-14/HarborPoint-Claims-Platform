import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  getTask,
  rejectTask,
  submitTask,
  getTaskUpload,
} from "../services/tasksService";
import { getClaimAttachment } from "../services/claimsService";

function TaskDetails() {
  const { taskId } = useParams();
  const navigate = useNavigate();

  const currentUser = JSON.parse(sessionStorage.getItem("user") || "{}");
  const isAdmin = currentUser.role === "Admin";
  const isAdjuster = currentUser.role === "Adjuster";

  const [task, setTask] = useState(null);
  const [adjusterFile, setAdjusterFile] = useState(null);
  const [vehicleFile, setVehicleFile] = useState(null);
  const [recommendedAmount, setRecommendedAmount] = useState("");
  const [images, setImages] = useState({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const inputStyle = {
    width: "100%",
    padding: "12px",
    marginTop: "8px",
    borderRadius: "7px",
    border: "1px solid #475569",
    background: "#0f172a",
    color: "#e5e7eb",
    boxSizing: "border-box",
  };

  const cardStyle = {
    background: "#1e293b",
    border: "1px solid #334155",
    borderRadius: "12px",
    padding: "22px",
    minWidth: 0,
  };

  const labelStyle = {
    color: "#94a3b8",
    fontSize: "13px",
    marginBottom: "5px",
  };

  const valueStyle = {
    color: "#e5e7eb",
    fontSize: "15px",
    overflowWrap: "anywhere",
  };

  const loadTask = async () => {
    setLoading(true);
    setError("");

    try {
      const response = await getTask(taskId);
      const taskData = response.data;
      setTask(taskData);
      setRecommendedAmount(taskData.recommended_amount || "");

      const imageResults = await Promise.all(
        [
          ["adjuster", taskData.adjuster_photo_url],
          ["vehicle", taskData.vehicle_inspection_photo_url],
        ].map(async ([key, imageUrl]) => {
          if (!imageUrl) return [key, null];

          const imageResponse = await getTaskUpload(taskId, key);
          return [key, { url: URL.createObjectURL(imageResponse.data), type: imageResponse.data.type }];
        })
      );

      setImages(Object.fromEntries(imageResults));
    } catch (err) {
      setError(
        err.response?.data?.error ||
        err.response?.data?.message ||
        "Unable to load task details."
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    let createdUrls = [];

    const load = async () => {
      setLoading(true);
      setError("");
      setImages({});

      try {
        // Load the task details first.
        const response = await getTask(taskId);

        if (!active) return;

        const taskData = response.data;
        setTask(taskData);
        setRecommendedAmount(taskData.recommended_amount || "");

        // Load attachments separately. An attachment failure
        // must not prevent the task details from being displayed.
        const imageResults = await Promise.all(
          [
            ["adjuster", taskData.adjuster_photo_url],
            ["vehicle", taskData.vehicle_inspection_photo_url],
          ].map(async ([key, imageUrl]) => {
            if (!imageUrl) return [key, null];

            try {
              const imageResponse = await getTaskUpload(taskId, key);
              const objectUrl = URL.createObjectURL(imageResponse.data);
              createdUrls.push(objectUrl);

              return [
                key,
                { url: objectUrl, type: imageResponse.data.type }
              ];
            } catch (uploadError) {
              console.warn(`Unable to load ${key} attachment:`, uploadError);
              return [key, null];
            }
          })
        );

        if (active) {
          setImages(Object.fromEntries(imageResults));
        }
      } catch (err) {
        if (active) {
          setError(
            err.response?.data?.error ||
            err.response?.data?.message ||
            "Unable to load task details."
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    load();

    return () => {
      active = false;
      createdUrls.forEach((url) => URL.revokeObjectURL(url));
    };
  }, [taskId]);

  const handleDownloadClaimAttachment = async (attachment) => {
    try {
      const response = await getClaimAttachment(
        task.claim_id,
        attachment.attachment_id
      );

      const url = URL.createObjectURL(response.data);
      const link = document.createElement("a");
      link.href = url;
      link.download = attachment.original_filename || "claim_document";
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(
        err.response?.data?.error || "Unable to download claim document."
      );
    }
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError("");
    setMessage("");

    if (!adjusterFile || !vehicleFile) {
      setError("Please select both required files.");
      return;
    }

    const formData = new FormData();
    formData.append("recommended_amount", recommendedAmount);
    formData.append("adjuster_photo", adjusterFile);
    formData.append("vehicle_inspection_photo", vehicleFile);

    try {
      setSaving(true);
      const response = await submitTask(taskId, formData);
      setTask(response.data.task);
      setMessage("Task submitted successfully. It is now waiting for Admin review.");
      setAdjusterFile(null);
      setVehicleFile(null);
      await loadTask();
    } catch (err) {
      setError(
        err.response?.data?.error ||
        err.response?.data?.message ||
        "Unable to submit task."
      );
    } finally {
      setSaving(false);
    }
  };

  const handleReject = async () => {
    if (!window.confirm("Are you sure you want to reject this assigned task?")) {
      return;
    }

    try {
      setSaving(true);
      setError("");
      setMessage("");

      const response = await rejectTask(taskId);
      setTask(response.data.task);
      setMessage("Task rejected successfully.");
    } catch (err) {
      setError(
        err.response?.data?.error ||
        err.response?.data?.message ||
        "Unable to reject task."
      );
    } finally {
      setSaving(false);
    }
  };

  const Info = ({ label, value }) => (
    <div style={{ minWidth: 0 }}>
      <div style={labelStyle}>{label}</div>
      <div style={valueStyle}>{value || "—"}</div>
    </div>
  );

  const ImagePreview = ({ title, file }) => (
    <div style={{ minWidth: 0 }}>
      <h3 style={{ fontSize: "15px", marginBottom: "10px" }}>{title}</h3>
      {file?.url ? (
        file.type?.startsWith("image/") ? (
          <a href={file.url} target="_blank" rel="noreferrer">
            <img
              src={file.url}
              alt={title}
              style={{
                width: "100%",
                maxWidth: "420px",
                maxHeight: "300px",
                objectFit: "contain",
                background: "#0f172a",
                borderRadius: "8px",
                border: "1px solid #475569",
              }}
            />
          </a>
        ) : (
          <a
            href={file.url}
            download
            target="_blank"
            rel="noreferrer"
            style={{ color: "#67e8f9", fontWeight: "600" }}
          >
            Download {title} ({file.type || "document"})
          </a>
        )
      ) : (
        <p style={{ color: "#94a3b8" }}>No file uploaded.</p>
      )}
    </div>
  );

  if (loading) {
    return <div style={{ padding: "28px", color: "#e5e7eb" }}>Loading task details...</div>;
  }

  if (!task) {
    return (
      <div style={{ padding: "28px", color: "#e5e7eb" }}>
        <p>{error || "Task not found."}</p>
        <button onClick={() => navigate("/tasks")}>Back to Tasks</button>
      </div>
    );
  }

  const claim = task.claim || {};
  const policy = task.policy || {};
  const customer = task.customer || {};
  const canAdjusterAct =
    isAdjuster &&
    ["assigned", "pending", "in progress"].includes((task.status || "").trim().toLowerCase());

  return (
    <div style={{
      width: "100%",
      minHeight: "100vh",
      padding: "28px",
      boxSizing: "border-box",
      color: "#e5e7eb",
    }}>
      <div style={{
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
        flexWrap: "wrap",
        gap: "12px",
        marginBottom: "22px",
      }}>
        <div>
          <h1 style={{ fontSize: "26px", marginBottom: "6px" }}>
            Task Details
          </h1>
          <p style={{ color: "#94a3b8" }}>Task ID: {task.task_id}</p>
        </div>

        <button
          onClick={() => navigate("/tasks")}
          style={{
            padding: "11px 17px",
            border: "none",
            borderRadius: "7px",
            background: "#475569",
            color: "white",
            cursor: "pointer",
            fontWeight: "600",
          }}
        >
          Back to Tasks
        </button>
      </div>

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

      <div style={{
        display: "grid",
        gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))",
        gap: "18px",
      }}>
        <section style={cardStyle}>
          <h2 style={{ fontSize: "18px", marginBottom: "18px" }}>Task Information</h2>
          <div style={{ display: "grid", gap: "16px" }}>
            <Info label="Task ID" value={task.task_id} />
            <Info label="Title" value={task.title} />
            <Info label="Description" value={task.description} />
            <Info label="Due Date" value={task.due_date} />
            <Info label="Priority" value={task.priority} />
            <Info label="Status" value={task.status} />
            <Info label="Adjuster ID" value={task.adjuster_id} />
            <Info label="Recommended Amount" value={task.recommended_amount ? `₹ ${task.recommended_amount}` : "Not submitted"} />
            <Info label="Submitted At" value={task.submitted_at ? new Date(task.submitted_at).toLocaleString() : "—"} />
            <Info label="Rejected At" value={task.rejected_at ? new Date(task.rejected_at).toLocaleString() : "—"} />
          </div>
        </section>

        <section style={cardStyle}>
          <h2 style={{ fontSize: "18px", marginBottom: "18px" }}>Claim Information</h2>
          <div style={{ display: "grid", gap: "16px" }}>
            <Info label="Claim ID" value={claim.claim_id || task.claim_id} />
            <Info label="Claim Number" value={claim.claim_number || task.claim_number} />
            <Info label="Claim Amount" value={claim.claim_amount ? `₹ ${claim.claim_amount}` : "—"} />
            <Info label="Incident Date" value={claim.incident_date} />
            <Info label="Filed Date" value={claim.filed_date} />
            <Info label="Claim Status" value={claim.status} />
            <Info label="Claim Description" value={claim.description} />
          </div>
        </section>

        <section style={cardStyle}>
          <h2 style={{ fontSize: "18px", marginBottom: "18px" }}>Customer Information</h2>
          <div style={{ display: "grid", gap: "16px" }}>
            <Info label="Customer ID" value={customer.customer_id} />
            <Info label="Customer Code" value={customer.customer_code} />
            <Info label="Customer Name" value={customer.customer_name || task.customer_name} />
            <Info label="Email" value={customer.email} />
            <Info label="Phone" value={customer.phone} />
            <Info label="Address" value={customer.address} />
          </div>
        </section>

        <section style={cardStyle}>
          <h2 style={{ fontSize: "18px", marginBottom: "18px" }}>Policy Information</h2>
          <div style={{ display: "grid", gap: "16px" }}>
            <Info label="Policy ID" value={policy.policy_id || claim.policy_id} />
            <Info label="Policy Number" value={policy.policy_number} />
            <Info label="Policy Name" value={policy.policy_name} />
            <Info label="Policy Type" value={policy.policy_type} />
            <Info label="Coverage Amount" value={policy.coverage_amount ? `₹ ${policy.coverage_amount}` : "—"} />
            <Info label="Start Date" value={policy.start_date} />
            <Info label="End Date" value={policy.end_date} />
            <Info label="Policy Status" value={policy.status} />
          </div>
        </section>
      </div>

        {canAdjusterAct && (
        <section style={{ ...cardStyle, marginTop: "18px" }}>
          <h2 style={{ fontSize: "18px", marginBottom: "8px" }}>
            Submit Inspection
          </h2>
          <p style={{ color: "#94a3b8", marginBottom: "20px" }}>
            Upload your Adjuster file and vehicle inspection file. Enter the amount you recommend for this claim.
          </p>

          <form onSubmit={handleSubmit}>
            <div style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))",
              gap: "18px",
            }}>
              <label>
                Recommended Amount (₹)
                <input
                  style={inputStyle}
                  type="number"
                  min="0.01"
                  step="0.01"
                  value={recommendedAmount}
                  onChange={(event) => setRecommendedAmount(event.target.value)}
                  placeholder="Enter recommended amount"
                  required
                />
              </label>

              <label>
                Adjuster Photo
                <input
                  style={inputStyle}
                  type="file"
                  accept=".jpg,.jpeg,.png,.webp,.doc,.docx,.pdf"
                  onChange={(event) => setAdjusterFile(event.target.files?.[0] || null)}
                  required
                />
                <small style={{ color: "#94a3b8" }}>JPG, PNG, WEBP, DOC, DOCX or PDF. Maximum 5 MB.</small>
              </label>

              <label>
                Vehicle Inspection Photo
                <input
                  style={inputStyle}
                  type="file"
                  accept=".jpg,.jpeg,.png,.webp,.doc,.docx,.pdf"
                  onChange={(event) => setVehicleFile(event.target.files?.[0] || null)}
                  required
                />
                <small style={{ color: "#94a3b8" }}>JPG, PNG, WEBP, DOC, DOCX or PDF. Maximum 5 MB.</small>
              </label>
            </div>

            <div style={{
              display: "flex",
              flexWrap: "wrap",
              gap: "12px",
              marginTop: "22px",
            }}>
              <button
                type="submit"
                disabled={saving}
                style={{
                  padding: "12px 18px",
                  border: "none",
                  borderRadius: "7px",
                  background: "#16a34a",
                  color: "white",
                  cursor: saving ? "not-allowed" : "pointer",
                  fontWeight: "600",
                  opacity: saving ? 0.6 : 1,
                }}
              >
                {saving ? "Submitting..." : "Done"}
              </button>

              <button
                type="button"
                onClick={handleReject}
                disabled={saving}
                style={{
                  padding: "12px 18px",
                  border: "none",
                  borderRadius: "7px",
                  background: "#dc2626",
                  color: "white",
                  cursor: saving ? "not-allowed" : "pointer",
                  fontWeight: "600",
                }}
              >
                Reject Task
              </button>
            </div>
          </form>
        </section>
      )}

      {!isAdmin && !isAdjuster && (
        <p style={{ color: "#fca5a5", marginTop: "20px" }}>
          Your account does not have permission to use this task page.
        </p>
      )}
    </div>
  );
}

export default TaskDetails;
