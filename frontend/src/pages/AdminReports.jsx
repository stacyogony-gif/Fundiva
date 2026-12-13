import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api";

const STATUSES = [
  ["pending", "Pending"],
  ["resolved", "Resolved"],
  ["dismissed", "Dismissed"],
];

export default function AdminReports() {
  const [status, setStatus] = useState("pending");
  const [reports, setReports] = useState([]);
  const [state, setState] = useState("loading");
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState(null);
  const [notes, setNotes] = useState({});

  useEffect(() => {
    let active = true;
    setState("loading");
    setError("");
    api(`/providers/admin/reports/?status=${status}`)
      .then((items) => {
        if (active) {
          setReports(items);
          setState("ready");
        }
      })
      .catch(() => {
        if (active) {
          setError("Reports couldn’t be loaded.");
          setState("error");
        }
      });
    return () => { active = false; };
  }, [status]);

  const review = async (report, nextStatus) => {
    setBusyId(report.id);
    setError("");
    try {
      const updated = await api(`/providers/admin/reports/${report.id}/review/`, {
        method: "POST",
        body: { status: nextStatus, admin_note: notes[report.id] || "" },
      });
      setReports((current) => current.map((item) => item.id === updated.id ? updated : item));
    } catch (requestError) {
      setError(requestError?.detail || "The report couldn’t be updated.");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="container py-4 py-lg-5">
      <p className="dashboard-eyebrow mb-2">ADMIN WORKSPACE</p>
      <h1 className="dashboard-title mb-1">Customer reports</h1>
      <p className="text-muted mb-4">Review customer reports. Reports do not automatically suspend providers.</p>

      <div className="d-flex flex-wrap gap-2 mb-3" role="group" aria-label="Filter reports by status">
        {STATUSES.map(([value, label]) => (
          <button
            type="button"
            key={value}
            className={`btn btn-sm ${status === value ? "btn-blue" : "btn-outline-secondary"}`}
            onClick={() => setStatus(value)}
          >
            {label}
          </button>
        ))}
      </div>

      {error && <div className="alert alert-danger" role="alert">{error}</div>}
      {state === "loading" ? (
        <div className="dashboard-panel" role="status">Loading reports…</div>
      ) : state === "error" ? null : reports.length === 0 ? (
        <div className="dashboard-panel text-muted">No {status} reports.</div>
      ) : (
        <div className="d-grid gap-3">
          {reports.map((report) => (
            <article className="dashboard-panel" key={report.id}>
              <div className="d-flex flex-wrap justify-content-between gap-2">
                <div>
                  <h2 className="h5 mb-1">
                    <Link to={`/providers/${report.provider_id}`}>{report.provider_name}</Link>
                  </h2>
                  <p className="small text-muted mb-1">
                    Reported by {report.reporter_name || report.reporter_email} · {new Date(report.created_at).toLocaleString()}
                  </p>
                </div>
                <span className="badge text-bg-secondary align-self-start">{report.status}</span>
              </div>
              <p className="fw-semibold mb-1">{report.reason.replaceAll("_", " ")}</p>
              <p className="mb-3">{report.details}</p>
              {report.admin_note && (
                <p className="small text-muted"><strong>Admin note:</strong> {report.admin_note}</p>
              )}
              {report.status === "pending" && (
                <>
                  <label className="form-label fw-semibold" htmlFor={`report-note-${report.id}`}>Resolution note (optional)</label>
                  <textarea
                    id={`report-note-${report.id}`}
                    className="form-control mb-2"
                    rows={2}
                    maxLength={500}
                    value={notes[report.id] || ""}
                    onChange={(event) => setNotes((current) => ({ ...current, [report.id]: event.target.value }))}
                    disabled={busyId !== null}
                  />
                  <div className="d-flex gap-2">
                    <button
                      type="button"
                      className="btn btn-sm btn-blue"
                      disabled={busyId !== null}
                      onClick={() => review(report, "resolved")}
                    >
                      {busyId === report.id ? "Saving…" : "Resolve report"}
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm btn-outline-secondary"
                      disabled={busyId !== null}
                      onClick={() => review(report, "dismissed")}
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
