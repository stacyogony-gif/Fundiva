import { useEffect, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { api } from "../api";
import { useAuth } from "../AuthContext";
import StatusBadge from "../components/StatusBadge";

const BOOKING_STATUS_CLASS = {
  requested: "text-bg-warning",
  accepted: "text-bg-success",
  declined: "text-bg-secondary",
};

function CustomerDashboard({ user }) {
  const [bookings, setBookings] = useState([]);
  const [bookingsState, setBookingsState] = useState("loading");
  const [bookingsRetry, setBookingsRetry] = useState(0);
  const firstName = user.first_name?.trim() || "there";

  useEffect(() => {
    let active = true;
    setBookingsState("loading");
    api("/providers/my-bookings/")
      .then((items) => {
        if (active) {
          setBookings(items);
          setBookingsState("ready");
        }
      })
      .catch(() => {
        if (active) setBookingsState("error");
      });
    return () => { active = false; };
  }, [bookingsRetry]);

  return (
    <main className="container py-4 py-lg-5 dashboard">
      <p className="dashboard-eyebrow mb-2">CUSTOMER DASHBOARD</p>
      <h1 className="dashboard-title">Welcome back, {firstName}</h1>
      <p className="text-muted mb-4">Find the right local professional for your next job.</p>

      <section className="dashboard-hero card-auth p-4 p-lg-5 mb-4">
        <div className="row align-items-center g-4">
          <div className="col-lg-8">
            <span className="dashboard-pill">A good job starts with the right fundi</span>
            <h2 className="mt-3 mb-2">What do you need help with?</h2>
            <p className="mb-0 opacity-75">
              Explore service providers by category or county, compare their profiles, and choose who to contact.
            </p>
          </div>
          <div className="col-lg-4 text-lg-end">
            <Link to="/providers" className="btn btn-blue btn-lg">Find a fundi <span aria-hidden="true">→</span></Link>
          </div>
        </div>
      </section>

      <section className="dashboard-panel mb-4" aria-labelledby="customer-bookings-heading">
        <div className="d-flex justify-content-between align-items-center gap-2 mb-3">
          <div>
            <h2 id="customer-bookings-heading" className="h5 mb-1">My booking requests</h2>
            <p className="text-muted small mb-0">Check provider responses to your requests.</p>
          </div>
          <Link to="/providers" className="btn btn-sm btn-outline-secondary">Find a fundi</Link>
        </div>
        {bookingsState === "loading" ? (
          <p className="text-muted mb-0" role="status">Loading your booking requests…</p>
        ) : bookingsState === "error" ? (
          <div className="d-flex flex-wrap align-items-center gap-2">
            <p className="text-muted mb-0">We couldn’t load your booking requests.</p>
            <button type="button" className="btn btn-sm btn-outline-danger" onClick={() => setBookingsRetry((value) => value + 1)}>
              Try again
            </button>
          </div>
        ) : bookings.length === 0 ? (
          <p className="text-muted mb-0">You haven’t requested a booking yet.</p>
        ) : (
          <div className="d-grid gap-2">
            {bookings.map((booking) => (
              <article className="border rounded-3 p-3" key={booking.id}>
                <div className="d-flex flex-wrap justify-content-between gap-2">
                  <div>
                    <h3 className="h6 mb-1">{booking.provider_name}</h3>
                    <p className="small text-muted mb-1">
                      Preferred: {new Date(booking.preferred_datetime).toLocaleString()}
                    </p>
                    {booking.message && <p className="small mb-0">{booking.message}</p>}
                  </div>
                  <span className={`badge align-self-start ${BOOKING_STATUS_CLASS[booking.status]}`}>
                    {booking.status}
                  </span>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      <div className="row g-3">
        <div className="col-md-6">
          <section className="dashboard-panel h-100">
            <div className="dashboard-icon" aria-hidden="true">⌕</div>
            <h3 className="h5">Browse verified providers</h3>
            <p className="text-muted mb-3">
              Search for a service and narrow results by category or county.
            </p>
            <Link to="/providers" className="dashboard-text-link">Explore providers <span aria-hidden="true">→</span></Link>
          </section>
        </div>
        <div className="col-md-6">
          <section className="dashboard-panel h-100">
            <div className="dashboard-icon dashboard-icon-trust" aria-hidden="true">✓</div>
            <h3 className="h5">Look for the verified badge</h3>
            <p className="text-muted mb-0">
              Providers shown in search have been reviewed by Fundiva. Check their experience, service details, and location before reaching out.
            </p>
          </section>
        </div>
      </div>
    </main>
  );
}

function ProviderDashboard({ user }) {
  const [profile, setProfile] = useState(null);
  const [profileState, setProfileState] = useState("loading");
  const [retry, setRetry] = useState(0);
  const [portfolioItems, setPortfolioItems] = useState([]);
  const [portfolioState, setPortfolioState] = useState("loading");
  const [portfolioRetry, setPortfolioRetry] = useState(0);
  const [bookings, setBookings] = useState([]);
  const [bookingsState, setBookingsState] = useState("loading");
  const [bookingsRetry, setBookingsRetry] = useState(0);
  const [bookingBusyId, setBookingBusyId] = useState(null);
  const [bookingActionError, setBookingActionError] = useState("");

  useEffect(() => {
    let active = true;
    setProfileState("loading");
    api("/providers/me/")
      .then((data) => {
        if (active) {
          setProfile(data);
          setProfileState("ready");
        }
      })
      .catch(() => {
        if (active) setProfileState("error");
      });
    return () => { active = false; };
  }, [retry]);

  useEffect(() => {
      let active = true;
      setPortfolioState("loading");
      api("/providers/me/portfolio/")
        .then((items) => {
          if (active) {
            setPortfolioItems(items);
            setPortfolioState("ready");
          }
        })
        .catch(() => {
          if (active) setPortfolioState("error");
        });
      return () => { active = false; };
  }, [portfolioRetry]);

  useEffect(() => {
    let active = true;
    setBookingsState("loading");
    api("/providers/me/bookings/")
      .then((items) => {
        if (active) {
          setBookings(items);
          setBookingsState("ready");
        }
      })
      .catch(() => {
        if (active) setBookingsState("error");
      });
    return () => { active = false; };
  }, [bookingsRetry]);

  const respondToBooking = async (booking, action) => {
    setBookingActionError("");
    setBookingBusyId(booking.id);
    try {
      const updated = await api(`/providers/me/bookings/${booking.id}/respond/`, {
        method: "POST",
        body: { action },
      });
      setBookings((current) => current.map((item) => item.id === updated.id ? updated : item));
    } catch (error) {
      const messages = Object.values(error || {}).flat();
      setBookingActionError(messages[0] || "Couldn’t update the booking request. Please try again.");
    } finally {
      setBookingBusyId(null);
    }
  };

  const firstName = user.first_name?.trim() || "there";
  const checklist = profile && [
    ["Service category", Boolean(profile.category)],
    ...(profile.category_name?.toLowerCase() === "other"
      ? [["Service name", Boolean(profile.other_service?.trim())]]
      : []),
    ["County", Boolean(profile.county)],
    ["Service description", Boolean(profile.bio)],
    ["National ID number", Boolean(profile.id_number)],
    ["ID document", Boolean(profile.id_document)],
  ];
  const completedItems = checklist?.filter(([, complete]) => complete).length || 0;
  const profileCompletion = checklist ? Math.round((completedItems / checklist.length) * 100) : 0;

  const messages = {
    unverified: {
      title: "Complete your profile to get verified",
      description: "Add your service details and identity document, then submit your profile for review by the Fundiva team.",
      action: "Complete profile",
    },
    pending: {
      title: "Your profile is being reviewed",
      description: "A Fundiva administrator is checking your submitted details. You can return here to see your status; editing is paused during review.",
      action: "View profile",
    },
    verified: {
      title: "You’re verified and discoverable",
      description: "Customers can now find your profile in the provider directory. Keep your service information up to date.",
      action: "Manage profile",
    },
    rejected: {
      title: "A few changes are needed",
      description: profile?.rejection_reason || "Review your profile details and submit it again when ready.",
      action: "Update and resubmit",
    },
  };
  const statusMessage = profile ? messages[profile.status] : null;

  return (
    <main className="container py-4 py-lg-5 dashboard">
      <p className="dashboard-eyebrow mb-2">PROVIDER DASHBOARD</p>
      <h1 className="dashboard-title">Welcome back, {firstName}</h1>
      <p className="text-muted mb-4">Manage your profile and keep track of your verification.</p>

      {profileState === "loading" && (
        <div className="dashboard-panel" role="status">Loading your provider profile…</div>
      )}
      {profileState === "error" && (
        <div className="alert alert-danger d-flex flex-wrap justify-content-between align-items-center gap-2">
          <span>We couldn’t load your provider profile. Please try again.</span>
          <button type="button" className="btn btn-sm btn-outline-danger" onClick={() => setRetry((value) => value + 1)}>
            Try again
          </button>
        </div>
      )}
      {profile && statusMessage && (
        <>
          <section className={`dashboard-status dashboard-status-${profile.status} mb-4`}>
            <div className="d-flex flex-wrap justify-content-between align-items-start gap-3">
              <div>
                <p className="dashboard-eyebrow mb-2">YOUR VERIFICATION</p>
                <h2 className="h4 mb-2">{statusMessage.title}</h2>
                <p className="mb-3">{statusMessage.description}</p>
                <Link to="/provider/profile" className="btn btn-blue">{statusMessage.action}</Link>
              </div>
              <StatusBadge status={profile.status} />
            </div>
          </section>

          <section className="mb-4" aria-labelledby="provider-stats-heading">
            <h2 id="provider-stats-heading" className="h5 mb-3">Your stats</h2>
            <div className="row g-3">
              <div className="col-md-4">
                <article className="dashboard-stat h-100">
                  <p className="text-muted small mb-1">Profile completeness</p>
                  <p className="dashboard-stat-value mb-0">{profileCompletion}%</p>
                  <p className="text-muted small mb-0">{completedItems} of {checklist.length} profile details added</p>
                </article>
              </div>
              <div className="col-md-4">
                <article className="dashboard-stat h-100">
                  <p className="text-muted small mb-1">Portfolio photos</p>
                  <p className="dashboard-stat-value mb-0">
                    {portfolioState === "loading" ? "…" : portfolioState === "error" ? "—" : portfolioItems.length}
                  </p>
                  {portfolioState === "error" ? (
                    <button type="button" className="btn btn-link btn-sm p-0" onClick={() => setPortfolioRetry((value) => value + 1)}>
                      Couldn’t load. Try again
                    </button>
                  ) : (
                    <Link to="/provider/portfolio" className="small">Manage portfolio</Link>
                  )}
                </article>
              </div>
              <div className="col-md-4">
                <article className="dashboard-stat h-100">
                  <p className="text-muted small mb-1">Years of experience</p>
                  <p className="dashboard-stat-value mb-0">{profile.years_experience}</p>
                  <p className="text-muted small mb-0">Listed on your profile</p>
                </article>
              </div>
            </div>
          </section>

          <section className="dashboard-panel mb-4" aria-labelledby="provider-work-heading">
            <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
              <div>
                <h2 id="provider-work-heading" className="h5 mb-1">Your recent work</h2>
                <p className="text-muted small mb-0">Show customers examples of the work you’ve posted.</p>
              </div>
              <Link to="/provider/portfolio" className="btn btn-sm btn-outline-secondary">
                {portfolioItems.length ? "Manage portfolio" : "Add work photos"}
              </Link>
            </div>
            {portfolioState === "loading" ? (
              <p className="text-muted mb-0" role="status">Loading your work…</p>
            ) : portfolioState === "error" ? (
              <div className="d-flex flex-wrap align-items-center gap-2">
                <p className="text-muted mb-0">We couldn’t load your portfolio photos.</p>
                <button type="button" className="btn btn-sm btn-outline-danger" onClick={() => setPortfolioRetry((value) => value + 1)}>
                  Try again
                </button>
              </div>
            ) : portfolioItems.length === 0 ? (
              <p className="text-muted mb-0">You haven’t posted any work photos yet. Add a few examples to help customers see what you do.</p>
            ) : (
              <div className="row g-3">
                {portfolioItems.slice(0, 3).map((item) => (
                  <div className="col-sm-6 col-lg-4" key={item.id}>
                    <article className="card card-auth h-100 overflow-hidden">
                      <img src={item.image} alt={item.caption || "Provider work sample"} className="portfolio-image" loading="lazy" />
                      <div className="card-body py-2">
                        <p className="small mb-0">{item.caption || <span className="text-muted">Work photo</span>}</p>
                      </div>
                    </article>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="dashboard-panel mb-4" aria-labelledby="provider-bookings-heading">
            <div className="d-flex justify-content-between align-items-center gap-2 mb-3">
              <div>
                <h2 id="provider-bookings-heading" className="h5 mb-1">Booking requests</h2>
                <p className="text-muted small mb-0">Review requests and respond to customers.</p>
              </div>
            </div>
            {bookingActionError && <div className="alert alert-danger py-2" role="alert">{bookingActionError}</div>}
            {bookingsState === "loading" ? (
              <p className="text-muted mb-0" role="status">Loading booking requests…</p>
            ) : bookingsState === "error" ? (
              <div className="d-flex flex-wrap align-items-center gap-2">
                <p className="text-muted mb-0">We couldn’t load booking requests.</p>
                <button type="button" className="btn btn-sm btn-outline-danger" onClick={() => setBookingsRetry((value) => value + 1)}>
                  Try again
                </button>
              </div>
            ) : bookings.length === 0 ? (
              <p className="text-muted mb-0">No booking requests yet. New customer requests will appear here.</p>
            ) : (
              <div className="d-grid gap-3">
                {bookings.map((booking) => (
                  <article className="border rounded-3 p-3" key={booking.id}>
                    <div className="d-flex flex-wrap justify-content-between gap-2">
                      <div>
                        <h3 className="h6 mb-1">{booking.customer_name || "Customer"}</h3>
                        <p className="small text-muted mb-1">
                          Preferred: {new Date(booking.preferred_datetime).toLocaleString()}
                        </p>
                        {booking.customer_phone && <p className="small mb-1">Phone: {booking.customer_phone}</p>}
                        {booking.message && <p className="small mb-0">{booking.message}</p>}
                      </div>
                      <span className={`badge align-self-start ${BOOKING_STATUS_CLASS[booking.status]}`}>
                        {booking.status}
                      </span>
                    </div>
                    {booking.status === "requested" && (
                      <div className="d-flex gap-2 mt-3">
                        <button
                          type="button"
                          className="btn btn-sm btn-blue"
                          disabled={bookingBusyId !== null}
                          onClick={() => respondToBooking(booking, "accept")}
                        >
                          {bookingBusyId === booking.id ? "Updating…" : "Accept"}
                        </button>
                        <button
                          type="button"
                          className="btn btn-sm btn-outline-danger"
                          disabled={bookingBusyId !== null}
                          onClick={() => respondToBooking(booking, "decline")}
                        >
                          Decline
                        </button>
                      </div>
                    )}
                  </article>
                ))}
              </div>
            )}
          </section>

          <div className="row g-3">
            <div className="col-lg-7">
              <section className="dashboard-panel h-100">
                <div className="d-flex justify-content-between align-items-center gap-3 mb-3">
                  <div>
                    <h3 className="h5 mb-1">Verification checklist</h3>
                    <p className="text-muted small mb-0">These details are reviewed before your listing goes public.</p>
                  </div>
                  {(profile.other_service || profile.category_name) && (
                    <span className="badge rounded-pill text-bg-light">{profile.other_service || profile.category_name}</span>
                  )}
                </div>
                <ul className="dashboard-checklist list-unstyled mb-0">
                  {checklist.map(([label, complete]) => (
                    <li key={label} className="d-flex align-items-center gap-2 py-2">
                      <span className={complete ? "checklist-mark is-complete" : "checklist-mark"} aria-hidden="true">
                        {complete ? "✓" : "○"}
                      </span>
                      <span>{label}</span>
                      <span className="ms-auto small text-muted">{complete ? "Added" : "Needed"}</span>
                    </li>
                  ))}
                </ul>
              </section>
            </div>
            <div className="col-lg-5">
              <section className="dashboard-panel h-100">
                <div className="dashboard-icon dashboard-icon-trust" aria-hidden="true">i</div>
                <h3 className="h5">Who verifies providers?</h3>
                <p className="text-muted mb-0">
                  Fundiva administrators review the information and ID document you submit. Your account is not verified automatically when you sign in.
                </p>
                <Link to="/provider/portfolio" className="btn btn-outline-secondary mt-3">Manage my portfolio</Link>
              </section>
            </div>
          </div>
        </>
      )}
    </main>
  );
}

export default function Dashboard() {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  if (user.role === "customer") return <CustomerDashboard user={user} />;
  if (user.role === "provider") return <ProviderDashboard user={user} />;

  return (
    <main className="container py-4 py-lg-5 dashboard">
      <p className="dashboard-eyebrow mb-2">ADMIN WORKSPACE</p>
      <h1 className="dashboard-title">Welcome back</h1>
      <p className="text-muted mb-4">Review provider submissions and help keep the directory trustworthy.</p>
      <section className="dashboard-panel dashboard-admin-panel">
        <div>
          <h2 className="h5">Provider verification queue</h2>
          <p className="text-muted mb-0">Review identity documents and approve or reject pending profiles.</p>
        </div>
        <Link to="/admin/verification" className="btn btn-blue">Review providers <span aria-hidden="true">→</span></Link>
      </section>
    </main>
  );
}
