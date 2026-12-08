import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api } from "../api";

export default function ProviderDetail() {
  const { id } = useParams();
  const [p, setP] = useState(null);
  const [missing, setMissing] = useState(false);
  const [portfolio, setPortfolio] = useState(null);
  const [portfolioError, setPortfolioError] = useState(false);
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
            <span className="text-muted">{p.category?.emoji} {p.category?.name} · {p.county}</span>
          </div>
        </div>
        <p>{p.bio}</p>
        <div className="d-flex flex-wrap gap-4 mb-3">
          <div><div className="text-muted small">Experience</div><b>{p.years_experience} years</b></div>
          {p.starting_price && <div><div className="text-muted small">Starting from</div><b>KSh {Number(p.starting_price).toLocaleString()}</b></div>}
        </div>
        <button className="btn btn-blue" disabled>Book this fundi (coming soon)</button>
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
