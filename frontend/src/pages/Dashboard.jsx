import { useEffect, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { api, fieldErrors } from "../api";
import { useAuth } from "../AuthContext";
import BookingRescheduleControls from "../components/BookingRescheduleControls";
import BookingReviewForm from "../components/BookingReviewForm";
import BookingLifecycleControls from "../components/BookingLifecycleControls";
import FeaturedProviderWork from "../components/FeaturedProviderWork";
import ProviderAvailabilityManager from "../components/ProviderAvailabilityManager";
import StatusBadge from "../components/StatusBadge";

const BOOKING_STATUS_CLASS = {
  requested: "text-bg-warning",
  accepted: "text-bg-success",
  declined: "text-bg-secondary",
  completed: "text-bg-primary",
  cancelled: "text-bg-secondary",
  no_show: "text-bg-danger",
};
const BOOKING_STATUS_LABEL = {
  requested: "Pending confirmation",
  accepted: "Accepted",
  declined: "Declined",
  completed: "Completed",
  cancelled: "Cancelled",
  no_show: "No-show reported",
};

function replaceProviderBooking(bookings, updated) {
  const next = bookings.map((booking) => booking.id === updated.id ? updated : booking);
  return next.map((booking) => {
    if (!["requested", "accepted", "declined"].includes(booking.status)) {
      return { ...booking, has_time_conflict: false };
    }
    const candidateTime = new Date(booking.proposed_datetime || booking.preferred_datetime).getTime();
    const hasTimeConflict = next.some((other) =>
      other.id !== booking.id &&
      other.status === "accepted" &&
      new Date(other.preferred_datetime).getTime() === candidateTime
    );
    return { ...booking, has_time_conflict: hasTimeConflict };
  });
}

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
    <div className="container py-4 py-lg-5">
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
            <h2 id="customer-bookings-heading" className="h5 mb-1">Recent bookings</h2>
            <p className="text-muted small mb-0">Check the latest updates to your requests.</p>
          </div>
          <Link to="/customer/activities" className="btn btn-sm btn-outline-secondary">View all bookings</Link>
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
            {bookings.slice(0, 2).map((booking) => (
              <article className="border rounded-3 p-3" key={booking.id}>
                <div className="d-flex flex-wrap justify-content-between gap-2">
                  <div>
                    <h3 className="h6 mb-1">{booking.provider_name}</h3>
                    <p className="small text-muted mb-1">
                      Preferred: {new Date(booking.preferred_datetime).toLocaleString()}
                    </p>
                    {booking.message && <p className="small mb-0">{booking.message}</p>}
                    {booking.decline_reason && (
                      <p className="small text-danger mt-2 mb-0">
                        <strong>Provider’s reason:</strong> {booking.decline_reason}
                      </p>
                    )}
                  </div>
                  <span className={`badge align-self-start ${BOOKING_STATUS_CLASS[booking.status]}`}>
                    {BOOKING_STATUS_LABEL[booking.status] || booking.status}
                  </span>
                </div>
                {booking.status === "completed" && !booking.has_review && (
                  <BookingReviewForm
                    booking={booking}
                    onSubmitted={() => setBookings((current) => current.map((item) =>
                      item.id === booking.id ? { ...item, has_review: true } : item
                    ))}
                  />
                )}
                {booking.has_review && (
                  <p className="small text-success mt-3 mb-0">
                    Review posted. <Link to={`/providers/${booking.provider_id}`}>View provider profile</Link>
                  </p>
                )}
                <BookingLifecycleControls
                  booking={booking}
                  onUpdate={(updated) => setBookings((current) => current.map((item) =>
                    item.id === updated.id ? updated : item
                  ))}
                />
              </article>
            ))}
          </div>
        )}
      </section>

      <FeaturedProviderWork />

      <div className="row g-3">
        <div className="col-md-6">
          <section className="dashboard-panel h-100">
            <h3 className="h5">Browse verified providers</h3>
            <p className="text-muted mb-3">
              Search for a service and narrow results by category or county.
            </p>
            <Link to="/providers" className="dashboard-text-link">Explore providers <span aria-hidden="true">→</span></Link>
          </section>
        </div>
        <div className="col-md-6">
          <section className="dashboard-panel h-100">
            <h3 className="h5">Look for the verified badge</h3>
            <p className="text-muted mb-0">
              Providers shown in search have been reviewed by Fundiva. Check their experience, service details, and location before reaching out.
            </p>
          </section>
        </div>
    </div>
    </div>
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
  const [decliningBookingId, setDecliningBookingId] = useState(null);
  const [declineReason, setDeclineReason] = useState("");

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

  const respondToBooking = async (booking, action, reason = "") => {
    setBookingActionError("");
    setBookingBusyId(booking.id);
    try {
      const updated = await api(`/providers/me/bookings/${booking.id}/respond/`, {
        method: "POST",
        body: { action, ...(action === "decline" ? { reason } : {}) },
      });
      setBookings((current) => replaceProviderBooking(current, updated));
      setDecliningBookingId(null);
      setDeclineReason("");
    } catch (error) {
      const messages = Object.values(error || {}).flat();
      setBookingActionError(messages[0] || "Couldn’t update the booking request. Please try again.");
    } finally {
      setBookingBusyId(null);
    }
  };

  const firstName = user.first_name?.trim() || "there";
  const pendingBookingCount = bookings.filter((booking) => booking.status === "requested").length;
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
    <div className="container py-4 py-lg-5">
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

          <ProviderAvailabilityManager />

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
              <span className="badge text-bg-warning">{pendingBookingCount} pending</span>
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
                        {booking.message && <p className="small mb-0">{booking.message}</p>}
                      </div>
                      <span className={`badge align-self-start ${BOOKING_STATUS_CLASS[booking.status]}`}>
                        {BOOKING_STATUS_LABEL[booking.status] || booking.status}
                      </span>
                    </div>
                    {booking.has_time_conflict && (
                      <div className="alert alert-warning py-2 mt-3 mb-0" role="status">
                        Another accepted booking is scheduled for this exact start time. Review your availability before responding.
                        This is a warning; you can still decide whether to accept.
                      </div>
                    )}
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
                          onClick={() => {
                            setDecliningBookingId(booking.id);
                            setDeclineReason("");
                          }}
                        >
                          Decline
                        </button>
                      </div>
                    )}
                    {booking.status === "requested" && decliningBookingId === booking.id && (
                      <form
                        className="mt-3"
                        onSubmit={(event) => {
                          event.preventDefault();
                          respondToBooking(booking, "decline", declineReason);
                        }}
                      >
                        <label className="form-label fw-semibold" htmlFor={`decline-reason-${booking.id}`}>
                          Reason for declining
                        </label>
                        <textarea
                          id={`decline-reason-${booking.id}`}
                          className="form-control mb-2"
                          rows={2}
                          maxLength={500}
                          value={declineReason}
                          onChange={(event) => setDeclineReason(event.target.value)}
                          required
                          disabled={bookingBusyId !== null}
                        />
                        <div className="d-flex gap-2">
                          <button type="submit" className="btn btn-sm btn-danger" disabled={bookingBusyId !== null}>
                            {bookingBusyId === booking.id ? "Declining…" : "Submit decline"}
                          </button>
                          <button
                            type="button"
                            className="btn btn-sm btn-outline-secondary"
                            disabled={bookingBusyId !== null}
                            onClick={() => {
                              setDecliningBookingId(null);
                              setDeclineReason("");
                            }}
                          >
                            Cancel
                          </button>
                        </div>
                      </form>
                    )}
                    {booking.status === "declined" && (
                      <div className="mt-3">
                        <button
                          type="button"
                          className="btn btn-sm btn-outline-primary"
                          disabled={bookingBusyId !== null}
                          onClick={() => respondToBooking(booking, "accept")}
                        >
                          {bookingBusyId === booking.id ? "Updating…" : "Re-accept declined request"}
                        </button>
                        <p className="small text-muted mt-2 mb-0">
                          You can accept it if there isn’t another active booking with this customer.
                        </p>
                      </div>
                    )}
                    {booking.status === "accepted" && (
                      <div className="mt-3">
                        <button
                          type="button"
                          className="btn btn-sm btn-blue"
                          disabled={bookingBusyId !== null}
                          onClick={() => respondToBooking(booking, "complete")}
                        >
                          {bookingBusyId === booking.id ? "Updating…" : "Mark job complete"}
                        </button>
                        <p className="small text-muted mt-2 mb-0">The customer can leave a review after you mark the job complete.</p>
                      </div>
                    )}
                    {booking.status === "accepted" && (
                      <BookingRescheduleControls
                        booking={booking}
                        onUpdate={(updated) => setBookings((current) => replaceProviderBooking(current, updated))}
                      />
                    )}
                    <BookingLifecycleControls
                      booking={booking}
                      onUpdate={(updated) => setBookings((current) => replaceProviderBooking(current, updated))}
                    />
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
                      <span>{label}</span>
                      <span className="ms-auto small text-muted">{complete ? "Added" : "Needed"}</span>
                    </li>
                  ))}
                </ul>
              </section>
            </div>
            <div className="col-lg-5">
              <section className="dashboard-panel h-100">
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
    </div>
  );
}

export default function Dashboard() {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  if (user.role === "customer") return <CustomerDashboard user={user} />;
  if (user.role === "provider") return <ProviderDashboard user={user} />;

  return (
    <div className="container py-4 py-lg-5">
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
    </div>
  );
}
