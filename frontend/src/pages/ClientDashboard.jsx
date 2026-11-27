import { useCallback, useEffect, useMemo, useState } from "react";
import { NavLink, Route, Routes, useLocation, useNavigate, useParams } from "react-router-dom";
import { getMyClientPortal } from "../services/clientsService";
import { submitClientClaim } from "../services/claimsService";
import {
  submitApplication,
  getMyApplications,
  getApplication,
} from "../services/applicationsService";
import "../styles/ClientDashboard.css";

const insuranceOptions = [
  {
    type: "Health Insurance",
    icon: "✚",
    description: "Medical expenses, hospitalisation and healthcare protection.",
    coverage: "Individual and family health protection",
  },
  {
    type: "Vehicle Insurance",
    icon: "🚗",
    description: "Protection for cars, bikes and other registered vehicles.",
    coverage: "Accident, damage and eligible third-party protection",
  },
  {
    type: "Life Insurance",
    icon: "♡",
    description: "Financial protection for your family and beneficiaries.",
    coverage: "Life cover and financial security",
  },
  {
    type: "Home Insurance",
    icon: "⌂",
    description: "Protection for your home and eligible household assets.",
    coverage: "Property and household protection",
  },
  {
    type: "Travel Insurance",
    icon: "✈",
    description: "Cover for eligible travel-related emergencies and losses.",
    coverage: "Domestic and international travel protection",
  },
];

