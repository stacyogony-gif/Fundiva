import { useState } from "react";
import { api } from "../api";
import { useAuth } from "../AuthContext";

function toLocalDateTimeValue(value) {
  const date = new Date(value);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

export default function BookingRescheduleControls({ booking, onUpdate }) {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [dateTime, setDateTime] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const proposedByMe = booking.reschedule_proposed_by_id === user?.id;

  const propose = async (event) => {
    event.preventDefault();
    setError("");
    setBusy(true);
    try {
      const updated = await api(`/providers/bookings/${booking.id}/reschedule/`, {
        method: "POST",
        body: { preferred_datetime: new Date(dateTime).toISOString() },
      });
      onUpdate(updated);
      setOpen(false);
      setDateTime("");
    } catch (requestError) {
      setError(requestError?.preferred_datetime?.[0] || requestError?.detail || "The reschedule proposal couldn’t be sent.");
    } finally {
      setBusy(false);
    }
  };

  const respond = async (action) => {
    setError("");
    setBusy(true);
    try {
      const updated = await api(`/providers/bookings/${booking.id}/reschedule/respond/`, {
        method: "POST",
        body: { action },
      });
      onUpdate(updated);
    } catch (requestError) {
      setError(requestError?.detail || "Your response couldn’t be saved.");
    } finally {
      setBusy(false);
    }
  };

  if (booking.status !== "accepted") return null;

  return (
    <div className="mt-3">
      {booking.proposed_datetime ? (
        <div className="border rounded-3 p-3">
          <p className="small mb-2">
            Proposed appointment time: <strong>{new Date(booking.proposed_datetime).toLocaleString()}</strong>
          </p>
          {proposedByMe ? (
            <p className="small text-muted mb-0">Waiting for the other person to respond.</p>
          ) : (
            <div className="d-flex gap-2">
              <button type="button" className="btn btn-sm btn-blue" disabled={busy} onClick={() => respond("accept")}>
                {busy ? "Saving…" : "Accept new time"}
              </button>
              <button type="button" className="btn btn-sm btn-outline-secondary" disabled={busy} onClick={() => respond("decline")}>
                Decline change
              </button>
            </div>
          )}
        </div>
      ) : (
        <>
          <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => setOpen((value) => !value)}>
            {open ? "Cancel reschedule" : "Propose a new time"}
          </button>
          {open && (
            <form className="mt-2" onSubmit={propose}>
              <label className="form-label small fw-semibold" htmlFor={`reschedule-${booking.id}`}>
                New appointment date and time
              </label>
              <div className="d-flex flex-wrap gap-2">
                <input
                  id={`reschedule-${booking.id}`}
                  type="datetime-local"
                  className="form-control"
                  min={toLocalDateTimeValue(Date.now())}
                  value={dateTime}
                  onChange={(event) => setDateTime(event.target.value)}
                  required
                  disabled={busy}
                />
                <button type="submit" className="btn btn-sm btn-blue" disabled={busy}>
                  {busy ? "Sending…" : "Send proposal"}
                </button>
              </div>
            </form>
          )}
        </>
      )}
      {error && <p className="small text-danger mt-2 mb-0" role="alert">{error}</p>}
    </div>
  );
}
