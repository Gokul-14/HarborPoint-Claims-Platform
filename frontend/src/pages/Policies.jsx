
import { useEffect, useRef, useState } from "react";
import {
  getPolicies,
  createPolicy,
  updatePolicy,
  deletePolicy,
  createBulkPolicies,
} from "../services/policiesService";
import { getCustomers } from "../services/customersService";
import {
  verifySelectedCustomerDocument,
  verifyNewCustomerDocument,
  extractNewCustomerAadhaar,
} from "../services/ocrService";
import { generateCustomerCredentials } from "../services/clientsService";

const emptyForm = {
  customer_id: "",
  policy_name: "",
  policy_type: "Vehicle",
  coverage_amount: "",
  start_date: "",
  end_date: "",
  status: "Active",
  policy_details: {},
};

const hospitals = [
  "Apollo Hospitals",
  "Fortis Healthcare",
  "MIOT International",
  "MGM Healthcare",
  "Kauvery Hospital",
  "SIMS Hospital",
  "Gleneagles HealthCity",
  "Rajiv Gandhi Government General Hospital",
  "Sri Ramachandra Medical Centre",
  "Dr. Mehta's Hospitals",
  "Other",
];

const typeFields = {
  Vehicle: [
    ["registration_number", "Vehicle Registration Number"],
    ["vehicle_make", "Vehicle Make"],
    ["vehicle_model", "Vehicle Model"],
    ["chassis_number", "Chassis Number"],
    ["vehicle_year", "Manufacturing Year"],
    ["owner_name", "Vehicle Owner"],
    ["rc_number", "RC Number"],
  ],
  Health: [
    ["patient_name", "Patient Name"],
    ["date_of_birth", "Date of Birth"],
    ["gender", "Gender"],
    ["age", "Age"],
  ],
  Travel: [
    ["destination", "Destination"],
    ["traveller_name", "Traveller Name"],
    ["departure_date", "Departure Date"],
    ["return_date", "Return Date"],
  ],
  Life: [
    ["insured_person", "Insured Person"],
    ["nominee_name", "Nominee Name"],
    ["nominee_relation", "Nominee Relationship"],
    ["occupation", "Occupation"],
  ],
  Home: [
    ["property_address", "Property Address"],
    ["property_type", "Property Type"],
    ["property_owner", "Property Owner"],
    ["property_value", "Property Value"],
  ],
};

const emptyCustomerDocuments = {
  aadhaar: null,
  pan: null,
};

