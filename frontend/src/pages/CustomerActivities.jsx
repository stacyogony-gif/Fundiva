import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api";
import BookingReviewForm from "../components/BookingReviewForm";
import BookingLifecycleControls from "../components/BookingLifecycleControls";
import BookingRescheduleControls from "../components/BookingRescheduleControls";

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

export default function CustomerActivities() {
  const [bookings, setBookings] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [state, setState] = useState("loading");
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let active = true;
    setState("loading");
    Promise.all([api("/providers/my-bookings/"), api("/providers/notifications/")])
      .then(([bookingItems, notificationItems]) => {
        if (active) {
          setBookings(bookingItems);
          setNotifications(notificationItems);
          setState("ready");
        }
      })
      .catch(() => {
        if (active) setState("error");
      });
    return () => { active = false; };
  }, [retry]);

  const upcomingAppointments = bookings.filter((booking) =>
    booking.status === "accepted" && new Date(booking.preferred_datetime) >= new Date()
  );
  const pendingConfirmations = bookings.filter((booking) => booking.status === "requested");

  return (
    <div className="container py-4 py-lg-5">
        <p className="dashboard-eyebrow mb-2">CUSTOMER WORKSPACE</p>
        <h1 className="dashboard-title mb-1">Bookings & activity</h1>
        <p className="text-muted mb-4">Review your requests, appointment times, and provider updates.</p>

        {state === "loading" ? (
          <div className="dashboard-panel" role="status">Loading your bookings and activity…</div>
        ) : state === "error" ? (
          <div className="alert alert-danger d-flex flex-wrap align-items-center gap-2" role="alert">
            <span>We couldn’t load your bookings and activity.</span>
            <button type="button" className="btn btn-sm btn-outline-danger" onClick={() => setRetry((value) => value + 1)}>
              Try again
            </button>
          </div>
        ) : (
          <>
            <section className="mb-4" aria-labelledby="upcoming-appointments-heading">
              <h2 id="upcoming-appointments-heading" className="h5 mb-3">Upcoming appointments</h2>
              {upcomingAppointments.length === 0 ? (
                <div className="dashboard-panel text-muted">You don’t have an upcoming accepted appointment.</div>
              ) : (
                <div className="row g-3">
                  {upcomingAppointments.map((booking) => (
                    <div className="col-md-6" key={booking.id}>
                      <article className="dashboard-panel h-100">
                        <div className="d-flex justify-content-between gap-2">
                          <h3 className="h6 mb-2">{booking.provider_name}</h3>
                          <span className="badge text-bg-success align-self-start">Accepted</span>
                        </div>
                        <p className="mb-1">
                          <strong>Appointment:</strong> {new Date(booking.preferred_datetime).toLocaleString()}
                        </p>
                        {booking.message && <p className="small text-muted mb-0">{booking.message}</p>}
                      </article>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="mb-4" aria-labelledby="pending-confirmations-heading">
              <h2 id="pending-confirmations-heading" className="h5 mb-3">
                Pending confirmations
                {pendingConfirmations.length > 0 && (
                  <span className="badge text-bg-warning ms-2">{pendingConfirmations.length}</span>
                )}
              </h2>
              {pendingConfirmations.length === 0 ? (
                <div className="dashboard-panel text-muted">You have no booking requests waiting for a provider response.</div>
              ) : (
                <div className="d-grid gap-3">
                  {pendingConfirmations.map((booking) => (
                    <article className="dashboard-panel" key={booking.id}>
                      <div className="d-flex flex-wrap justify-content-between gap-2">
                        <div>
                          <h3 className="h6 mb-1">{booking.provider_name}</h3>
                          <p className="small text-muted mb-1">
                            Preferred date and time: {new Date(booking.preferred_datetime).toLocaleString()}
                          </p>
                          <p className="small mb-0">Your request was sent. The provider has not responded yet.</p>
                        </div>
                        <span className="badge text-bg-warning align-self-start">
                          {BOOKING_STATUS_LABEL[booking.status]}
                        </span>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </section>

            <section className="mb-4" aria-labelledby="all-bookings-heading">
              <div className="d-flex justify-content-between align-items-center gap-2 mb-3">
                <h2 id="all-bookings-heading" className="h5 mb-0">All bookings</h2>
                <Link to="/providers" className="btn btn-sm btn-outline-secondary">Find a fundi</Link>
              </div>
              {bookings.length === 0 ? (
                <div className="dashboard-panel text-muted">You haven’t requested a booking yet.</div>
              ) : (
                <div className="d-grid gap-3">
                  {bookings.map((booking) => (
                    <article className="dashboard-panel" key={booking.id}>
                      <div className="d-flex flex-wrap justify-content-between gap-2">
                        <div>
                          <h3 className="h6 mb-1">{booking.provider_name}</h3>
                          <p className="small text-muted mb-1">
                            Preferred date and time: {new Date(booking.preferred_datetime).toLocaleString()}
                          </p>
                          {booking.message && <p className="mb-0">{booking.message}</p>}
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
                      {booking.status === "accepted" && (
                        <BookingRescheduleControls
                          booking={booking}
                          onUpdate={(updated) => setBookings((current) => current.map((item) =>
                            item.id === updated.id ? updated : item
                          ))}
                        />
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

            <section aria-labelledby="recent-activity-heading">
              <h2 id="recent-activity-heading" className="h5 mb-3">Recent activity</h2>
              {notifications.length === 0 ? (
                <div className="dashboard-panel text-muted">No provider updates yet.</div>
              ) : (
                <div className="d-grid gap-2">
                  {notifications.slice(0, 10).map((notification) => (
                    <article className="dashboard-panel py-3" key={notification.id}>
                      <div className="d-flex justify-content-between gap-2">
                        <h3 className="h6 mb-1">{notification.title}</h3>
                        {!notification.is_read && <span className="badge text-bg-primary align-self-start">New</span>}
                      </div>
                      <p className="small mb-1">{notification.message}</p>
                      <small className="text-muted">{new Date(notification.created_at).toLocaleString()}</small>
                    </article>
                  ))}
                </div>
              )}
            </section>
          </>
        )}
    </div>
  );
}
