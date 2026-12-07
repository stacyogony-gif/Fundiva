import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api } from "../api";

export default function ProviderDetail() {
  const { id } = useParams();
  const [p, setP] = useState(null);
  const [missing, setMissing] = useState(false);
  useEffect(() => { api(`/providers/${id}/`).then(setP).catch(() => setMissing(true)); }, [id]);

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
            <span className="text-muted">{p.category?.emoji} {p.category?.name} · {p.county}</span>
          </div>
        </div>
        <p>{p.bio}</p>
        <div className="d-flex flex-wrap gap-4 mb-3">
          <div><div className="text-muted small">Experience</div><b>{p.years_experience} years</b></div>
          {p.starting_price && <div><div className="text-muted small">Starting from</div><b>KSh {Number(p.starting_price).toLocaleString()}</b></div>}
        </div>
        <button className="btn btn-teal" disabled>Book this fundi (coming soon)</button>
      </div>
    </div>
  );
}
