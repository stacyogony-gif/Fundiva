import { useState } from "react";
import { api } from "../api";
import { useAuth } from "../AuthContext";

export default function BookingLifecycleControls({ booking, onUpdate }) {
  const { user } = useAuth();
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState("");
  const [issueType, setIssueType] = useState("");
  const [details, setDetails] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const isFuture = new Date(booking.preferred_datetime) > new Date();
  const canCancel = ["requested", "accepted"].includes(booking.status) && isFuture;
  const canReportNoShow = booking.status === "accepted" && !isFuture;
  const canDispute = ["completed", "no_show"].includes(booking.status);
  const alreadyReported = (type) => booking.issues?.some(
    (issue) => issue.issue_type === type && issue.status === "pending"
  );
  const phone = user?.role === "provider" ? booking.customer_phone : booking.provider_phone;

  const cancelBooking = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const updated = await api(`/providers/bookings/${booking.id}/cancel/`, {
        method: "POST",
        body: { reason: cancelReason },
      });
      onUpdate(updated);
      setCancelOpen(false);
      setCancelReason("");
    } catch (requestError) {
      setError(requestError?.detail || "The booking couldn’t be cancelled.");
    } finally {
      setBusy(false);
    }
  };

  const reportIssue = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const updated = await api(`/providers/bookings/${booking.id}/issues/`, {
        method: "POST",
        body: { issue_type: issueType, details },
      });
      onUpdate(updated);
      setIssueType("");
      setDetails("");
    } catch (requestError) {
      setError(requestError?.detail || requestError?.details?.[0] || "The issue couldn’t be submitted.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mt-3">
      {phone && (
        <p className="small mb-2">
          Contact: <a href={`tel:${phone}`}>{phone}</a>
        </p>
      )}
      {!phone && booking.status === "requested" && (
        <p className="small text-muted mb-2">Contact details are shared after the booking is accepted.</p>
      )}
      {booking.status === "accepted" && (
        <p className="small text-muted mb-2">
          Cancellation ends the booking before its appointment. Report a no-show only after the appointment time if the other participant did not attend.
        </p>
      )}

      {canCancel && !cancelOpen && (
        <button type="button" className="btn btn-sm btn-outline-danger" onClick={() => setCancelOpen(true)}>
          Cancel booking
        </button>
      )}
      {cancelOpen && (
        <form className="border rounded-3 p-3 mb-3" onSubmit={cancelBooking}>
          <label className="form-label small fw-semibold" htmlFor={`cancel-reason-${booking.id}`}>
            Reason (optional)
          </label>
          <textarea
            id={`cancel-reason-${booking.id}`}
            className="form-control mb-2"
            rows={2}
            maxLength={500}
            value={cancelReason}
            onChange={(event) => setCancelReason(event.target.value)}
            disabled={busy}
          />
          <div className="d-flex gap-2">
            <button type="submit" className="btn btn-sm btn-danger" disabled={busy}>
              {busy ? "Cancelling…" : "Confirm cancellation"}
            </button>
            <button type="button" className="btn btn-sm btn-outline-secondary" disabled={busy} onClick={() => setCancelOpen(false)}>
              Keep booking
            </button>
          </div>
        </form>
      )}

      {(canReportNoShow && !alreadyReported("no_show") || canDispute && !alreadyReported("dispute")) && (
        <div className="d-flex flex-wrap gap-2">
          {canReportNoShow && !alreadyReported("no_show") && (
            <button type="button" className="btn btn-sm btn-outline-warning" onClick={() => setIssueType("no_show")}>
              Report a no-show
            </button>
          )}
          {canDispute && !alreadyReported("dispute") && (
            <button type="button" className="btn btn-sm btn-outline-warning" onClick={() => setIssueType("dispute")}>
              Report a dispute
            </button>
          )}
        </div>
      )}

      {issueType && (
        <form className="border rounded-3 p-3 mt-2" onSubmit={reportIssue}>
          <label className="form-label small fw-semibold" htmlFor={`issue-details-${booking.id}`}>
            {issueType === "no_show" ? "Describe what happened" : "Describe the service issue"}
          </label>
          <textarea
            id={`issue-details-${booking.id}`}
            className="form-control mb-2"
            rows={3}
            maxLength={1000}
            value={details}
            onChange={(event) => setDetails(event.target.value)}
            required
            disabled={busy}
          />
          <div className="d-flex gap-2">
            <button type="submit" className="btn btn-sm btn-blue" disabled={busy}>
              {busy ? "Submitting…" : "Submit report"}
            </button>
            <button type="button" className="btn btn-sm btn-outline-secondary" disabled={busy} onClick={() => setIssueType("")}>
              Cancel
            </button>
          </div>
        </form>
      )}

      {booking.issues?.length > 0 && (
        <div className="mt-3">
          <h4 className="h6">Reported issues</h4>
          {booking.issues.map((issue) => (
            <div className="small border-start border-3 ps-2 mb-2" key={issue.id}>
              <strong>{issue.issue_label}</strong> · {issue.status}
              <p className="mb-1">{issue.details}</p>
              {issue.admin_note && <p className="text-muted mb-0">Admin note: {issue.admin_note}</p>}
            </div>
          ))}
        </div>
      )}

      {booking.history?.length > 0 && (
        <details className="mt-3">
          <summary className="small fw-semibold">Booking history</summary>
          <ol className="small text-muted mt-2 mb-0 ps-3">
            {booking.history.map((item) => (
              <li className="mb-1" key={item.id}>
                {new Date(item.created_at).toLocaleString()} — {item.event_label}
                {item.actor_name && ` by ${item.actor_name}`}
                {item.details && `: ${item.details}`}
              </li>
            ))}
          </ol>
        </details>
      )}
      {error && <p className="small text-danger mt-2 mb-0" role="alert">{error}</p>}
    </div>
  );
}
