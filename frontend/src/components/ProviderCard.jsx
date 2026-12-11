import { Link } from "react-router-dom";

export default function ProviderCard({ p }) {
  return (
    <div className="card h-100 card-auth">
      <div className="card-body d-flex flex-column">
        <div className="d-flex align-items-center gap-3 mb-2">
          <div className="avatar">{p.name?.[0] || "?"}</div>
          <div>
            <h6 className="mb-0">{p.name} <span title="Verified" className="text-success">✔</span></h6>
            <small className="text-muted">{p.category?.emoji} {p.other_service || p.category?.name} · {p.county}</small>
          </div>
        </div>
        <p className="small text-muted flex-grow-1">{p.bio.length > 110 ? p.bio.slice(0, 110) + "…" : p.bio}</p>
        <div className="d-flex justify-content-between align-items-center">
          <small>{p.years_experience} yrs{p.starting_price && <> · from <b>KSh {Number(p.starting_price).toLocaleString()}</b></>}</small>
          <Link to={`/providers/${p.id}`} className="btn btn-sm btn-blue">View</Link>
        </div>
      </div>
    </div>
  );
}
