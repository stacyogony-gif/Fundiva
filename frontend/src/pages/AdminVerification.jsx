import { useEffect, useState } from "react";
import { api, fieldErrors } from "../api";
import StatusBadge from "../components/StatusBadge";

export default function AdminVerification() {
  const [status, setStatus] = useState("pending");
  const [items, setItems] = useState(null);
  const [rejecting, setRejecting] = useState(null);
  const [reason, setReason] = useState("");
  const [err, setErr] = useState("");

  const load = () => { setItems(null); api(`/providers/admin/?status=${status}`).then(setItems); };
  useEffect(load, [status]);

  const review = async (id, action) => {
    setErr("");
    try { await api(`/providers/admin/${id}/review/`, { method: "POST", body: { action, reason } }); setRejecting(null); setReason(""); load(); }
    catch (e) { setErr(Object.values(fieldErrors(e))[0] || "Something went wrong."); }
  };

  return (
    <div className="container py-4" style={{ maxWidth: 820 }}>
      <h3>Provider verification</h3>
      <div className="btn-group mb-3">
        {["pending", "verified", "rejected"].map((s) => (
          <button key={s} className={`btn btn-sm ${status === s ? "btn-blue" : "btn-outline-secondary"}`} onClick={() => setStatus(s)}>{s}</button>
        ))}
      </div>
      {err && <div className="alert alert-danger py-2">{err}</div>}
      {!items ? <p className="text-muted">Loading…</p> : items.length === 0 ? <p className="text-muted">Nothing here.</p> : items.map((p) => (
        <div className="card card-auth p-3 mb-3" key={p.id}>
          <div className="d-flex justify-content-between">
            <div><b>{p.name}</b> <span className="text-muted">· {p.other_service || p.category} · {p.county}</span></div><StatusBadge status={p.status} />
          </div>
          <div className="small text-muted">{p.email} · {p.phone}</div>
          <p className="my-2">{p.bio}</p>
          <div className="small mb-2">ID: <b>{p.id_number}</b> · <a href={p.id_document} target="_blank" rel="noreferrer">View document</a></div>
          {status === "pending" && (rejecting === p.id ? (
            <div className="d-flex gap-2">
              <input className="form-control form-control-sm" placeholder="Reason for rejection" value={reason} onChange={(e) => setReason(e.target.value)} />
              <button className="btn btn-sm btn-danger" onClick={() => review(p.id, "reject")}>Reject</button>
              <button className="btn btn-sm btn-light" onClick={() => setRejecting(null)}>Cancel</button>
            </div>
          ) : (
            <div className="d-flex gap-2">
              <button className="btn btn-sm btn-blue" onClick={() => review(p.id, "verify")}>Verify</button>
              <button className="btn btn-sm btn-outline-danger" onClick={() => setRejecting(p.id)}>Reject</button>
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}
