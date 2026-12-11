import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api, fieldErrors } from "../api";
import { useAuth } from "../AuthContext";

export default function ProviderDetail() {
  const { id } = useParams();
  const { user } = useAuth();
  const [p, setP] = useState(null);
  const [missing, setMissing] = useState(false);
  const [portfolio, setPortfolio] = useState(null);
  const [portfolioError, setPortfolioError] = useState(false);
  const [preferredDate, setPreferredDate] = useState("");
  const [message, setMessage] = useState("");
  const [bookingBusy, setBookingBusy] = useState(false);
  const [bookingError, setBookingError] = useState("");
  const [bookingSuccess, setBookingSuccess] = useState(false);

  const submitBooking = async (event) => {
    event.preventDefault();
    setBookingError("");
    setBookingSuccess(false);
    setBookingBusy(true);
    try {
      await api(`/providers/${id}/bookings/`, {
        method: "POST",
        body: { preferred_datetime: new Date(preferredDate).toISOString(), message },
      });
      setPreferredDate("");
      setMessage("");
      setBookingSuccess(true);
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
    setPortfolio(null);
    setPortfolioError(false);
    api(`/providers/${id}/portfolio/`)
      .then((items) => { if (active) setPortfolio(items); })
      .catch(() => { if (active) setPortfolioError(true); });
    return () => { active = false; };
  }, [id]);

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
            <span className="text-muted">{p.category?.emoji} {p.other_service || p.category?.name} · {p.county}</span>
          </div>
        </div>
        <p>{p.bio}</p>
        <div className="d-flex flex-wrap gap-4 mb-3">
          <div><div className="text-muted small">Experience</div><b>{p.years_experience} years</b></div>
          {p.starting_price && <div><div className="text-muted small">Starting from</div><b>KSh {Number(p.starting_price).toLocaleString()}</b></div>}
        </div>
        {bookingSuccess && (
          <div className="alert alert-success py-2" role="status">
            Booking request sent. You can follow its status from your <Link to="/dashboard">dashboard</Link>.
          </div>
        )}
        {user?.role === "customer" ? (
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
        ) : !user ? (
          <Link to="/login" state={{ from: `/providers/${id}` }} className="btn btn-blue">
            Log in to request a booking
          </Link>
        ) : (
          <p className="small text-muted mb-0">Sign in with a customer account to request a booking.</p>
        )}
      </div>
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
