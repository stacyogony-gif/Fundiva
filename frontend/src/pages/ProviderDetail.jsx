import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api, fieldErrors } from "../api";
import { useAuth } from "../AuthContext";
import BookingLifecycleControls from "../components/BookingLifecycleControls";

export default function ProviderDetail() {
  const { id } = useParams();
  const { user } = useAuth();
  const [p, setP] = useState(null);
  const [missing, setMissing] = useState(false);
  const [portfolio, setPortfolio] = useState(null);
  const [portfolioError, setPortfolioError] = useState(false);
  const [availability, setAvailability] = useState(null);
  const [availabilityError, setAvailabilityError] = useState(false);
  const [reviews, setReviews] = useState(null);
  const [reviewsError, setReviewsError] = useState(false);
  const [preferredDate, setPreferredDate] = useState("");
  const [message, setMessage] = useState("");
  const [bookingBusy, setBookingBusy] = useState(false);
  const [bookingError, setBookingError] = useState("");
  const [customerBookings, setCustomerBookings] = useState([]);
  const [bookingState, setBookingState] = useState("idle");
  const [bookingRetry, setBookingRetry] = useState(0);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState("misrepresentation");
  const [reportDetails, setReportDetails] = useState("");
  const [reportError, setReportError] = useState("");
  const [reportSubmitted, setReportSubmitted] = useState(false);

  const submitBooking = async (event) => {
    event.preventDefault();
    setBookingError("");
    setBookingBusy(true);
    try {
      const created = await api(`/providers/${id}/bookings/`, {
        method: "POST",
        body: { preferred_datetime: new Date(preferredDate).toISOString(), message },
      });
      setCustomerBookings((current) => [created, ...current]);
      setPreferredDate("");
      setMessage("");
    } catch (error) {
      const errors = fieldErrors(error);
      setBookingError(errors.preferred_datetime || errors.message || errors.detail || "Couldn’t send your booking request. Please try again.");
    } finally {
      setBookingBusy(false);
    }
  };

  useEffect(() => { api(`/providers/${id}/`).then(setP).catch(() => setMissing(true)); }, [id]);
  useEffect(() => {
    let active = true;
    if (user?.role !== "customer") {
      setCustomerBookings([]);
      setBookingState("idle");
      return () => { active = false; };
    }

    setBookingState("loading");
    api("/providers/my-bookings/")
      .then((items) => {
        if (active) {
          setCustomerBookings(items);
          setBookingState("ready");
        }
      })
      .catch(() => {
        if (active) setBookingState("error");
      });
    return () => { active = false; };
  }, [id, user, bookingRetry]);
  useEffect(() => {
    let active = true;
    setPortfolio(null);
    setPortfolioError(false);
    api(`/providers/${id}/portfolio/`)
      .then((items) => { if (active) setPortfolio(items); })
      .catch(() => { if (active) setPortfolioError(true); });
    return () => { active = false; };
  }, [id]);
  useEffect(() => {
    let active = true;
    setAvailability(null);
    setAvailabilityError(false);
    api(`/providers/${id}/availability/`)
      .then((data) => { if (active) setAvailability(data); })
      .catch(() => { if (active) setAvailabilityError(true); });
    return () => { active = false; };
  }, [id]);
  useEffect(() => {
    let active = true;
    setReviews(null);
    setReviewsError(false);
    api(`/providers/${id}/reviews/`)
      .then((data) => { if (active) setReviews(data); })
      .catch(() => { if (active) setReviewsError(true); });
    return () => { active = false; };
  }, [id]);

  const activeBooking = customerBookings.find((booking) =>
    booking.provider_id === Number(id) && ["requested", "accepted"].includes(booking.status)
  );

  const submitReport = async (event) => {
    event.preventDefault();
    setReportError("");
    try {
      await api(`/providers/${id}/reports/`, {
        method: "POST",
        body: { reason: reportReason, details: reportDetails },
      });
      setReportSubmitted(true);
      setReportOpen(false);
      setReportDetails("");
    } catch (error) {
      const errors = fieldErrors(error);
      setReportError(errors.detail || errors.reason || errors.details || "Your report couldn’t be sent. Please try again.");
    }
  };

  if (missing) return <div className="container py-5">Provider not found. <Link to="/providers">Back to search</Link></div>;
  if (!p) return null;
  return (
    <div className="container py-5" style={{ maxWidth: 760 }}>
      <Link to="/providers">← All providers</Link>
      <div className="card card-auth p-4 mt-3">
        <div className="d-flex align-items-center gap-3 mb-3">
          <div className="avatar" style={{ width: 64, height: 64, fontSize: "1.6rem" }}>{p.name[0]}</div>
          <div>
            <h3 className="mb-0">{p.name} <span className="badge text-bg-success fs-6">Verified</span></h3>
            <span className="text-muted">{p.other_service || p.category?.name} · {p.county}</span>
          </div>
        </div>
        <p>{p.bio}</p>
        <div className="d-flex flex-wrap gap-4 mb-3">
          <div><div className="text-muted small">Experience</div><b>{p.years_experience} years</b></div>
          {p.starting_price && <div><div className="text-muted small">Starting from</div><b>KSh {Number(p.starting_price).toLocaleString()}</b></div>}
        </div>
        <section className="border-top pt-3 mb-3" aria-labelledby="provider-availability-heading">
          <h4 id="provider-availability-heading" className="h6">Weekly availability</h4>
          {availabilityError ? (
            <p className="small text-danger mb-0">Availability couldn’t be loaded.</p>
          ) : !availability ? (
            <p className="small text-muted mb-0" role="status">Loading availability…</p>
          ) : !availability.configured ? (
            <p className="small text-muted mb-0">This provider has not set regular hours yet. Please request a suitable time.</p>
          ) : availability.slots.length === 0 ? (
            <p className="small text-muted mb-0">This provider has not listed any available days.</p>
          ) : (
            <ul className="small list-unstyled mb-0">
              {availability.slots.map((slot) => (
                <li key={slot.weekday}>
                  {["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"][slot.weekday]}:{" "}
                  {slot.start_time.slice(0, 5)}–{slot.end_time.slice(0, 5)}
                </li>
              ))}
            </ul>
          )}
        </section>
        {user?.role === "customer" ? (
          bookingState === "loading" ? (
            <p className="text-muted border-top pt-3" role="status">Checking your booking requests…</p>
          ) : bookingState === "error" ? (
            <div className="alert alert-danger mt-3" role="alert">
              <span>We couldn’t check whether you already have a booking request with this provider.</span>
              <button type="button" className="btn btn-sm btn-outline-danger ms-2" onClick={() => setBookingRetry((value) => value + 1)}>
                Try again
              </button>
            </div>
          ) : activeBooking ? (
            <div className={`alert ${activeBooking.status === "accepted" ? "alert-success" : "alert-warning"} mt-3`} role="status">
              <h4 className="h6 mb-1">
                {activeBooking.status === "accepted" ? "Booking request accepted" : "Booking request pending"}
              </h4>
              <p className="mb-1">
                {activeBooking.status === "accepted"
                  ? "The provider accepted your request."
                  : "Your request is waiting for the provider to respond."}
              </p>
              <p className="small mb-2">Preferred time: {new Date(activeBooking.preferred_datetime).toLocaleString()}</p>
              <BookingLifecycleControls
                booking={activeBooking}
                onUpdate={(updated) => setCustomerBookings((current) => current.map((item) =>
                  item.id === updated.id ? updated : item
                ))}
              />
              <Link to="/dashboard">View your booking status</Link>
            </div>
          ) : (
            <form onSubmit={submitBooking} className="border-top pt-3">
              <h4 className="h5">Request a booking</h4>
              <p className="small text-muted">This is a request, not a confirmed appointment. The provider will respond to it.</p>
              {bookingError && <div className="alert alert-danger py-2" role="alert">{bookingError}</div>}
              <div className="mb-3">
                <label htmlFor="booking-date" className="form-label fw-semibold">Preferred date and time</label>
                <input
                  id="booking-date"
                  type="datetime-local"
                  className="form-control"
                  min={new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16)}
                  value={preferredDate}
                  onChange={(event) => setPreferredDate(event.target.value)}
                  required
                  disabled={bookingBusy}
                />
              </div>
              <div className="mb-3">
                <label htmlFor="booking-message" className="form-label fw-semibold">Describe the work (optional)</label>
                <textarea
                  id="booking-message"
                  className="form-control"
                  rows={3}
                  maxLength={1000}
                  value={message}
                  onChange={(event) => setMessage(event.target.value)}
                  disabled={bookingBusy}
                />
              </div>
              <button type="submit" className="btn btn-blue" disabled={bookingBusy}>
                {bookingBusy ? "Sending request…" : "Send booking request"}
              </button>
            </form>
          )
        ) : !user ? (
          <Link to="/login" state={{ from: `/providers/${id}` }} className="btn btn-blue">
            Log in to request a booking
          </Link>
        ) : (
          <p className="small text-muted mb-0">Sign in with a customer account to request a booking.</p>
        )}
        {user?.role === "customer" && (
          <div className="border-top pt-3 mt-3">
            {reportSubmitted ? (
              <p className="small text-success mb-0" role="status">Your report was sent to the Fundiva team for review.</p>
            ) : (
              <>
                <button
                  type="button"
                  className="btn btn-sm btn-outline-secondary"
                  onClick={() => setReportOpen((open) => !open)}
                >
                  {reportOpen ? "Cancel report" : "Report this provider"}
                </button>
                {reportOpen && (
                  <form className="mt-3" onSubmit={submitReport}>
                    <label className="form-label fw-semibold" htmlFor="provider-report-reason">Reason</label>
                    <select
                      id="provider-report-reason"
                      className="form-select mb-2"
                      value={reportReason}
                      onChange={(event) => setReportReason(event.target.value)}
                    >
                      <option value="misrepresentation">Misrepresentation</option>
                      <option value="unsafe_work">Unsafe or poor-quality work</option>
                      <option value="misconduct">Unprofessional conduct</option>
                      <option value="spam">Spam or suspicious activity</option>
                      <option value="other">Other</option>
                    </select>
                    <label className="form-label fw-semibold" htmlFor="provider-report-details">Details</label>
                    <textarea
                      id="provider-report-details"
                      className="form-control mb-2"
                      rows={3}
                      maxLength={1000}
                      value={reportDetails}
                      onChange={(event) => setReportDetails(event.target.value)}
                      required
                    />
                    {reportError && <p className="small text-danger" role="alert">{reportError}</p>}
                    <button type="submit" className="btn btn-sm btn-danger">Send report</button>
                  </form>
                )}
              </>
            )}
          </div>
        )}
      </div>
        <section className="mt-4" aria-labelledby="provider-reviews-heading">
          <div className="d-flex flex-wrap justify-content-between align-items-baseline gap-2 mb-3">
            <h4 id="provider-reviews-heading" className="mb-0">Customer reviews</h4>
            {reviews && (
              <p className="text-muted mb-0">
                {reviews.average_rating ? `${reviews.average_rating} / 5 · ` : ""}
                {reviews.count} {reviews.count === 1 ? "review" : "reviews"}
              </p>
            )}
          </div>
          {reviewsError ? (
            <div className="alert alert-danger" role="alert">Reviews couldn’t be loaded. Please try again later.</div>
          ) : !reviews ? (
            <p className="text-muted" role="status">Loading reviews…</p>
          ) : reviews.results.length === 0 ? (
            <p className="text-muted">This provider hasn’t received any reviews yet.</p>
          ) : (
            <div className="d-grid gap-3">
              {reviews.results.map((review) => (
                <article className="dashboard-panel" key={review.id}>
                  <div className="d-flex justify-content-between gap-2">
                    <strong>{review.reviewer_name || "Customer"}</strong>
                    <span className="badge text-bg-warning" aria-label={`${review.rating} out of 5 stars`}>
                      Rating: {review.rating} / 5
                    </span>
                  </div>
                  {review.comment && <p className="mb-2 mt-2">{review.comment}</p>}
                  <small className="text-muted">{new Date(review.created_at).toLocaleDateString()}</small>
                </article>
              ))}
            </div>
          )}
        </section>
      <section className="mt-4">
        <h4 className="mb-3">Work portfolio</h4>
        {portfolioError ? (
          <div className="alert alert-danger" role="alert">This provider’s portfolio couldn’t be loaded. Please try again later.</div>
        ) : !portfolio ? (
          <p className="text-muted">Loading portfolio…</p>
        ) : portfolio.length === 0 ? (
          <p className="text-muted">This provider hasn’t added portfolio photos yet.</p>
        ) : (
          <div className="row g-3">
            {portfolio.map((item) => (
              <div className="col-sm-6" key={item.id}>
                <article className="card card-auth h-100 overflow-hidden">
                  <img src={item.image} alt={item.caption || `${p.name} work sample`} className="portfolio-image" loading="lazy" />
                  {item.caption && <div className="card-body">{item.caption}</div>}
                </article>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