function ClientDashboard({ theme, onToggleTheme }) {
  const navigate = useNavigate();
  const location = useLocation();
  const user = JSON.parse(sessionStorage.getItem("user") || "{}");
  const isDark = theme === "dark";

  const [portal, setPortal] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const loadPortal = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const response = await getMyClientPortal();
      setPortal(response.data);
    } catch (err) {
      setError(
        err.response?.data?.error ||
        "Unable to load your insurance information. Please try again."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPortal();
  }, [loadPortal]);

  useEffect(() => {
    setSidebarOpen(false);
  }, [location.pathname]);

  const logout = () => {
    sessionStorage.removeItem("access_token");
    sessionStorage.removeItem("user");
    navigate("/login", { replace: true });
  };

  const policies = portal?.policies || [];
  const claims = useMemo(
    () => policies.flatMap((policy) =>
      (policy.claims || []).map((claim) => ({
        ...claim,
        policy_id: policy.policy_id,
        policy_number: policy.policy_number,
        policy_name: policy.policy_name,
      }))
    ),
    [policies]
  );

  const money = (value) =>
    new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
      maximumFractionDigits: 2,
    }).format(Number(value || 0));

  const date = (value) => {
    if (!value) return "—";
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime())
      ? value
      : parsed.toLocaleDateString("en-IN");
  };

  const statusClass = (status) => {
    const value = String(status || "").toLowerCase();
    if (["active", "approved", "completed", "paid"].includes(value)) return "success";
    if (["rejected", "cancelled", "expired"].includes(value)) return "danger";
    return "pending";
  };

  const pageTitle = () => {
    if (location.pathname.includes("/profile")) return "My Profile";
    if (location.pathname.includes("/policies/")) return "Policy Details";
    if (location.pathname.includes("/policies")) return "My Policies";
    if (location.pathname.includes("/claim-apply")) return "Apply for Claim";
    if (location.pathname.includes("/track-claim")) return "Track My Claim";
    if (location.pathname.includes("/claims/")) return "Claim Details";
    if (location.pathname.includes("/claims")) return "My Claims";
    if (location.pathname.includes("/applications")) return "My Applications";
    if (location.pathname.includes("/apply")) return "Apply for Insurance";
    return "Dashboard";
  };

  return (
    <div className={`client-shell ${isDark ? "client-dark" : "client-light"}`}>
      <aside className={`client-sidebar ${sidebarOpen ? "sidebar-open" : ""}`}>
        <div className="client-brand">
          <div className="client-brand-logo">H</div>
          <div>
            <strong>HarborPoint</strong>
            <span>CLIENT PORTAL</span>
          </div>
        </div>

        <div className="client-menu-label">MAIN MENU</div>
        <nav className="client-nav">
          <NavLink to="/client" end className={({ isActive }) => isActive ? "client-nav-link active" : "client-nav-link"}>
            <span>▦</span> Dashboard
          </NavLink>
          <NavLink to="/client/profile" className={({ isActive }) => isActive ? "client-nav-link active" : "client-nav-link"}>
            <span>♙</span> My Profile
          </NavLink>
          <NavLink to="/client/policies" className={({ isActive }) => isActive ? "client-nav-link active" : "client-nav-link"}>
            <span>▤</span> My Policies
          </NavLink>
          <NavLink to="/client/claims" className={({ isActive }) => isActive ? "client-nav-link active" : "client-nav-link"}>
            <span>▣</span> My Claims
          </NavLink>
          <NavLink to="/client/track-claim" className={({ isActive }) => isActive ? "client-nav-link active" : "client-nav-link"}>
            <span>◷</span> Track My Claim
          </NavLink>
          <NavLink to="/client/claim-apply" className={({ isActive }) => isActive ? "client-nav-link active" : "client-nav-link"}>
            <span>＋</span> Apply for Claim
          </NavLink>
          <NavLink to="/client/apply" className={({ isActive }) => isActive ? "client-nav-link active" : "client-nav-link"}>
            <span>＋</span> Apply for Insurance
          </NavLink>
          <NavLink to="/client/applications" className={({ isActive }) => isActive ? "client-nav-link active" : "client-nav-link"}>
            <span>▣</span> My Applications
          </NavLink>
        </nav>

        <div className="client-sidebar-bottom">
          <button className="client-nav-link" onClick={onToggleTheme}>
            <span>{isDark ? "☀" : "☾"}</span>
            {isDark ? "Light Theme" : "Dark Theme"}
          </button>
          <button className="client-nav-link client-logout" onClick={logout}>
            <span>⇥</span> Logout
          </button>
        </div>
      </aside>

      {sidebarOpen && (
        <button
          className="client-sidebar-overlay"
          aria-label="Close navigation"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      <main className="client-main">
        <header className="client-topbar">
          <div className="client-topbar-left">
            <button
              className="client-menu-toggle"
              onClick={() => setSidebarOpen(!sidebarOpen)}
              aria-label="Toggle navigation"
            >
              ☰
            </button>
            <div>
              <h1>{pageTitle()}</h1>
              <p>Welcome back, {user.username || "Client"}</p>
            </div>
          </div>
          <div className="client-topbar-actions">
            <button className="client-refresh" onClick={loadPortal}>↻ Refresh</button>
            <div className="client-avatar">
              {(user.username || "C").charAt(0).toUpperCase()}
            </div>
          </div>
        </header>

        <div className="client-content">
          {loading && <div className="client-panel">Loading your insurance information...</div>}

          {!loading && error && (
            <div className="client-panel client-error">
              <h3>Unable to load your portal</h3>
              <p>{error}</p>
              <button className="client-primary-button" onClick={loadPortal}>Try Again</button>
            </div>
          )}

          {!loading && !error && portal && (
            !portal.linked ? (
              <div className="client-panel client-notice">
                <h2>Customer account linking pending</h2>
                <p>
                  Your login is active, but it has not yet been connected to an
                  insurance customer record. Please contact the company
                  administrator to complete the link.
                </p>
              </div>
            ) : (
              <Routes>
                <Route
                  path="/"
                  element={
                    <DashboardPage
                      portal={portal}
                      policies={policies}
                      claims={claims}
                      money={money}
                      date={date}
                      statusClass={statusClass}
                    />
                  }
                />
                <Route path="/profile" element={<ProfilePage customer={portal.customer} />} />
                <Route
                  path="/policies"
                  element={<PoliciesPage policies={policies} money={money} date={date} statusClass={statusClass} />}
                />
                <Route
                  path="/policies/:policyId"
                  element={<PolicyDetailsPage policies={policies} money={money} date={date} statusClass={statusClass} />}
                />
                <Route
                  path="/claims"
                  element={<ClaimsPage claims={claims} money={money} date={date} statusClass={statusClass} />}
                />
                <Route
                  path="/track-claim"
                  element={<TrackMyClaimPage claims={claims} money={money} date={date} statusClass={statusClass} />}
                />
                <Route
                  path="/track-claim/:claimId"
                  element={<TrackMyClaimPage claims={claims} money={money} date={date} statusClass={statusClass} />}
                />
                <Route
                  path="/claim-apply"
                  element={<ClientClaimApplicationPage policies={policies} money={money} />}
                />
                <Route
                  path="/claims/:claimId"
                  element={<ClaimDetailsPage claims={claims} money={money} date={date} statusClass={statusClass} />}
                />
                <Route path="/apply" element={<ApplyPage />} />
                <Route
                  path="/apply/:insuranceType"
                  element={<InsuranceApplicationPage customer={portal.customer} />}
                />
                <Route path="/applications" element={<MyApplicationsPage />} />
                <Route
                  path="/applications/:applicationId"
                  element={<ClientApplicationDetailsPage />}
                />
                <Route path="*" element={<DashboardPage portal={portal} policies={policies} claims={claims} money={money} date={date} statusClass={statusClass} />} />
              </Routes>
            )
          )}
        </div>
      </main>
    </div>
  );
}

function DashboardPage({ portal, policies, claims, money, date, statusClass }) {
  const navigate = useNavigate();
  const activePolicies = policies.filter((p) => String(p.status).toLowerCase() === "active").length;

  return (
    <>
      <div className="client-welcome-banner">
        <div>
          <span className="client-eyebrow">HARBORPOINT INSURANCE</span>
          <h2>Your insurance, all in one place.</h2>
          <p>View your policies, track claims and explore insurance options.</p>
        </div>
        <button onClick={() => navigate("/client/apply")}>Explore Insurance →</button>
      </div>

      <div className="client-stat-grid">
        <StatCard label="Total Policies" value={portal.total_policies || 0} icon="▤" />
        <StatCard label="Total Claims" value={portal.total_claims || 0} icon="▣" />
        <StatCard label="Active Policies" value={activePolicies} icon="✓" />
      </div>

      <section className="client-panel">
        <div className="client-section-heading">
          <div>
            <h2>My Customer Information</h2>
            <p>Your registered customer details</p>
          </div>
          <button className="client-text-button" onClick={() => navigate("/client/profile")}>View Profile →</button>
        </div>
        <div className="client-info-grid">
          <Info label="Customer Name" value={portal.customer?.customer_name} />
          <Info label="Customer Code" value={portal.customer?.customer_code} />
          <Info label="Email Address" value={portal.customer?.email} />
          <Info label="Phone Number" value={portal.customer?.phone} />
        </div>
      </section>

      <section className="client-panel">
        <div className="client-section-heading">
          <div>
            <h2>Recent Policies</h2>
            <p>Your latest insurance policies</p>
          </div>
          <button className="client-text-button" onClick={() => navigate("/client/policies")}>View All →</button>
        </div>
        {policies.length === 0 ? (
          <EmptyState message="No policies are currently linked to your account." />
        ) : (
          <div className="client-table-wrap">
            <table className="client-table">
              <thead><tr><th>Policy Number</th><th>Policy Name</th><th>Type</th><th>Coverage</th><th>Status</th><th>Action</th></tr></thead>
              <tbody>
                {policies.slice(0, 5).map((p) => (
                  <tr key={p.policy_id}>
                    <td>{p.policy_number || `POL-${p.policy_id}`}</td>
                    <td>{p.policy_name}</td>
                    <td>{p.policy_type}</td>
                    <td>{money(p.coverage_amount)}</td>
                    <td><Status value={p.status} statusClass={statusClass} /></td>
                    <td><button className="client-small-button" onClick={() => navigate(`/client/policies/${p.policy_id}`)}>Details</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="client-panel">
        <div className="client-section-heading">
          <div>
            <h2>Recent Claims</h2>
            <p>Track your submitted insurance claims</p>
          </div>
          <button className="client-text-button" onClick={() => navigate("/client/claims")}>View All →</button>
        </div>
        {claims.length === 0 ? (
          <EmptyState message="You do not have any claims yet." />
        ) : (
          <div className="client-table-wrap">
            <table className="client-table">
              <thead><tr><th>Claim Number</th><th>Policy</th><th>Incident Date</th><th>Claim Amount</th><th>Status</th><th>Action</th></tr></thead>
              <tbody>
                {claims.slice(0, 5).map((c) => (
                  <tr key={c.claim_id}>
                    <td>{c.claim_number}</td>
                    <td>{c.policy_number || c.policy_name}</td>
                    <td>{date(c.incident_date)}</td>
                    <td>{money(c.claim_amount)}</td>
                    <td><Status value={c.status} statusClass={statusClass} /></td>
                    <td><button className="client-small-button" onClick={() => navigate(`/client/claims/${c.claim_id}`)}>Details</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}

function ProfilePage({ customer }) {
  return (
    <section className="client-panel">
      <div className="client-section-heading">
        <div><h2>My Profile</h2><p>Your registered customer information</p></div>
        <span className="client-profile-mark">♙</span>
      </div>
      <div className="client-info-grid profile-grid">
        <Info label="Customer ID" value={customer?.customer_id} />
        <Info label="Customer Code" value={customer?.customer_code} />
        <Info label="Full Name" value={customer?.customer_name} />
        <Info label="Email Address" value={customer?.email} />
        <Info label="Phone Number" value={customer?.phone} />
        <Info label="Address" value={customer?.address} />
      </div>
      <p className="client-muted-note">To update your registered details, please contact HarborPoint support.</p>
    </section>
  );
}

function PoliciesPage({ policies, money, date, statusClass }) {
  const navigate = useNavigate();
  return (
    <section className="client-panel">
      <div className="client-section-heading">
        <div><h2>My Insurance Policies</h2><p>All policies linked to your customer account</p></div>
        <span className="client-count">{policies.length} Policies</span>
      </div>
      {policies.length === 0 ? <EmptyState message="No policies are currently linked to your account." /> : (
        <div className="client-card-grid">
          {policies.map((p) => (
            <article className="client-policy-card" key={p.policy_id}>
              <div className="client-policy-card-top">
                <span className="client-policy-icon">▤</span>
                <Status value={p.status} statusClass={statusClass} />
              </div>
              <h3>{p.policy_name}</h3>
              <p className="client-policy-number">{p.policy_number || `POL-${p.policy_id}`}</p>
              <div className="client-card-details">
                <Info label="Policy Type" value={p.policy_type} />
                <Info label="Coverage Amount" value={money(p.coverage_amount)} />
                <Info label="Start Date" value={date(p.start_date)} />
                <Info label="End Date" value={date(p.end_date)} />
              </div>
              <button className="client-primary-button client-full-button" onClick={() => navigate(`/client/policies/${p.policy_id}`)}>View Full Details →</button>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}

function PolicyDetailsPage({ policies, money, date, statusClass }) {
  const { policyId } = useParams();
  const navigate = useNavigate();
  const policy = policies.find((p) => String(p.policy_id) === policyId);

  if (!policy) return <NotFound title="Policy not found" onBack={() => navigate("/client/policies")} />;

  return (
    <>
      <button className="client-back-button" onClick={() => navigate("/client/policies")}>← Back to My Policies</button>
      <section className="client-panel">
        <div className="client-section-heading">
          <div><h2>{policy.policy_name}</h2><p>{policy.policy_number || `POL-${policy.policy_id}`}</p></div>
          <Status value={policy.status} statusClass={statusClass} />
        </div>
        <div className="client-info-grid">
          <Info label="Policy ID" value={policy.policy_id} />
          <Info label="Policy Number" value={policy.policy_number} />
          <Info label="Policy Name" value={policy.policy_name} />
          <Info label="Policy Type" value={policy.policy_type} />
          <Info label="Coverage Amount" value={money(policy.coverage_amount)} />
          <Info label="Start Date" value={date(policy.start_date)} />
          <Info label="End Date" value={date(policy.end_date)} />
          <Info label="Status" value={policy.status} />
        </div>
        <h3 className="client-subheading">Additional Policy Information</h3>
        {policy.policy_details && Object.keys(policy.policy_details).length ? (
          <div className="client-info-grid client-policy-details-grid">
            {Object.entries(policy.policy_details).map(([key, rawValue]) => {
              const labels = {
                patient_name: "Patient Name",
                age: "Age",
                date_of_birth: "Date of Birth",
                gender: "Gender",
                hospital_name: "Hospital Name",
                marital_status: "Marital Status",
                marital_gender: "Spouse Gender",
                marital_mobile_number: "Spouse Mobile Number",
                spouse_name: "Spouse Name",
              };

              let value = rawValue;
              if (key === "date_of_birth" && typeof value === "string") {
                const match = value.match(/^(\d{4})-(\d{2})-(\d{2})$/);
                if (match) value = `${match[3]}/${match[2]}/${match[1]}`;
              }

              return (
                <Info
                  key={key}
                  label={labels[key] || key.replace(/_/g, " ").replace(/\b\w/g, (char) => char.toUpperCase())}
                  value={String(value ?? "").trim() || "—"}
                />
              );
            })}
          </div>
        ) : <EmptyState message="No additional policy information is available." />}
      </section>
      <section className="client-panel">
        <h2>Claims under this Policy</h2>
        {!policy.claims?.length ? <EmptyState message="No claims have been submitted under this policy." /> : (
          <div className="client-table-wrap">
            <table className="client-table">
              <thead><tr><th>Claim Number</th><th>Incident Date</th><th>Claim Amount</th><th>Status</th></tr></thead>
              <tbody>{policy.claims.map((c) => (
                <tr key={c.claim_id}>
                  <td>{c.claim_number}</td><td>{date(c.incident_date)}</td><td>{money(c.claim_amount)}</td>
                  <td><Status value={c.status} statusClass={statusClass} /></td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}

function ClaimsPage({ claims, money, date, statusClass }) {
  const navigate = useNavigate();
  return (
    <section className="client-panel">
      <div className="client-section-heading">
        <div><h2>My Claims</h2><p>All claims associated with your policies</p></div>
        <span className="client-count">{claims.length} Claims</span>
      </div>
      {!claims.length ? <EmptyState message="You do not have any claims yet." /> : (
        <div className="client-table-wrap">
          <table className="client-table">
            <thead><tr><th>Claim Number</th><th>Policy</th><th>Incident Date</th><th>Filed Date</th><th>Claim Amount</th><th>Status</th><th>Action</th></tr></thead>
            <tbody>{claims.map((c) => (
              <tr key={c.claim_id}>
                <td>{c.claim_number}</td><td>{c.policy_number || c.policy_name}</td>
                <td>{date(c.incident_date)}</td><td>{date(c.filed_date)}</td>
                <td>{money(c.claim_amount)}</td><td><Status value={c.status} statusClass={statusClass} /></td>
                <td><button className="client-small-button" onClick={() => navigate(`/client/claims/${c.claim_id}`)}>Details</button></td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function ClaimDetailsPage({ claims, money, date, statusClass }) {
  const { claimId } = useParams();
  const navigate = useNavigate();
  const claim = claims.find((c) => String(c.claim_id) === claimId);

  if (!claim) return <NotFound title="Claim not found" onBack={() => navigate("/client/claims")} />;

  return (
    <>
      <button className="client-back-button" onClick={() => navigate("/client/claims")}>← Back to My Claims</button>
      <section className="client-panel">
        <div className="client-section-heading">
          <div><h2>Claim {claim.claim_number}</h2><p>Claim information and current status</p></div>
          <Status value={claim.status} statusClass={statusClass} />
        </div>
        <div className="client-info-grid">
          <Info label="Claim ID" value={claim.claim_id} />
          <Info label="Claim Number" value={claim.claim_number} />
          <Info label="Related Policy" value={claim.policy_number || claim.policy_name} />
          <Info label="Incident Date" value={date(claim.incident_date)} />
          <Info label="Filed Date" value={date(claim.filed_date)} />
          <Info label="Claim Amount" value={money(claim.claim_amount)} />
          <Info label="Status" value={claim.status} />
        </div>
        <h3 className="client-subheading">Claim Description</h3>
        <p className="client-description">{claim.description || "No additional description is available."}</p>
      </section>
    </>
  );
}


function TrackMyClaimPage({ claims, money, date, statusClass }) {
  const { claimId } = useParams();
  const navigate = useNavigate();
  const selectedClaim = claimId
    ? claims.find((claim) => String(claim.claim_id) === String(claimId))
    : null;

  const stages = [
    { title: "Claim Applied", description: "Your claim submission was received." },
    { title: "Claim Registered", description: "Your claim record is registered in HarborPoint." },
    { title: "Adjuster Review", description: "An adjuster is assigned and reviews your claim." },
    { title: "Sent for Payment Approval", description: "The payment approval request has been submitted." },
    { title: "Claim Approved", description: "Your claim has been approved." },
    { title: "Payment Successful", description: "Your payment has been completed." },
  ];

  const getProgress = (claim) => {
    const rejected = String(claim.status || "").toLowerCase() === "rejected";
    const taskStatus = String(claim.task_status || "").toLowerCase();
    const requestExists = Boolean(claim.payment_request_status);
    const approved = String(claim.status || "").toLowerCase() === "approved";
    const paymentStatus = String(claim.payment_status || "").toLowerCase();

    const complete = [
      true,
      true,
      ["submitted", "completed"].includes(taskStatus),
      requestExists,
      approved,
      paymentStatus === "completed",
    ];

    if (rejected) {
      return { complete: [true, true, false, false, false, false], rejected: true, failed: false };
    }

    return {
      complete,
      rejected: false,
      failed: ["failed", "cancelled"].includes(paymentStatus),
    };
  };

  if (claimId && !selectedClaim) {
    return <NotFound title="Claim not found" onBack={() => navigate("/client/track-claim")} />;
  }

  if (!claimId) {
    return (
      <section className="client-panel">
        <div className="client-section-heading">
          <div>
            <h2>Track My Claim</h2>
            <p>Follow the progress of your submitted insurance claims</p>
          </div>
          <span className="client-count">{claims.length} Claims</span>
        </div>
        {!claims.length ? (
          <EmptyState message="You do not have any claims to track yet. Apply for a claim to see its progress here." />
        ) : (
          <div className="client-table-wrap">
            <table className="client-table">
              <thead>
                <tr>
                  <th>Claim Number</th>
                  <th>Policy</th>
                  <th>Filed Date</th>
                  <th>Claim Amount</th>
                  <th>Current Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {claims.map((claim) => (
                  <tr key={claim.claim_id}>
                    <td>{claim.claim_number}</td>
                    <td>{claim.policy_number || claim.policy_name || "—"}</td>
                    <td>{date(claim.filed_date)}</td>
                    <td>{money(claim.claim_amount)}</td>
                    <td><Status value={claim.status} statusClass={statusClass} /></td>
                    <td>
                      <button
                        className="client-small-button"
                        onClick={() => navigate(`/client/track-claim/${claim.claim_id}`)}
                      >
                        Track
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    );
  }

  const progress = getProgress(selectedClaim);
  const firstIncomplete = progress.complete.findIndex((done) => !done);
  const activeIndex = firstIncomplete === -1 ? -1 : firstIncomplete;

  return (
    <>
      <button
        className="client-back-button"
        onClick={() => navigate("/client/track-claim")}
      >
        ← Back to All Claims
      </button>

      <section className="client-panel">
        <div className="client-section-heading">
          <div>
            <h2>Claim {selectedClaim.claim_number}</h2>
            <p>Live progress based on your claim records</p>
          </div>
          <Status value={selectedClaim.status} statusClass={statusClass} />
        </div>

        <div className="client-info-grid">
          <Info label="Claim Number" value={selectedClaim.claim_number} />
          <Info label="Policy" value={selectedClaim.policy_number || selectedClaim.policy_name} />
          <Info label="Filed Date" value={date(selectedClaim.filed_date)} />
          <Info label="Claim Amount" value={money(selectedClaim.claim_amount)} />
        </div>

        <div className="client-tracker">
          {stages.map((stage, index) => {
            const done = progress.complete[index];
            const active = !done && index === activeIndex && !progress.rejected;

            return (
              <div
                className={`client-tracker-step ${done ? "is-complete" : ""} ${active ? "is-active" : ""}`}
                key={stage.title}
              >
                <div className="client-tracker-marker">
                  {done ? "✓" : index + 1}
                </div>
                <div className="client-tracker-content">
                  <h3>{stage.title}</h3>
                  <p>{stage.description}</p>
                  <span className="client-tracker-state">
                    {done ? "Completed" : active ? "In Progress" : "Waiting"}
                  </span>
                </div>
              </div>
            );
          })}
        </div>

        {progress.rejected && (
          <div className="client-tracker-alert">
            This claim has been rejected. No further processing stages will be completed.
          </div>
        )}

        {progress.failed && (
          <div className="client-tracker-alert">
            Payment status: {selectedClaim.payment_status}. Please contact HarborPoint for assistance.
          </div>
        )}

        {selectedClaim.payment_request_status && (
          <p className="client-tracker-note">
            Payment approval request: {selectedClaim.payment_request_status}
          </p>
        )}
        {selectedClaim.payment_status && (
          <p className="client-tracker-note">
            Payment status: {selectedClaim.payment_status}
          </p>
        )}
      </section>
    </>
  );
}

function ClientClaimApplicationPage({ policies, money }) {
  const navigate = useNavigate();
  const [policyId, setPolicyId] = useState("");
  const [incidentDate, setIncidentDate] = useState("");
  const [claimAmount, setClaimAmount] = useState("");
  const [description, setDescription] = useState("");
  const [files, setFiles] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(null);

  const selectedPolicy = policies.find(
    (policy) => String(policy.policy_id) === String(policyId)
  );

  const policyType = (selectedPolicy?.policy_type || "").toLowerCase();

  const evidenceFields = policyType === "vehicle"
    ? [
        { name: "vehicle_damage_1", label: "Vehicle Damage Photo 1", accept: "image/jpeg,image/png,image/webp", required: true },
        { name: "vehicle_damage_2", label: "Vehicle Damage Photo 2", accept: "image/jpeg,image/png,image/webp", required: true },
      ]
    : policyType === "health"
      ? [
          { name: "medical_image_1", label: "Medical Image 1", accept: "image/jpeg,image/png,image/webp", required: true },
          { name: "medical_image_2", label: "Medical Image 2", accept: "image/jpeg,image/png,image/webp", required: true },
          { name: "medical_report", label: "Medical Report (PDF)", accept: "application/pdf", required: true },
        ]
      : [];

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError("");

    if (!selectedPolicy) {
      setError("Please select one of your policies.");
      return;
    }

    if (!incidentDate || !claimAmount || Number(claimAmount) <= 0) {
      setError("Enter a valid incident date and claim amount.");
      return;
    }

    if (!description.trim()) {
      setError("Please enter a description of the incident.");
      return;
    }

    for (const field of evidenceFields) {
      if (!files[field.name]) {
        setError(`Please upload ${field.label}.`);
        return;
      }
    }

    const formData = new FormData();
    formData.append("policy_id", String(selectedPolicy.policy_id));
    formData.append("incident_date", incidentDate);
    formData.append("claim_amount", claimAmount);
    formData.append("description", description.trim());

    Object.entries(files).forEach(([key, file]) => {
      if (file) formData.append(key, file);
    });

    setSubmitting(true);

    try {
      const response = await submitClientClaim(formData);
      setSuccess(response.data.claim);
    } catch (err) {
      setError(
        err.response?.data?.error ||
        "Unable to submit your claim. Please try again."
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (success) {
    return (
      <section className="client-panel client-application-success">
        <div className="client-success-icon">✓</div>
        <h2>Claim Submitted Successfully</h2>
        <p>Your claim has been sent to HarborPoint for review.</p>
        <div className="client-info-grid">
          <Info label="Claim Number" value={success.claim_number} />
          <Info label="Claim ID" value={success.claim_id} />
          <Info label="Policy" value={selectedPolicy?.policy_number} />
          <Info label="Status" value={success.status} />
        </div>
        <button
          type="button"
          className="client-primary-button"
          onClick={() => navigate(`/client/track-claim/${success.claim_id}`)}
        >
          Track My Claim →
        </button>
      </section>
    );
  }

  return (
    <>
      <button
        type="button"
        className="client-back-button"
        onClick={() => navigate("/client/claims")}
      >
        ← Back to My Claims
      </button>

      <section className="client-panel">
        <div className="client-section-heading">
          <div>
            <h2>Apply for a Claim</h2>
            <p>Submit an incident claim against one of your insurance policies</p>
          </div>
        </div>

        {!policies.length ? (
          <EmptyState message="No policies are linked to your account. Please contact the company administrator." />
        ) : (
          <form className="client-application-form" onSubmit={handleSubmit}>
            {error && <div className="client-form-error">{error}</div>}

            <div className="client-form-grid">
              <label className="client-form-field client-form-wide">
                Select Your Policy
                <select
                  value={policyId}
                  onChange={(event) => {
                    setPolicyId(event.target.value);
                    setFiles({});
                  }}
                  required
                >
                  <option value="">Choose a policy</option>
                  {policies.map((policy) => (
                    <option key={policy.policy_id} value={policy.policy_id}>
                      {policy.policy_number} — {policy.policy_name} ({policy.policy_type})
                    </option>
                  ))}
                </select>
              </label>

              {selectedPolicy && (
                <div className="client-form-field client-form-wide">
                  <span>Selected Policy Coverage</span>
                  <strong>{money(selectedPolicy.coverage_amount)}</strong>
                  <span>Policy status: {selectedPolicy.status || "—"}</span>
                </div>
              )}

              <label className="client-form-field">
                Incident Date
                <input
                  type="date"
                  value={incidentDate}
                  max={new Date().toLocaleDateString("en-CA")}
                  onChange={(event) => setIncidentDate(event.target.value)}
                  required
                />
              </label>

              <label className="client-form-field">
                Claim Amount (₹)
                <input
                  type="number"
                  min="0.01"
                  step="0.01"
                  value={claimAmount}
                  onChange={(event) => setClaimAmount(event.target.value)}
                  placeholder="Enter claim amount"
                  required
                />
              </label>

              <label className="client-form-field client-form-wide">
                Incident Description
                <textarea
                  rows="4"
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                  placeholder="Explain what happened and provide relevant details..."
                  required
                />
              </label>
            </div>

            {selectedPolicy && (
              <div>
                <h3 className="client-subheading">Required Evidence</h3>
                {evidenceFields.length ? (
                  <div className="client-form-grid">
                    {evidenceFields.map((field) => (
                      <label className="client-form-field" key={field.name}>
                        {field.label}
                        <input
                          type="file"
                          accept={field.accept}
                          required={field.required}
                          onChange={(event) =>
                            setFiles((previous) => ({
                              ...previous,
                              [field.name]: event.target.files?.[0] || null,
                            }))
                          }
                        />
                        <span>Images: maximum 5 MB. PDF: maximum 10 MB.</span>
                      </label>
                    ))}
                  </div>
                ) : (
                  <p className="client-description">
                    No mandatory evidence upload is configured for this policy type.
                  </p>
                )}
              </div>
            )}

            <button
              type="submit"
              className="client-primary-button"
              disabled={submitting || !selectedPolicy}
            >
              {submitting ? "Submitting Claim..." : "Submit Claim"}
            </button>
          </form>
        )}
      </section>
    </>
  );
}

function ApplyPage() {
  const navigate = useNavigate();

  return (
    <>
      <section className="client-apply-banner">
        <span className="client-eyebrow">PROTECT WHAT MATTERS</span>
        <h2>Find the right insurance for you.</h2>
        <p>Choose an insurance category to start your online application.</p>
      </section>
      <section className="client-panel">
        <div className="client-section-heading">
          <div>
            <h2>Insurance Options</h2>
            <p>Select a category to view its application form</p>
          </div>
        </div>
        <div className="client-card-grid insurance-grid">
          {insuranceOptions.map((option) => (
            <article className="client-insurance-card" key={option.type}>
              <div className="client-insurance-icon">{option.icon}</div>
              <h3>{option.type}</h3>
              <p>{option.description}</p>
              <div className="client-coverage-note">{option.coverage}</div>
              <button
                type="button"
                className="client-primary-button client-apply-now"
                onClick={() =>
                  navigate(`/client/apply/${encodeURIComponent(option.type)}`)
                }
              >
                Apply Now →
              </button>
            </article>
          ))}
        </div>
      </section>
      <div className="client-application-note">
        <strong>Application process</strong>
        <p>
          Submit your details online. The HarborPoint administrator will review
          your application and update its status. Submitting an application
          does not automatically create an insurance policy.
        </p>
      </div>
    </>
  );
}

const applicationFields = {
  "Health Insurance": [
    { name: "date_of_birth", label: "Date of Birth", type: "date", required: true },
    { name: "gender", label: "Gender", type: "select", options: ["Male", "Female", "Other"], required: true },
    { name: "cover_amount", label: "Requested Cover Amount (₹)", type: "number", required: true },
    { name: "members", label: "Number of Family Members", type: "number", required: true },
    { name: "pre_existing_conditions", label: "Pre-existing Medical Conditions", type: "textarea" },
    { name: "medical_history", label: "Additional Medical Information", type: "textarea" },
  ],
  "Vehicle Insurance": [
    { name: "vehicle_type", label: "Vehicle Type", type: "select", options: ["Car", "Bike", "Commercial Vehicle", "Other"], required: true },
    { name: "vehicle_registration", label: "Vehicle Registration Number", required: true },
    { name: "vehicle_make", label: "Vehicle Manufacturer", required: true },
    { name: "vehicle_model", label: "Vehicle Model", required: true },
    { name: "manufacture_year", label: "Manufacture Year", type: "number", required: true },
    { name: "vehicle_value", label: "Estimated Vehicle Value (₹)", type: "number", required: true },
  ],
  "Life Insurance": [
    { name: "date_of_birth", label: "Date of Birth", type: "date", required: true },
    { name: "gender", label: "Gender", type: "select", options: ["Male", "Female", "Other"], required: true },
    { name: "occupation", label: "Occupation", required: true },
    { name: "annual_income", label: "Annual Income (₹)", type: "number", required: true },
    { name: "cover_amount", label: "Requested Life Cover (₹)", type: "number", required: true },
    { name: "nominee_name", label: "Nominee Full Name", required: true },
    { name: "nominee_relationship", label: "Nominee Relationship", required: true },
  ],
  "Home Insurance": [
    { name: "property_type", label: "Property Type", type: "select", options: ["Apartment", "Independent House", "Villa", "Other"], required: true },
    { name: "property_address", label: "Property Address", type: "textarea", required: true },
    { name: "property_ownership", label: "Ownership", type: "select", options: ["Owned", "Rented"], required: true },
    { name: "property_value", label: "Estimated Property Value (₹)", type: "number", required: true },
    { name: "construction_year", label: "Construction Year", type: "number" },
    { name: "requested_cover", label: "Requested Cover Amount (₹)", type: "number", required: true },
  ],
  "Travel Insurance": [
    { name: "destination", label: "Destination Country / Location", required: true },
    { name: "travel_type", label: "Travel Type", type: "select", options: ["Domestic", "International"], required: true },
    { name: "departure_date", label: "Departure Date", type: "date", required: true },
    { name: "return_date", label: "Return Date", type: "date", required: true },
    { name: "travellers", label: "Number of Travellers", type: "number", required: true },
    { name: "trip_purpose", label: "Purpose of Travel", type: "select", options: ["Holiday", "Business", "Education", "Other"], required: true },
  ],
};

function InsuranceApplicationPage({ customer }) {
  const { insuranceType } = useParams();
  const navigate = useNavigate();

  const selectedType = decodeURIComponent(insuranceType || "");
  const fields = applicationFields[selectedType];

  const [applicant, setApplicant] = useState({
    applicant_name:
      customer?.name || customer?.customer_name || customer?.full_name || "",
    applicant_email: customer?.email || "",
    applicant_phone: customer?.phone || customer?.mobile || "",
  });
  const [answers, setAnswers] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(null);

  useEffect(() => {
    setApplicant({
      applicant_name:
        customer?.name || customer?.customer_name || customer?.full_name || "",
      applicant_email: customer?.email || "",
      applicant_phone: customer?.phone || customer?.mobile || "",
    });
  }, [customer]);

  if (!fields) {
    return (
      <NotFound
        title="Insurance category not found"
        onBack={() => navigate("/client/apply")}
      />
    );
  }

  const updateApplicant = (event) => {
    setApplicant((current) => ({
      ...current,
      [event.target.name]: event.target.value,
    }));
  };

  const updateAnswer = (event) => {
    setAnswers((current) => ({
      ...current,
      [event.target.name]: event.target.value,
    }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError("");
    setSubmitting(true);

    try {
      const response = await submitApplication({
        insurance_type: selectedType,
        ...applicant,
        application_data: answers,
      });

      setSuccess(response.data.application);
    } catch (err) {
      setError(
        err.response?.data?.error ||
        "Unable to submit your application. Please try again."
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (success) {
    return (
      <section className="client-panel client-application-success">
        <div className="client-success-icon">✓</div>
        <h2>Application Submitted Successfully!</h2>
        <p>Your application has been received by HarborPoint.</p>
        <div className="client-info-grid">
          <Info label="Application Number" value={success.application_number} />
          <Info label="Insurance Type" value={success.insurance_type} />
          <Info label="Status" value={success.status} />
        </div>
        <button
          className="client-primary-button"
          onClick={() => navigate("/client/applications")}
        >
          Track My Application
        </button>
      </section>
    );
  }

  return (
    <>
      <button
        className="client-back-button"
        onClick={() => navigate("/client/apply")}
      >
        ← Back to Insurance Options
      </button>

      <section className="client-panel">
        <div className="client-section-heading">
          <div>
            <h2>{selectedType} Application</h2>
            <p>Complete the details below and submit for Admin review.</p>
          </div>
        </div>

        {error && <div className="client-form-error">{error}</div>}

        <form onSubmit={handleSubmit} className="client-application-form">
          <h3 className="client-subheading">Applicant Information</h3>

          <div className="client-form-grid">
            <label className="client-form-field">
              Full Name *
              <input
                name="applicant_name"
                value={applicant.applicant_name}
                onChange={updateApplicant}
                maxLength={120}
                required
              />
            </label>

            <label className="client-form-field">
              Email Address *
              <input
                name="applicant_email"
                type="email"
                value={applicant.applicant_email}
                onChange={updateApplicant}
                maxLength={150}
                required
              />
            </label>

            <label className="client-form-field">
              Phone Number *
              <input
                name="applicant_phone"
                type="tel"
                value={applicant.applicant_phone}
                onChange={updateApplicant}
                maxLength={30}
                required
              />
            </label>
          </div>

          <h3 className="client-subheading">{selectedType} Details</h3>

          <div className="client-form-grid">
            {fields.map((field) => (
              <label
                className={`client-form-field ${field.type === "textarea" ? "client-form-wide" : ""}`}
                key={field.name}
              >
                {field.label}{field.required ? " *" : ""}
                {field.type === "select" ? (
                  <select
                    name={field.name}
                    value={answers[field.name] || ""}
                    onChange={updateAnswer}
                    required={field.required}
                  >
                    <option value="">Select {field.label}</option>
                    {field.options.map((option) => (
                      <option key={option} value={option}>{option}</option>
                    ))}
                  </select>
                ) : field.type === "textarea" ? (
                  <textarea
                    name={field.name}
                    value={answers[field.name] || ""}
                    onChange={updateAnswer}
                    rows={3}
                    required={field.required}
                  />
                ) : (
                  <input
                    name={field.name}
                    type={field.type || "text"}
                    value={answers[field.name] || ""}
                    onChange={updateAnswer}
                    min={field.type === "number" ? "0" : undefined}
                    required={field.required}
                  />
                )}
              </label>
            ))}
          </div>

          <div className="client-application-note">
            <strong>Important</strong>
            <p>
              Your application will be submitted with Pending status for
              administrator review. This submission does not create an active
              insurance policy.
            </p>
          </div>

          <button
            type="submit"
            className="client-primary-button"
            disabled={submitting}
          >
            {submitting ? "Submitting..." : "Submit Application"}
          </button>
        </form>
      </section>
    </>
  );
}

function MyApplicationsPage() {
  const navigate = useNavigate();
  const [applications, setApplications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadApplications = async () => {
    setLoading(true);
    setError("");

    try {
      const response = await getMyApplications();
      setApplications(response.data.applications || []);
    } catch (err) {
      setError(
        err.response?.data?.error ||
        "Unable to load your applications."
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadApplications();
  }, []);

  const statusClass = (status) => {
    if (status === "Approved") return "success";
    if (status === "Rejected") return "danger";
    return "pending";
  };

  return (
    <section className="client-panel">
      <div className="client-section-heading">
        <div>
          <h2>My Insurance Applications</h2>
          <p>Track your submitted applications and review decisions.</p>
        </div>
        <button
          className="client-small-button"
          onClick={loadApplications}
          disabled={loading}
        >
          ↻ Refresh
        </button>
      </div>

      {loading ? (
        <EmptyState message="Loading your applications..." />
      ) : error ? (
        <div className="client-form-error">{error}</div>
      ) : applications.length === 0 ? (
        <div className="client-empty-state">
          <p>You have not submitted any insurance applications yet.</p>
          <button
            className="client-primary-button"
            onClick={() => navigate("/client/apply")}
          >
            Explore Insurance
          </button>
        </div>
      ) : (
        <div className="client-table-wrap">
          <table className="client-table">
            <thead>
              <tr>
                <th>Application Number</th>
                <th>Insurance Type</th>
                <th>Submitted Date</th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {applications.map((application) => (
                <tr key={application.application_id}>
                  <td>{application.application_number}</td>
                  <td>{application.insurance_type}</td>
                  <td>
                    {application.created_at
                      ? new Date(application.created_at).toLocaleDateString("en-IN")
                      : "—"}
                  </td>
                  <td>
                    <span className={`client-status ${statusClass(application.status)}`}>
                      {application.status}
                    </span>
                  </td>
                  <td>
                    <button
                      className="client-small-button"
                      onClick={() =>
                        navigate(`/client/applications/${application.application_id}`)
                      }
                    >
                      View Details
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function ClientApplicationDetailsPage() {
  const { applicationId } = useParams();
  const navigate = useNavigate();
  const [application, setApplication] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    const load = async () => {
      try {
        const response = await getApplication(applicationId);
        if (active) setApplication(response.data.application);
      } catch (err) {
        if (active) {
          setError(
            err.response?.data?.error ||
            "Unable to load application details."
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    load();
    return () => { active = false; };
  }, [applicationId]);

  if (loading) return <div className="client-panel">Loading application details...</div>;

  if (error || !application) {
    return (
      <NotFound
        title={error || "Application not found"}
        onBack={() => navigate("/client/applications")}
      />
    );
  }

  return (
    <>
      <button
        className="client-back-button"
        onClick={() => navigate("/client/applications")}
      >
        ← Back to My Applications
      </button>

      <section className="client-panel">
        <div className="client-section-heading">
          <div>
            <h2>{application.application_number}</h2>
            <p>{application.insurance_type}</p>
          </div>
          <Status
            value={application.status}
            statusClass={(status) =>
              status === "Approved" ? "success" :
              status === "Rejected" ? "danger" : "pending"
            }
          />
        </div>

        <h3 className="client-subheading">Applicant Information</h3>
        <div className="client-info-grid">
          <Info label="Applicant Name" value={application.applicant_name} />
          <Info label="Email" value={application.applicant_email} />
          <Info label="Phone" value={application.applicant_phone} />
          <Info label="Submitted" value={
            application.created_at
              ? new Date(application.created_at).toLocaleString("en-IN")
              : "—"
          } />
          <Info label="Current Status" value={application.status} />
          <Info label="Reviewed Date" value={
            application.reviewed_at
              ? new Date(application.reviewed_at).toLocaleString("en-IN")
              : "Not reviewed yet"
          } />
        </div>

        <h3 className="client-subheading">Submitted Insurance Details</h3>
        <div className="client-info-grid">
          {Object.entries(application.application_data || {}).map(([key, value]) => (
            <Info
              key={key}
              label={key.replaceAll("_", " ").replace(/\b\w/g, (char) => char.toUpperCase())}
              value={String(value || "—")}
            />
          ))}
        </div>

        <h3 className="client-subheading">Administrator Remarks</h3>
        <p className="client-description">
          {application.admin_remarks || "No administrator remarks have been added yet."}
        </p>
      </section>
    </>
  );
}

function StatCard({ label, value, icon }) {
  return (
    <article className="client-stat-card">
      <div className="client-stat-icon">{icon}</div>
      <div><p>{label}</p><strong>{value}</strong></div>
    </article>
  );
}

function Info({ label, value }) {
  return <div className="client-info-item"><span>{label}</span><strong>{value || "—"}</strong></div>;
}

function Status({ value, statusClass }) {
  return <span className={`client-status ${statusClass(value)}`}>{value || "Unknown"}</span>;
}

function EmptyState({ message }) {
  return <div className="client-empty-state">{message}</div>;
}

function NotFound({ title, onBack }) {
  return (
    <section className="client-panel">
      <h2>{title}</h2>
      <button className="client-primary-button" onClick={onBack}>Go Back</button>
    </section>
  );
}

export default ClientDashboard;
