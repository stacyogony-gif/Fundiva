import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api, fieldErrors } from "../api";
import Field from "../components/Field";
import StatusBadge from "../components/StatusBadge";

export default function ProviderProfile() {
  const [p, setP] = useState(null);
  const [cats, setCats] = useState([]);
  const [counties, setCounties] = useState([]);
  const [f, setF] = useState({});
  const [file, setFile] = useState(null);
  const [errs, setErrs] = useState({});
  const [msg, setMsg] = useState("");
  const [loadError, setLoadError] = useState(false);
  const [retry, setRetry] = useState(0);

  const load = (profile) => {
    setP(profile);
    setF({ category: profile.category ?? "", county: profile.county, bio: profile.bio, years_experience: profile.years_experience,
           other_service: profile.other_service ?? "", starting_price: profile.starting_price ?? "", id_number: profile.id_number });
  };
  useEffect(() => {
    let active = true;
    Promise.all([api("/providers/me/"), api("/providers/categories/"), api("/providers/counties/")])
      .then(([profile, categories, countyOptions]) => {
        if (active) {
          load(profile);
          setCats(categories);
          setCounties(countyOptions);
          setLoadError(false);
        }
      })
      .catch(() => { if (active) setLoadError(true); });
    return () => { active = false; };
  }, [retry]);

  if (loadError) return (
    <div className="container py-4" style={{ maxWidth: 680 }}>
      <Link to="/dashboard" className="btn btn-sm btn-outline-secondary mb-3">← Back to dashboard</Link>
      <div className="alert alert-danger d-flex flex-wrap justify-content-between align-items-center gap-2">
        <span>We couldn’t load your provider profile. Please try again.</span>
        <button type="button" className="btn btn-sm btn-outline-danger" onClick={() => setRetry((value) => value + 1)}>
          Try again
        </button>
      </div>
    </div>
  );
  if (!p) return (
    <div className="container py-4" style={{ maxWidth: 680 }}>
      <Link to="/dashboard" className="btn btn-sm btn-outline-secondary mb-3">← Back to dashboard</Link>
      <p className="text-muted mb-0" role="status">Loading your provider profile…</p>
    </div>
  );
  const locked = p.status === "pending";
  const idLocked = locked || p.status === "verified";
  const selectedCategory = cats.find((category) => String(category.id) === String(f.category));
  const isOtherService = selectedCategory?.slug === "other";
  const on = (e) => setF({ ...f, [e.target.name]: e.target.value });
  const failed = (e) => { const x = fieldErrors(e); setErrs(x); setMsg(""); };

  const save = async (e) => {
    e.preventDefault(); setErrs({}); setMsg("");
    const fd = new FormData();
    Object.entries(f).forEach(([k, v]) => { if (!(idLocked && k === "id_number")) fd.append(k, v ?? ""); });
    if (file) fd.append("id_document", file);
    try { load(await api("/providers/me/", { method: "PATCH", body: fd })); setFile(null); setMsg("Profile saved."); }
    catch (e) { failed(e); }
  };
  const submit = async () => {
    setErrs({}); setMsg("");
    try { load(await api("/providers/me/submit/", { method: "POST" })); setMsg("Submitted for review."); }
    catch (e) { failed(e); }
  };

  return (
    <div className="container py-4" style={{ maxWidth: 680 }}>
      <div className="d-flex justify-content-between align-items-center mb-3">
        <div>
          <Link to="/dashboard" className="btn btn-sm btn-outline-secondary mb-2">← Back to dashboard</Link>
          <h3 className="mb-0">My provider profile</h3>
        </div>
        <div className="d-flex align-items-center gap-2">
          <Link to="/provider/portfolio" className="btn btn-sm btn-outline-secondary">My portfolio</Link>
          <StatusBadge status={p.status} />
        </div>
      </div>
      {p.status === "rejected" && <div className="alert alert-danger">Rejected: {p.rejection_reason}. Fix the issue and resubmit.</div>}
      {p.status === "pending" && <div className="alert alert-warning">Under review. Editing is paused until we respond.</div>}
      {p.status === "verified" && <div className="alert alert-success">You're verified and visible to customers.</div>}
      {msg && <div className="alert alert-info py-2">{msg}</div>}
      {(errs.non_field_errors || errs.detail) && <div className="alert alert-danger py-2">{errs.non_field_errors || errs.detail}</div>}

      <form onSubmit={save} className="card card-auth p-4" noValidate>
        <div className="row">
          <div className="col-md-6 mb-3">
            <label className="form-label fw-semibold">Service category</label>
            <select name="category" className={`form-select ${errs.category ? "is-invalid" : ""}`} value={f.category} onChange={on} disabled={locked}>
              <option value="">Select…</option>
              {cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            <div className="invalid-feedback">{errs.category}</div>
          </div>
          <div className="col-md-6 mb-3">
            <label className="form-label fw-semibold">County</label>
            <select name="county" className={`form-select ${errs.county ? "is-invalid" : ""}`} value={f.county} onChange={on} disabled={locked}>
              <option value="">Select…</option>
              {counties.map((c) => <option key={c}>{c}</option>)}
            </select>
            <div className="invalid-feedback">{errs.county}</div>
          </div>
        </div>
        {isOtherService && (
          <div className="mb-3">
            <label htmlFor="other-service" className="form-label fw-semibold">What service do you provide?</label>
            <input
              id="other-service"
              name="other_service"
              type="text"
              maxLength={80}
              className={`form-control ${errs.other_service ? "is-invalid" : ""}`}
              value={f.other_service}
              onChange={on}
              required
              disabled={locked}
            />
            <div className="invalid-feedback">{errs.other_service}</div>
          </div>
        )}
        <div className="mb-3">
          <label className="form-label fw-semibold">About your services</label>
          <textarea name="bio" rows={4} maxLength={1000} className={`form-control ${errs.bio ? "is-invalid" : ""}`} value={f.bio} onChange={on} disabled={locked} />
          <div className="invalid-feedback">{errs.bio}</div>
        </div>
        <div className="row">
          <div className="col-6"><Field label="Years of experience" type="number" min="0" name="years_experience" value={f.years_experience} onChange={on} error={errs.years_experience} disabled={locked} /></div>
          <div className="col-6"><Field label="Starting price (KSh)" type="number" min="0" name="starting_price" value={f.starting_price} onChange={on} error={errs.starting_price} disabled={locked} /></div>
        </div>
        <hr />
        <h6>Identity verification</h6>
        <Field label="National ID number" name="id_number" value={f.id_number} onChange={on} error={errs.id_number} disabled={idLocked} />
        <div className="mb-3">
          <label className="form-label fw-semibold">ID photo or PDF (max 5MB)</label>
          <input type="file" accept=".jpg,.jpeg,.png,.pdf" className={`form-control ${errs.id_document ? "is-invalid" : ""}`}
            onChange={(e) => setFile(e.target.files[0])} disabled={idLocked} />
          <div className="invalid-feedback">{errs.id_document}</div>
          {p.id_document && !file && <small className="text-muted">A document is on file.</small>}
        </div>
        <div className="d-flex gap-2">
          <button className="btn btn-blue" disabled={locked}>Save</button>
          {(p.status === "unverified" || p.status === "rejected") && (
            <button type="button" className="btn btn-outline-dark" onClick={submit}>Submit for verification</button>
          )}
        </div>
        {["category", "other_service", "county", "bio", "id_number", "id_document"].some((k) =>
          errs[k] === "Required before submitting." || errs[k] === "Enter the service you provide.") &&
          <small className="text-danger mt-2">Save a complete profile and ID details first.</small>}
      </form>
    </div>
  );
}