function Policies() {
  const currentUser = JSON.parse(sessionStorage.getItem("user") || "{}");
  const isAdmin = currentUser.role === "Admin";
  const isAdjuster = currentUser.role === "Adjuster";
  const [policies, setPolicies] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [form, setForm] = useState(emptyForm);
  const [search, setSearch] = useState("");
  const [editingId, setEditingId] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [credentialInfo, setCredentialInfo] = useState(null);
  const [credentialsLoading, setCredentialsLoading] = useState(false);
  const [credentialsError, setCredentialsError] = useState("");

  const [showBulkForm, setShowBulkForm] = useState(false);
  const [customerMode, setCustomerMode] = useState("existing");
  const [bulkCustomerId, setBulkCustomerId] = useState("");
  const [ocrResults, setOcrResults] = useState({});
  const ocrRequestIds = useRef({});
  const [ocrLoading, setOcrLoading] = useState({});
  const [ocrErrors, setOcrErrors] = useState({});
  const [documentSubmissionErrors, setDocumentSubmissionErrors] = useState({});


  const [newCustomer, setNewCustomer] = useState({
    customer_name: "",
    email: "",
    phone: "",
    address: "",
  });

  const [bulkPolicies, setBulkPolicies] = useState([
    { ...emptyForm, policy_details: {} },
  ]);

  const [customerDocuments, setCustomerDocuments] = useState({
    ...emptyCustomerDocuments,
  });

  const [bulkPolicyFiles, setBulkPolicyFiles] = useState([{}]);

  const inputStyle = {
    width: "100%",
    padding: "12px",
    marginTop: "8px",
    border: "1px solid #475569",
    borderRadius: "7px",
    background: "#1e293b",
    color: "white",
    boxSizing: "border-box",
    fontSize: "14px",
  };

  const fieldStyle = {
    display: "flex",
    flexDirection: "column",
    minWidth: 0,
    marginBottom: "17px",
  };

  const buttonStyle = {
    padding: "10px 16px",
    border: "none",
    borderRadius: "7px",
    cursor: "pointer",
    marginRight: "8px",
    marginBottom: "5px",
    color: "white",
    fontSize: "13px",
    fontWeight: "600",
  };

  const loadData = async () => {
    setLoading(true);

    try {
      const [policyResponse, customerResponse] = await Promise.all([
        getPolicies(),
        getCustomers(),
      ]);

      setPolicies(policyResponse.data);
      setCustomers(customerResponse.data.customers || []);
      setError("");
    } catch (err) {
      setError(
        err.response?.data?.error ||
          "Unable to load policies or customers. Please check your login."
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm((old) => ({ ...old, [name]: value }));
  };

  const handleDetailChange = (e) => {
    const { name, value } = e.target;

    setForm((old) => ({
      ...old,
      policy_details: {
        ...old.policy_details,
        [name]: value,
      },
    }));
  };

  const openAdd = () => {
    setEditingId(null);
    setForm(emptyForm);

    setCustomerMode("existing");
    setBulkCustomerId("");

    setNewCustomer({
      customer_name: "",
      email: "",
      phone: "",
      address: "",
    });

    setBulkPolicies([{ ...emptyForm, policy_details: {} }]);
    setCustomerDocuments({ ...emptyCustomerDocuments });
    setBulkPolicyFiles([{}]);
    setDocumentSubmissionErrors({});
    setOcrResults({});
    setOcrErrors({});

    setMessage("");
    if (isAdmin || isAdjuster) {
      setShowForm(false);
      setShowBulkForm(true);
    } else {
      setShowBulkForm(false);
      setShowForm(false);
    }
  };

  const openEdit = (policy) => {
    setEditingId(policy.policy_id);

    setForm({
      customer_id: String(policy.customer_id || ""),
      policy_name: policy.policy_name || "",
      policy_type: policy.policy_type || "Vehicle",
      coverage_amount: policy.coverage_amount ?? "",
      start_date: policy.start_date || "",
      end_date: policy.end_date || "",
      status: policy.status || "Active",
      policy_details: policy.policy_details || {},
    });

    setMessage("");
    setShowBulkForm(false);
    setShowForm(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setMessage("");

    const data = {
      ...form,
      customer_id: Number(form.customer_id),
      coverage_amount: Number(form.coverage_amount),
    };

    try {
      if (editingId) {
        await updatePolicy(editingId, data);
        setMessage("Policy updated successfully.");
      } else {
        const response = await createPolicy(data);

        setMessage(
          `Policy ${response.data.policy.policy_number} created successfully.`
        );
      }

      setShowForm(false);
      setForm(emptyForm);
      setEditingId(null);

      await loadData();
    } catch (err) {
      const details = err.response?.data?.details;

      setMessage(
        details?.join(" ") ||
          err.response?.data?.error ||
          "Unable to save policy."
      );
    } finally {
      setSaving(false);
    }
  };

  const updateBulkPolicy = (index, field, value) => {
    setBulkPolicies((old) =>
      old.map((item, i) =>
        i === index
          ? {
              ...item,
              [field]: value,
              ...(field === "policy_type" ? { policy_details: {} } : {}),
            }
          : item
      )
    );

    if (field === "policy_type") {
      setBulkPolicyFiles((old) =>
        old.map((files, i) => (i === index ? {} : files))
      );
    }
  };

  const updateBulkDetail = (index, field, value) => {
    setBulkPolicies((old) =>
      old.map((item, i) => {
        if (i !== index) return item;

        const details = {
          ...item.policy_details,
          [field]: value,
        };

        if (field === "marital_status") {
          [
            "spouse_name",
            "person_name",
            "marital_gender",
            "marital_mobile_number",
            "relationship",
          ].forEach((key) => delete details[key]);
        }

        return { ...item, policy_details: details };
      })
    );

    if (field === "marital_status") {
      setBulkPolicyFiles((old) =>
        old.map((files, i) =>
          i === index
            ? { ...files, marital_aadhaar: null }
            : files
        )
      );
    }
  };

  const updateNewCustomerField = (field, value) => {
    if (field === "customer_name" || field === "address") {
      ["aadhaar", "pan"].forEach((type) => {
        ocrRequestIds.current[type] = (ocrRequestIds.current[type] || 0) + 1;
      });
      setOcrLoading({});
    }

    setNewCustomer((old) => ({
      ...old,
      [field]: value,
    }));

    if (field === "customer_name" || field === "address") {
      // Keep Aadhaar extraction visible while customer details are reviewed.
      // PAN must be verified again after details change.
      setOcrResults((old) => ({
        ...old,
        pan: null,
      }));

      setOcrErrors((old) => ({
        ...old,
        pan: customerDocuments.pan
          ? "Customer details changed. Verify this document again."
          : "",
      }));
    }
  };

  const updateCustomerFile = (field, file) => {
    ocrRequestIds.current[field] = (ocrRequestIds.current[field] || 0) + 1;
    setCustomerDocuments((old) => ({
      ...old,
      [field]: file,
    }));

    setOcrResults((old) => ({
      ...old,
      [field]: null,
    }));

    setOcrErrors((old) => ({
      ...old,
      [field]: "",
    }));


    setDocumentSubmissionErrors((old) => ({
      ...old,
      [field]: "",
    }));

    if (file) {
      if (customerMode === "existing" && bulkCustomerId) {
        // Existing customer: preserve current document verification.
        handleVerifyDocument(field, file);
      } else if (customerMode === "new" && field === "aadhaar") {
        // New customer: Aadhaar OCR extraction.
        handleExtractNewCustomerAadhaar(file);
      } else if (customerMode === "new" && field === "pan") {
        // New customer: PAN OCR verification.
        handleVerifyNewCustomerDocument(field, file);
      }

    }
  };

  const updatePolicyFile = (index, field, file) => {
    setBulkPolicyFiles((old) =>
      old.map((files, i) =>
        i === index
          ? {
              ...files,
              [field]: file,
            }
          : files
      )
    );
  };

  const removeBulkPolicy = (index) => {
    setBulkPolicies((old) => old.filter((_, i) => i !== index));
    setBulkPolicyFiles((old) => old.filter((_, i) => i !== index));
  };

  const addBulkPolicy = () => {
    setBulkPolicies((old) => [
      ...old,
      { ...emptyForm, policy_details: {} },
    ]);

    setBulkPolicyFiles((old) => [...old, {}]);
  };

  const handleBulkSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setMessage("");

    try {
      if (customerMode === "new" && !newCustomer.customer_name.trim()) {
        throw new Error("Enter the customer name.");
      }

      if (customerMode === "existing" && !bulkCustomerId) {
        throw new Error("Select an existing customer.");
      }

      if (bulkPolicies.length === 0) {
        throw new Error("Add at least one policy.");
      }

    
      if (customerMode === "new") {
        if (!customerDocuments.aadhaar) {
          throw new Error("Upload the Aadhaar document.");
        }

        if (ocrLoading.aadhaar) {
          throw new Error("Wait for Aadhaar OCR extraction to finish.");
        }

        if (
          !ocrResults.aadhaar ||
          !["Extracted", "Match"].includes(ocrResults.aadhaar.overall_status)
        ) {
          throw new Error("Complete Aadhaar OCR extraction before submission.");
        }
      
      }

      // Existing-customer replacement files must have current OCR results.
      if (customerMode === "existing") {
        for (const type of ["aadhaar", "pan"]) {
          if (!customerDocuments[type]) continue;
          const result = ocrResults[type];
          if (!result) {
            throw new Error(`Verify the selected ${type.replace("_", " ")} document before submission.`);
          }
          if (ocrLoading[type]) {
            throw new Error(`Wait for ${type.replace("_", " ")} OCR verification to finish.`);
          }
          if (result.overall_status !== "Match") {
            throw new Error(`${type.replace("_", " ")} verification must show Match. Mismatch and Manual Review are blocked.`);
          }
        }
      }

      const formData = new FormData();

      formData.append("customer_mode", customerMode);

      if (customerMode === "new") {
        formData.append("customer", JSON.stringify(newCustomer));
      } else {
        formData.append("customer_id", bulkCustomerId);
      }

      const serializedPolicies = bulkPolicies.map((item, index) => {
        if (
          !item.coverage_amount ||
          Number(item.coverage_amount) <= 0
        ) {
          throw new Error(`Enter a valid coverage amount for Policy ${index + 1}.`);
        }

        if (!item.start_date || !item.end_date) {
          throw new Error(`Enter both dates for Policy ${index + 1}.`);
        }

        if (item.end_date < item.start_date) {
          throw new Error(`End date cannot be before start date in Policy ${index + 1}.`);
        }

        const details = { ...item.policy_details };

        if (item.policy_type === "Health") {
          if (details.hospital_name === "Other") {
            details.hospital_name = (
              details.other_hospital_name || ""
            ).trim();

            if (!details.hospital_name) {
              throw new Error(
                `Enter the hospital name for Health Policy ${index + 1}.`
              );
            }
          }

          delete details.other_hospital_name;

        }

        const maritalStatus = details.marital_status;
        const policyFiles = bulkPolicyFiles[index] || {};

        if (!["Married", "Unmarried"].includes(maritalStatus)) {
          throw new Error(
            `Select Married or Unmarried for Policy ${index + 1}.`
          );
        }

        if (!details.marital_gender) {
          throw new Error(`Select Gender for Policy ${index + 1}.`);
        }

        if (!policyFiles.marital_aadhaar) {
          throw new Error(
            `Upload the Aadhaar Card for Policy ${index + 1}.`
          );
        }

        if (maritalStatus === "Married") {
          if (!details.spouse_name?.trim()) {
            throw new Error(`Enter Spouse Name for Policy ${index + 1}.`);
          }

          if (!/^\d{10}$/.test(details.marital_mobile_number || "")) {
            throw new Error(
              `Enter a valid 10-digit Mobile Number for Policy ${index + 1}.`
            );
          }

          delete details.person_name;
          delete details.relationship;
        } else {
          if (!details.person_name?.trim()) {
            throw new Error(`Enter Person Name for Policy ${index + 1}.`);
          }

          if (!details.relationship?.trim()) {
            throw new Error(`Enter Relationship for Policy ${index + 1}.`);
          }

          delete details.spouse_name;
          delete details.marital_mobile_number;
        }

        if (item.policy_type === "Vehicle") {
          if (!policyFiles.driving_license) {
            throw new Error(
              `Upload the Driving Licence Image for Vehicle Policy ${index + 1}.`
            );
          }

          if (!policyFiles.vehicle_image) {
            throw new Error(
              `Upload the Vehicle Image for Vehicle Policy ${index + 1}.`
            );
          }
        }

        return {
          ...item,
          customer_id:
            customerMode === "existing" ? Number(bulkCustomerId) : null,
          coverage_amount: Number(item.coverage_amount),
          policy_details: details,
        };
      });

      formData.append("policies", JSON.stringify(serializedPolicies));

      // Append only selected customer document replacements.
      if (customerDocuments.aadhaar) {
        formData.append("customer_aadhaar", customerDocuments.aadhaar);
      }
      if (customerDocuments.pan) {
        formData.append("customer_pan", customerDocuments.pan);
      }

      // Individual documents for every policy.
      bulkPolicies.forEach((item, index) => {
        const files = bulkPolicyFiles[index] || {};

        if (item.policy_type === "Vehicle") {
          formData.append(
            `policy_${index}_driving_license`,
            files.driving_license
          );

          formData.append(
            `policy_${index}_vehicle_image`,
            files.vehicle_image
          );
        }

        formData.append(
          `policy_${index}_marital_aadhaar`,
          files.marital_aadhaar
        );

      });

      // One request: backend saves customer, policies and documents together.
      const response = await createBulkPolicies(formData);

      const savedPolicies = response.data.policies || [];
      const savedNumbers = savedPolicies
        .map((policy) => policy.policy_number)
        .join(", ");

      setMessage(
        `${savedPolicies.length} policies saved successfully. Policy numbers: ${savedNumbers}`
      );

      if (customerMode === "new" && response.data.credentials) {
        setCredentialInfo({
          ...response.data.credentials,
          customer_id: response.data.customer?.customer_id,
          customer_name: response.data.customer?.customer_name || newCustomer.customer_name,
        });
        setCredentialsError("");
      }

      setShowBulkForm(false);
      setBulkPolicies([{ ...emptyForm, policy_details: {} }]);
      setBulkPolicyFiles([{}]);
      setCustomerDocuments({ ...emptyCustomerDocuments });
      setDocumentSubmissionErrors({});

      await loadData();
    } catch (err) {
      const data = err.response?.data || {};
      const documentType = data.document_type;

      if (documentType) {
        const fieldNames = {
          name: "Name mismatch",
          address: "Address mismatch",
        };

        const reasons = (data.failed_fields || []).map((item) => {
          const label = fieldNames[item.field] || `${item.field} mismatch`;
          return item.score === null || item.score === undefined
            ? label
            : `${label} (${item.score}% match)`;
        });

        setDocumentSubmissionErrors((old) => ({
          ...old,
          [documentType]: reasons.length
            ? reasons.join("; ")
            : "Document details mismatch.",
        }));
        setMessage("");
      } else {
        setMessage(
          data.details?.join(" ") ||
            data.error ||
            err.message ||
            "Unable to save customer and policies."
        );
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (policy) => {
    if (!window.confirm(`Delete policy ${policy.policy_number}?`)) {
      return;
    }

    try {
      await deletePolicy(policy.policy_id);
      setMessage("Policy deleted successfully.");
      await loadData();
    } catch (err) {
      setMessage(
        err.response?.data?.reason ||
          err.response?.data?.error ||
          "Unable to delete policy."
      );
    }
  };

  const handleCustomerCredentials = async (policy) => {
    if (!policy.customer_id) {
      setCredentialsError("This policy is not linked to a customer.");
      setCredentialInfo({ customer_name: policy.customer_name });
      return;
    }

    setCredentialsLoading(true);
    setCredentialsError("");
    setCredentialInfo({
      customer_name: policy.customer_name,
      loading: true,
    });

    try {
      const response = await generateCustomerCredentials(policy.customer_id);
      setCredentialInfo({
        ...response.data,
        customer_id: policy.customer_id,
        customer_name: policy.customer_name,
      });
    } catch (err) {
      setCredentialInfo(null);
      setCredentialsError(
        err.response?.data?.error ||
        "Unable to generate customer login credentials."
      );
    } finally {
      setCredentialsLoading(false);
    }
  };

  

  const handleVerifyDocument = async (documentType, fileOverride = null) => {
    if (!bulkCustomerId) {
      setOcrErrors((old) => ({
        ...old,
        [documentType]: "Please select an existing customer first.",
      }));
      return;
    }

    const selectedFile = fileOverride || customerDocuments[documentType];

    if (!selectedFile) {
      setOcrErrors((old) => ({
        ...old,
        [documentType]: "Select a new document before verification.",
      }));
      return;
    }

    setOcrLoading((old) => ({
      ...old,
      [documentType]: true,
    }));

    setOcrErrors((old) => ({
      ...old,
      [documentType]: "",
    }));

    try {
      const response = await verifySelectedCustomerDocument(
        bulkCustomerId,
        documentType,
        selectedFile
      );

      setOcrResults((old) => ({
        ...old,
        [documentType]: response.data.verification,
      }));
    } catch (err) {
      setOcrResults((old) => ({
        ...old,
        [documentType]: null,
      }));

      setOcrErrors((old) => ({
        ...old,
        [documentType]:
          err.response?.data?.error ||
          "Document verification failed. Please try again.",
      }));
    } finally {
      setOcrLoading((old) => ({
        ...old,
        [documentType]: false,
      }));
    }
  };

  const handleExtractNewCustomerAadhaar = async (selectedFile) => {
    if (!selectedFile) return;

    const requestId = (ocrRequestIds.current.aadhaar || 0) + 1;
    ocrRequestIds.current.aadhaar = requestId;

    setOcrLoading((old) => ({ ...old, aadhaar: true }));
    setOcrErrors((old) => ({ ...old, aadhaar: "" }));
    setOcrResults((old) => ({ ...old, aadhaar: null }));

    try {
      const response = await extractNewCustomerAadhaar(selectedFile);
      const result = response.data.verification;

      if (ocrRequestIds.current.aadhaar !== requestId) return;

      setOcrResults((old) => ({ ...old, aadhaar: result }));

      
    } catch (err) {
      if (ocrRequestIds.current.aadhaar === requestId) {
        setOcrResults((old) => ({ ...old, aadhaar: null }));
        setOcrErrors((old) => ({
          ...old,
          aadhaar:
            err.response?.data?.error ||
            "Aadhaar extraction failed. Please try again.",
        }));
      }
    } finally {
      if (ocrRequestIds.current.aadhaar === requestId) {
        setOcrLoading((old) => ({ ...old, aadhaar: false }));
      }
    }
  };

  const handleVerifyNewCustomerDocument = async (documentType, selectedFile) => {
    if (!newCustomer.customer_name.trim()) {
      setOcrResults((old) => ({ ...old, [documentType]: null }));
      setOcrErrors((old) => ({
        ...old,
        [documentType]: "Enter the customer name before uploading documents.",
      }));
      return;
    }

    if (documentType !== "pan" && !newCustomer.address.trim()) {
      setOcrResults((old) => ({ ...old, [documentType]: null }));
      setOcrErrors((old) => ({
        ...old,
        [documentType]: "Enter the customer address before uploading this document.",
      }));
      return;
    }

    if (!selectedFile) return;

    const requestId = (ocrRequestIds.current[documentType] || 0) + 1;
    ocrRequestIds.current[documentType] = requestId;

    setOcrLoading((old) => ({ ...old, [documentType]: true }));
    setOcrErrors((old) => ({ ...old, [documentType]: "" }));
    setOcrResults((old) => ({ ...old, [documentType]: null }));

    try {
      const response = await verifyNewCustomerDocument(
        newCustomer.customer_name,
        newCustomer.address,
        documentType,
        selectedFile
      );

      if (ocrRequestIds.current[documentType] === requestId) {
        setOcrResults((old) => ({
          ...old,
          [documentType]: response.data.verification,
        }));
      }
    } catch (err) {
      if (ocrRequestIds.current[documentType] === requestId) {
        setOcrResults((old) => ({ ...old, [documentType]: null }));
        setOcrErrors((old) => ({
          ...old,
          [documentType]:
            err.response?.data?.error ||
            "Document verification failed. Please try again.",
        }));
      }
    } finally {
      if (ocrRequestIds.current[documentType] === requestId) {
        setOcrLoading((old) => ({ ...old, [documentType]: false }));
      }
    }
  };

  const filteredPolicies = policies.filter((p) =>
    `${p.policy_number} ${p.policy_name || ""} ${p.customer_name} ${p.customer_code || ""} ${p.policy_type}`
      .toLowerCase()
      .includes(search.toLowerCase())
  );

  const selectedFields = typeFields[form.policy_type] || [];

  const getVerificationScore = (verification) => {
    const scores = [
      verification?.name_verification?.score,
      verification?.address_verification?.score,
    ].filter((score) => typeof score === "number");

    return scores.length ? Math.min(...scores) : 0;
  };

  const renderFileInput = (
    label,
    file,
    onChange,
    accept = "image/*,.pdf",
    error = "",
    verification = null,
    verificationLoading = false,
    verificationError = ""
  ) => (
    <div style={fieldStyle}>
      <label>{label}</label>
      <input
        type="file"
        accept={accept}
        required
        onChange={(e) => onChange(e.target.files?.[0] || null)}
        style={inputStyle}
      />

      {file && (
        <small style={{ color: "#4ade80", marginTop: "5px", display: "block" }}>
          Selected: {file.name}
        </small>
      )}

      {verificationLoading && (
        <small style={{ color: "#38bdf8", display: "block", marginTop: "8px" }}>
          Checking document automatically...
        </small>
      )}

      {verification && !verificationLoading && (
        <div
          role="status"
          style={{
            marginTop: "9px",
            padding: "10px",
            borderRadius: "7px",
            background: "#0f172a",
            border: `1px solid ${
              verification.overall_status === "Match"
                ? "#16a34a"
                : verification.overall_status === "Mismatch"
                ? "#dc2626"
                : "#d97706"
            }`,
          }}
        >
          {verification.overall_status === "Extracted" && (
            <div style={{ color: "#4ade80" }}>
              <strong>Aadhaar details extracted successfully</strong>
              <p style={{ margin: "6px 0 0", fontSize: "13px" }}>
                OCR extracted the Aadhaar details. Your manually entered customer details remain unchanged.
              </p>
            </div>
          )}

          {verification.overall_status === "Match" && (
            <div style={{ color: "#4ade80" }}>
              <strong>Match – Verification successful</strong>
              <p style={{ margin: "6px 0 0", fontSize: "13px" }}>
                Name: {verification.name_verification?.score ?? 100}% match
              </p>
              <p style={{ margin: "4px 0 0", fontSize: "13px" }}>
                Address: {verification.address_verification?.status === "Not Applicable"
                  ? "Not Applicable"
                  : `${verification.address_verification?.score ?? 100}% match`}
              </p>
            </div>
          )}

          {verification.overall_status === "Mismatch" && (
            <>
              <strong style={{ color: "#f87171" }}>
                Mismatch – {getVerificationScore(verification)}% match
              </strong>

              {verification.name_verification?.status === "Mismatch" && (
                <p style={{ color: "#fca5a5", marginTop: "6px" }}>
                  Reason: Name mismatch ({verification.name_verification.score}% match).
                </p>
              )}

              {verification.address_verification?.status === "Mismatch" && (
                <p style={{ color: "#fca5a5", marginTop: "6px" }}>
                  Reason: Address mismatch ({verification.address_verification.score}% match).
                </p>
              )}

              <small style={{ color: "#fca5a5" }}>
                Submission is blocked until the document is corrected.
              </small>
            </>
          )}

          {verification.overall_status === "Manual Review" && (
            <>
              <strong style={{ color: "#fbbf24" }}>
                Manual Review Required
              </strong>

              <p style={{ color: "#fde68a", marginTop: "6px" }}>
                OCR could not confidently verify this document. Upload a clearer document. Submission is blocked.
              </p>

            </>
          )}

          {verification.message && (
            <p style={{ color: "#cbd5e1", fontSize: "12px", marginTop: "6px" }}>
              {verification.message}
            </p>
          )}
        </div>
      )}

      {verificationError && (
        <small role="alert" style={{ color: "#f87171", display: "block", marginTop: "7px" }}>
          {verificationError}
        </small>
      )}

      {error && (
        <small role="alert" style={{ color: "#f87171", display: "block", marginTop: "7px", fontWeight: "600" }}>
          Verification failed: {error}
        </small>
      )}
    </div>
  );

  return (
    <div
      style={{
        padding: "28px",
        minHeight: "100vh",
        width: "100%",
        boxSizing: "border-box",
        background: "#0f172a",
        color: "#e5e7eb",
      }}
    >
      <h1>Policies Management</h1>

      <p style={{ color: "#94a3b8", marginTop: "8px" }}>
        Manage insurance policies and coverage.
      </p>

      <div
        style={{
          margin: "22px 0",
          display: "flex",
          gap: "12px",
          flexWrap: "wrap",
        }}
      >
        <input
          placeholder="Search policy, customer or type..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          style={{ ...inputStyle, maxWidth: "400px", marginTop: 0 }}
        />

        {(isAdmin || isAdjuster) && (
          <button
            onClick={openAdd}
            style={{ ...buttonStyle, background: "#087fae" }}
          >
            + Add Policy
          </button>
        )}
      </div>

      {message && (
        <p style={{ color: "#4ade80", marginBottom: "15px" }}>
          {message}
        </p>
      )}

      {error && <p style={{ color: "#f87171" }}>{error}</p>}
      {credentialsError && (
        <div
          style={{
            background: "#7f1d1d",
            color: "#fecaca",
            padding: "12px",
            borderRadius: "8px",
            marginBottom: "15px",
          }}
        >
          {credentialsError}
          <button
            onClick={() => setCredentialsError("")}
            style={{ ...buttonStyle, background: "#991b1b", marginLeft: "12px" }}
          >
            Close
          </button>
        </div>
      )}

      {credentialInfo && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 10000,
            background: "rgba(0,0,0,0.75)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "20px",
          }}
        >
          <div
            style={{
              width: "100%",
              maxWidth: "480px",
              background: "#1e293b",
              border: "1px solid #475569",
              borderRadius: "14px",
              padding: "25px",
              color: "#e5e7eb",
              boxSizing: "border-box",
            }}
          >
            <h2 style={{ marginTop: 0 }}>Customer Login Credentials</h2>
            <p style={{ color: "#94a3b8" }}>
              Customer: {credentialInfo.customer_name}
            </p>

            {credentialsError && (
              <p style={{ color: "#fca5a5" }}>{credentialsError}</p>
            )}

            {credentialsLoading || credentialInfo.loading ? (
              <p>Generating credentials...</p>
            ) : (
              <>
                {credentialInfo.user_id && (
                  <>
                    <p>
                      <strong>User ID:</strong> {credentialInfo.user_id}
                    </p>
                    <p>
                      <strong>Username:</strong> {credentialInfo.username}
                    </p>
                    <p>
                      <strong>Email:</strong> {credentialInfo.email}
                    </p>

                    {credentialInfo.password_available ? (
                      <div
                        style={{
                          background: "#064e3b",
                          border: "1px solid #059669",
                          padding: "14px",
                          borderRadius: "8px",
                          marginTop: "15px",
                        }}
                      >
                        <p style={{ marginTop: 0, color: "#a7f3d0" }}>
                          {credentialInfo.created
                            ? "New account created. Save this password now."
                            : "New password generated successfully. Save this password now."}
                        </p>
                        <p style={{ marginBottom: 0 }}>
                          <strong>One-time password:</strong>
                        </p>
                        <code
                          style={{
                            display: "block",
                            overflowWrap: "anywhere",
                            marginTop: "8px",
                            color: "#ffffff",
                            fontSize: "15px",
                          }}
                        >
                          {credentialInfo.password}
                        </code>
                        <button
                          onClick={() =>
                            navigator.clipboard.writeText(credentialInfo.password)
                          }
                          style={{
                            ...buttonStyle,
                            background: "#047857",
                            marginTop: "12px",
                          }}
                        >
                          Copy Password
                        </button>
                      </div>
                    ) : (
                      <p>Unable to display the generated password. Please try again.</p>
                    )}
                  </>
                )}
              </>
            )}

            <button
              onClick={() => {
                setCredentialInfo(null);
                setCredentialsError("");
              }}
              style={{ ...buttonStyle, background: "#475569", marginTop: "15px" }}
            >
              Close
            </button>
          </div>
        </div>
      )}

      {loading && <p>Loading data...</p>}

      {(isAdmin || isAdjuster) && showForm && (
        <form
          onSubmit={handleSubmit}
          style={{
            background: "#1e293b",
            padding: "25px",
            borderRadius: "12px",
            marginBottom: "25px",
            border: "1px solid #334155",
          }}
        >
          <h2>{editingId ? "Edit Policy" : "Create New Policy"}</h2>

          {!editingId && (
            <p style={{ color: "#4ade80" }}>
              Policy Number will be generated automatically when saved.
            </p>
          )}

          {editingId && (
            <p style={{ color: "#94a3b8" }}>
              Editing policy. The existing Policy Number will be preserved.
            </p>
          )}

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))",
              gap: "0 20px",
            }}
          >
            <div style={fieldStyle}>
              <label>Customer</label>
              <select
                name="customer_id"
                value={form.customer_id}
                onChange={handleChange}
                required
                style={inputStyle}
              >
                <option value="">Select Customer</option>
                {customers.map((customer) => (
                  <option
                    key={customer.customer_id}
                    value={customer.customer_id}
                  >
                    {customer.customer_code} - {customer.customer_name}
                  </option>
                ))}
              </select>
            </div>

            <div style={fieldStyle}>
              <label>Policy Name</label>
              <input
                name="policy_name"
                value={form.policy_name}
                onChange={handleChange}
                placeholder="Enter policy name"
                required
                style={inputStyle}
              />
            </div>

            <div style={fieldStyle}>
              <label>Policy Type</label>
              <select
                name="policy_type"
                value={form.policy_type}
                onChange={(e) =>
                  setForm({
                    ...form,
                    policy_type: e.target.value,
                    policy_details: {},
                  })
                }
                style={inputStyle}
                required
              >
                {Object.keys(typeFields).map((type) => (
                  <option key={type} value={type}>
                    {type}
                  </option>
                ))}
              </select>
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

            <div style={fieldStyle}>
              <label>Status</label>
              <select
                name="status"
                value={form.status}
                onChange={handleChange}
                style={inputStyle}
              >
                <option>Active</option>
                <option>Expired</option>
                <option>Pending</option>
                <option>Cancelled</option>
              </select>
            </div>
          </div>

          <h3 style={{ marginTop: "12px" }}>
            {form.policy_type} Details
          </h3>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))",
              gap: "0 20px",
            }}
          >
            {selectedFields.map(([name, label]) => (
              <div key={name} style={fieldStyle}>
                <label>{label}</label>
                <input
                  name={name}
                  value={form.policy_details[name] || ""}
                  onChange={handleDetailChange}
                  style={inputStyle}
                />
              </div>
            ))}
          </div>

          <button
            type="submit"
            disabled={saving}
            style={{
              ...buttonStyle,
              background: saving ? "#475569" : "#16a34a",
            }}
          >
            {saving
              ? "Saving..."
              : editingId
                ? "Update Policy"
                : "Save Policy"}
          </button>

          <button
            type="button"
            onClick={() => setShowForm(false)}
            style={{ ...buttonStyle, background: "#475569" }}
          >
            Cancel
          </button>
        </form>
      )}

      {(isAdmin || isAdjuster) && showBulkForm && (
        <form
          onSubmit={handleBulkSubmit}
          style={{
            background: "#1e293b",
            padding: "25px",
            borderRadius: "12px",
            marginBottom: "25px",
            border: "1px solid #334155",
          }}
        >
          <h2>Create One Customer with Multiple Policies</h2>

          <h3 style={{ marginTop: "20px" }}>Customer Information</h3>

          <div style={{ display: "flex", gap: "10px", margin: "15px 0" }}>
            <button
              type="button"
              onClick={() => {
                setCustomerMode("existing");
                setOcrResults({});
                setOcrErrors({});
                          }}
              style={{
                ...buttonStyle,
                background:
                  customerMode === "existing" ? "#087fae" : "#475569",
              }}
            >
              Existing Customer
            </button>

            <button
              type="button"
              onClick={() => {
                setCustomerMode("new");
                setOcrResults({});
                setOcrErrors({});
                          }}
              style={{
                ...buttonStyle,
                background:
                  customerMode === "new" ? "#087fae" : "#475569",
              }}
            >
              New Customer
            </button>
          </div>

          {customerMode === "existing" ? (
            <div style={fieldStyle}>
              <label>Select Customer</label>
              <select
                required
                value={bulkCustomerId}
                onChange={(e) => {
                  setBulkCustomerId(e.target.value);
                  setOcrResults({});
                  setOcrErrors({});
                              }}
                style={inputStyle}
              >
                <option value="">Select Customer</option>
                {customers.map((c) => (
                  <option key={c.customer_id} value={c.customer_id}>
                    {c.customer_code} - {c.customer_name}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
                gap: "12px",
              }}
            >
              {[
                ["customer_name", "Customer Name"],
                ["email", "Email"],
                ["phone", "Phone"],
                ["address", "Address"],
              ].map(([field, label]) => (
                <div key={field} style={fieldStyle}>
                  <label>{label}</label>
                  <input
                    required={field === "customer_name"}
                    type={field === "email" ? "email" : "text"}
                    value={newCustomer[field]}
                    onChange={(e) =>
                      updateNewCustomerField(field, e.target.value)
                    }
                    style={inputStyle}
                  />
                </div>
              ))}
            </div>
          )}

          {customerMode === "new" && (
            <>
          {customerMode === "new" && (
            <>
          <h3 style={{ marginTop: "24px" }}>
            Shared Customer Documents
          </h3>

          <p style={{ color: "#fbbf24", fontSize: "13px" }}>
            New customers must upload both documents. Existing customers can replace only the documents they select; other saved documents are preserved.
          </p>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
              gap: "0 16px",
            }}
          >
            {renderFileInput(
              "Aadhaar Card Image",
              customerDocuments.aadhaar,
              (file) => updateCustomerFile("aadhaar", file),
              "image/*,.pdf",
              documentSubmissionErrors.aadhaar,
              ocrResults.aadhaar,
              ocrLoading.aadhaar,
              ocrErrors.aadhaar
            )}

            
          </div>

            </>
          )}

            </>
          )}

          <h3 style={{ marginTop: "24px" }}>
            Policies for this customer
          </h3>

          {bulkPolicies.map((item, index) => (
            <div
              key={index}
              style={{
                border: "1px solid #475569",
                borderRadius: "10px",
                padding: "18px",
                marginTop: "15px",
              }}
            >
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  flexWrap: "wrap",
                }}
              >
                <h3>Policy {index + 1}</h3>

                {bulkPolicies.length > 1 && (
                  <button
                    type="button"
                    onClick={() => removeBulkPolicy(index)}
                    style={{
                      ...buttonStyle,
                      background: "#b91c1c",
                    }}
                  >
                    Remove Policy
                  </button>
                )}
              </div>

              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
                  gap: "0 16px",
                }}
              >
                <div style={fieldStyle}>
                  <label>Policy Type</label>
                  <select
                    value={item.policy_type}
                    onChange={(e) =>
                      updateBulkPolicy(index, "policy_type", e.target.value)
                    }
                    style={inputStyle}
                  >
                    {Object.keys(typeFields).map((type) => (
                      <option key={type} value={type}>
                        {type}
                      </option>
                    ))}
                  </select>
                </div>

                <div style={fieldStyle}>
                  <label>Coverage Amount (₹)</label>
                  <input
                    required
                    type="number"
                    min="0.01"
                    step="0.01"
                    value={item.coverage_amount}
                    onChange={(e) =>
                      updateBulkPolicy(index, "coverage_amount", e.target.value)
                    }
                    style={inputStyle}
                  />
                </div>

                <div style={fieldStyle}>
                  <label>Start Date</label>
                  <input
                    required
                    type="date"
                    value={item.start_date}
                    onChange={(e) =>
                      updateBulkPolicy(index, "start_date", e.target.value)
                    }
                    style={inputStyle}
                  />
                </div>

                <div style={fieldStyle}>
                  <label>End Date</label>
                  <input
                    required
                    type="date"
                    value={item.end_date}
                    onChange={(e) =>
                      updateBulkPolicy(index, "end_date", e.target.value)
                    }
                    style={inputStyle}
                  />
                </div>

                <div style={fieldStyle}>
                  <label>Status</label>
                  <select
                    value={item.status}
                    onChange={(e) =>
                      updateBulkPolicy(index, "status", e.target.value)
                    }
                    style={inputStyle}
                  >
                    <option>Active</option>
                    <option>Expired</option>
                    <option>Pending</option>
                    <option>Cancelled</option>
                  </select>
                </div>
              </div>

              <h4>{item.policy_type} Details</h4>

              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
                  gap: "0 16px",
                }}
              >
                {(typeFields[item.policy_type] || []).map(
                  ([field, label]) => (
                    <div key={field} style={fieldStyle}>
                      <label>{label}</label>

                      {field === "gender" ? (
                        <select
                          value={item.policy_details[field] || ""}
                          onChange={(e) =>
                            updateBulkDetail(index, field, e.target.value)
                          }
                          style={inputStyle}
                          required
                        >
                          <option value="">Select Gender</option>
                          <option value="Male">Male</option>
                          <option value="Female">Female</option>
                          <option value="Transgender">Transgender</option>
                          <option value="Other">Other</option>
                        </select>
                      ) : (
                        <input
                          type={
                            field === "date_of_birth" ||
                            field === "departure_date" ||
                            field === "return_date"
                              ? "date"
                              : field === "age"
                                ? "number"
                                : "text"
                          }
                          min={field === "age" ? "0" : undefined}
                          value={item.policy_details[field] || ""}
                          onChange={(e) =>
                            updateBulkDetail(index, field, e.target.value)
                          }
                          style={inputStyle}
                        />
                      )}
                    </div>
                  )
                )}

                {item.policy_type === "Health" && (
                  <>
                    <div style={fieldStyle}>
                      <label>Hospital Name</label>
                      <select
                        required
                        value={item.policy_details.hospital_name || ""}
                        onChange={(e) => {
                          updateBulkDetail(
                            index,
                            "hospital_name",
                            e.target.value
                          );

                          if (e.target.value !== "Other") {
                            updateBulkDetail(
                              index,
                              "other_hospital_name",
                              ""
                            );
                          }
                        }}
                        style={inputStyle}
                      >
                        <option value="">Select Hospital</option>
                        {hospitals.map((hospital) => (
                          <option key={hospital} value={hospital}>
                            {hospital}
                          </option>
                        ))}
                      </select>
                    </div>

                    {item.policy_details.hospital_name === "Other" && (
                      <div style={fieldStyle}>
                        <label>Enter Hospital Name</label>
                        <input
                          required
                          value={
                            item.policy_details.other_hospital_name || ""
                          }
                          onChange={(e) =>
                            updateBulkDetail(
                              index,
                              "other_hospital_name",
                              e.target.value
                            )
                          }
                          style={inputStyle}
                        />
                      </div>
                    )}
                  </>
                )}
              </div>

              <h4>Marital and Personal Details</h4>

              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
                  gap: "0 16px",
                }}
              >
                <div style={fieldStyle}>
                  <label>Marital Status</label>
                  <select
                    required
                    value={item.policy_details.marital_status || ""}
                    onChange={(e) =>
                      updateBulkDetail(index, "marital_status", e.target.value)
                    }
                    style={inputStyle}
                  >
                    <option value="">Select Marital Status</option>
                    <option value="Married">Married</option>
                    <option value="Unmarried">Unmarried</option>
                  </select>
                </div>

                {item.policy_details.marital_status === "Married" && (
                  <>
                    <div style={fieldStyle}>
                      <label>Spouse Name</label>
                      <input
                        required
                        type="text"
                        value={item.policy_details.spouse_name || ""}
                        onChange={(e) =>
                          updateBulkDetail(index, "spouse_name", e.target.value)
                        }
                        style={inputStyle}
                      />
                    </div>

                    <div style={fieldStyle}>
                      <label>Gender</label>
                      <select
                        required
                        value={item.policy_details.marital_gender || ""}
                        onChange={(e) =>
                          updateBulkDetail(index, "marital_gender", e.target.value)
                        }
                        style={inputStyle}
                      >
                        <option value="">Select Gender</option>
                        <option value="Male">Male</option>
                        <option value="Female">Female</option>
                        <option value="Transgender">Transgender</option>
                        <option value="Other">Other</option>
                      </select>
                    </div>

                    <div style={fieldStyle}>
                      <label>Mobile Number</label>
                      <input
                        required
                        type="tel"
                        maxLength={10}
                        pattern="[0-9]{10}"
                        value={item.policy_details.marital_mobile_number || ""}
                        onChange={(e) =>
                          updateBulkDetail(
                            index,
                            "marital_mobile_number",
                            e.target.value.replace(/\D/g, "").slice(0, 10)
                          )
                        }
                        style={inputStyle}
                      />
                    </div>

                    <div style={fieldStyle}>
                      {renderFileInput(
                        "Aadhaar Card",
                        bulkPolicyFiles[index]?.marital_aadhaar,
                        (file) =>
                          updatePolicyFile(index, "marital_aadhaar", file)
                      )}
                    </div>
                  </>
                )}

                {item.policy_details.marital_status === "Unmarried" && (
                  <>
                    <div style={fieldStyle}>
                      <label>Person Name</label>
                      <input
                        required
                        type="text"
                        value={item.policy_details.person_name || ""}
                        onChange={(e) =>
                          updateBulkDetail(index, "person_name", e.target.value)
                        }
                        style={inputStyle}
                      />
                    </div>

                    <div style={fieldStyle}>
                      <label>Gender</label>
                      <select
                        required
                        value={item.policy_details.marital_gender || ""}
                        onChange={(e) =>
                          updateBulkDetail(index, "marital_gender", e.target.value)
                        }
                        style={inputStyle}
                      >
                        <option value="">Select Gender</option>
                        <option value="Male">Male</option>
                        <option value="Female">Female</option>
                        <option value="Transgender">Transgender</option>
                        <option value="Other">Other</option>
                      </select>
                    </div>

                    <div style={fieldStyle}>
                      <label>Relationship</label>
                      <input
                        required
                        type="text"
                        value={item.policy_details.relationship || ""}
                        onChange={(e) =>
                          updateBulkDetail(index, "relationship", e.target.value)
                        }
                        style={inputStyle}
                      />
                    </div>

                    <div style={fieldStyle}>
                      {renderFileInput(
                        "Aadhaar Card",
                        bulkPolicyFiles[index]?.marital_aadhaar,
                        (file) =>
                          updatePolicyFile(index, "marital_aadhaar", file)
                      )}
                    </div>
                  </>
                )}
              </div>

              {item.policy_type === "Vehicle" && (
                <>
                  <h4>Vehicle Documents</h4>

                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns:
                        "repeat(auto-fit, minmax(220px, 1fr))",
                      gap: "0 16px",
                    }}
                  >
                    {renderFileInput(
                      "Driving Licence Image",
                      bulkPolicyFiles[index]?.driving_license,
                      (file) =>
                        updatePolicyFile(index, "driving_license", file)
                    )}

                    {renderFileInput(
                      "Vehicle Image",
                      bulkPolicyFiles[index]?.vehicle_image,
                      (file) =>
                        updatePolicyFile(index, "vehicle_image", file)
                    )}
                  </div>
                </>
              )}

            </div>
          ))}

          <button
            type="button"
            onClick={addBulkPolicy}
            style={{
              ...buttonStyle,
              background: "#087fae",
              marginTop: "18px",
            }}
          >
            + Add Another Policy
          </button>

          <div style={{ marginTop: "18px" }}>
            <button
              type="submit"
              disabled={saving}
              style={{
                ...buttonStyle,
                background: saving ? "#475569" : "#16a34a",
              }}
            >
              {saving
                ? "Saving Customer and Policies..."
                : "Done — Save Customer & All Policies"}
            </button>

            <button
              type="button"
              disabled={saving}
              onClick={() => setShowBulkForm(false)}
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
            Total Policies: {filteredPolicies.length} | Total Customers:{" "}
            {customers.length}
          </p>

          <div style={{ overflowX: "auto" }}>
            <table
              style={{
                width: "100%",
                borderCollapse: "collapse",
                minWidth: "950px",
              }}
            >
              <thead>
                <tr style={{ background: "#334155", textAlign: "left" }}>
                  {[
                    "Policy Number",
                    "Policy Name",
                    "Customer ID",
                    "Customer",
                    "Type",
                    "Coverage",
                    "Start Date",
                    "End Date",
                    "Status",
                    ...(isAdmin ? ["Actions"] : []),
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
                    <td
                      style={{
                        padding: "12px",
                        borderBottom: "1px solid #334155",
                      }}
                    >
                      {policy.policy_number}
                    </td>

                    <td
                      style={{
                        padding: "12px",
                        borderBottom: "1px solid #334155",
                      }}
                    >
                      {policy.policy_name}
                    </td>

                    <td
                      style={{
                        padding: "12px",
                        borderBottom: "1px solid #334155",
                      }}
                    >
                      {policy.customer_code || "-"}
                    </td>

                    <td
                      style={{
                        padding: "12px",
                        borderBottom: "1px solid #334155",
                      }}
                    >
                      {policy.customer_name}
                    </td>

                    <td
                      style={{
                        padding: "12px",
                        borderBottom: "1px solid #334155",
                      }}
                    >
                      {policy.policy_type}
                    </td>

                    <td
                      style={{
                        padding: "12px",
                        borderBottom: "1px solid #334155",
                      }}
                    >
                      ₹
                      {Number(policy.coverage_amount).toLocaleString("en-IN")}
                    </td>

                    <td
                      style={{
                        padding: "12px",
                        borderBottom: "1px solid #334155",
                      }}
                    >
                      {policy.start_date}
                    </td>

                    <td
                      style={{
                        padding: "12px",
                        borderBottom: "1px solid #334155",
                      }}
                    >
                      {policy.end_date}
                    </td>

                    <td
                      style={{
                        padding: "12px",
                        borderBottom: "1px solid #334155",
                      }}
                    >
                      {policy.status}
                    </td>

                    {isAdmin && (
                    <td
                      style={{
                        padding: "12px",
                        borderBottom: "1px solid #334155",
                        whiteSpace: "nowrap",
                      }}
                    >
                      <button
                        onClick={() => handleCustomerCredentials(policy)}
                        disabled={credentialsLoading}
                        style={{
                          ...buttonStyle,
                          background: "#2563eb",
                          opacity: credentialsLoading ? 0.6 : 1,
                        }}
                      >
                        ID
                      </button>

                      <button
                        onClick={() => openEdit(policy)}
                        style={{
                          ...buttonStyle,
                          background: "#d97706",
                        }}
                      >
                        Edit
                      </button>

                      <button
                        onClick={() => handleDelete(policy)}
                        style={{
                          ...buttonStyle,
                          background: "#dc2626",
                        }}
                      >
                        Delete
                      </button>
                    </td>
                    )}
                  </tr>
                ))}

                {filteredPolicies.length === 0 && (
                  <tr>
                    <td colSpan={isAdmin ? 10 : 9} style={{ padding: "20px" }}>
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
