import { useEffect, useState } from "react";
import { api } from "../api";

const STATUSES = ["pending", "resolved", "dismissed"];

export default function AdminBookingIssues() {
  const [status, setStatus] = useState("pending");
  const [issues, setIssues] = useState([]);
  const [state, setState] = useState("loading");
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState(null);
  const [notes, setNotes] = useState({});

  useEffect(() => {
    let active = true;
    setState("loading");
    setError("");
    api(`/providers/admin/booking-issues/?status=${status}`)
      .then((items) => {
        if (active) {
          setIssues(items);
          setState("ready");
        }
      })
      .catch(() => {
        if (active) {
          setError("Booking issues couldn’t be loaded.");
          setState("error");
        }
      });
    return () => { active = false; };
  }, [status]);

  const review = async (issue, nextStatus) => {
    setBusyId(issue.id);
    setError("");
    try {
      const updated = await api(`/providers/admin/booking-issues/${issue.id}/review/`, {
        method: "POST",
        body: { status: nextStatus, admin_note: notes[issue.id] || "" },
      });
      setIssues((current) => current.map((item) => item.id === updated.id ? updated : item));
    } catch (requestError) {
      setError(requestError?.detail || "The booking issue couldn’t be updated.");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="container py-4 py-lg-5">
      <p className="dashboard-eyebrow mb-2">ADMIN WORKSPACE</p>
      <h1 className="dashboard-title mb-1">Booking issues</h1>
      <p className="text-muted mb-4">Review no-show reports and service disputes raised by booking participants.</p>

      <div className="d-flex flex-wrap gap-2 mb-3" role="group" aria-label="Filter booking issues by status">
        {STATUSES.map((value) => (
          <button
            type="button"
            key={value}
            className={`btn btn-sm ${status === value ? "btn-blue" : "btn-outline-secondary"}`}
            onClick={() => setStatus(value)}
          >
            {value[0].toUpperCase() + value.slice(1)}
          </button>
        ))}
      </div>

      {error && <div className="alert alert-danger" role="alert">{error}</div>}
      {state === "loading" ? (
        <div className="dashboard-panel" role="status">Loading booking issues…</div>
      ) : state === "error" ? null : issues.length === 0 ? (
        <div className="dashboard-panel text-muted">No {status} booking issues.</div>
      ) : (
        <div className="d-grid gap-3">
          {issues.map((issue) => (
            <article className="dashboard-panel" key={issue.id}>
              <div className="d-flex flex-wrap justify-content-between gap-2">
                <div>
                  <h2 className="h5 mb-1">Booking #{issue.booking_id} · {issue.issue_label}</h2>
                  <p className="small text-muted mb-1">
                    {issue.customer_name} and {issue.provider_name} · Reported by {issue.reporter_name}
                  </p>
                  <p className="small text-muted mb-2">{new Date(issue.created_at).toLocaleString()}</p>
                </div>
                <span className="badge text-bg-secondary align-self-start">{issue.status}</span>
              </div>
              <p className="mb-3">{issue.details}</p>
              {issue.admin_note && <p className="small text-muted"><strong>Admin note:</strong> {issue.admin_note}</p>}
              {issue.status === "pending" && (
                <>
                  <label className="form-label fw-semibold" htmlFor={`issue-note-${issue.id}`}>
                    Resolution note (optional)
                  </label>
                  <textarea
                    id={`issue-note-${issue.id}`}
                    className="form-control mb-2"
                    rows={2}
                    maxLength={500}
                    value={notes[issue.id] || ""}
                    onChange={(event) => setNotes((current) => ({ ...current, [issue.id]: event.target.value }))}
                    disabled={busyId !== null}
                  />
                  <div className="d-flex gap-2">
                    <button
                      type="button"
                      className="btn btn-sm btn-blue"
                      disabled={busyId !== null}
                      onClick={() => review(issue, "resolved")}
                    >
                      {busyId === issue.id ? "Saving…" : "Resolve issue"}
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm btn-outline-secondary"
                      disabled={busyId !== null}
                      onClick={() => review(issue, "dismissed")}
                    >
                      Dismiss
                    </button>
                  </div>
                </>
              )}
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
