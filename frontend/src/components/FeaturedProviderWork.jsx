import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api";

export default function FeaturedProviderWork() {
  const [work, setWork] = useState([]);
  const [state, setState] = useState("loading");
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let active = true;
    setState("loading");
    api("/providers/work/")
      .then((data) => {
        if (active) {
          setWork(data.results.slice(0, 6));
          setState("ready");
        }
      })
      .catch(() => {
        if (active) setState("error");
      });
    return () => { active = false; };
  }, [retry]);

  return (
    <section className="mb-4" aria-labelledby="featured-work-heading">
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
        <div>
          <h2 id="featured-work-heading" className="h5 mb-1">Work from local fundis</h2>
          <p className="text-muted small mb-0">Get inspired by recent projects from verified providers.</p>
        </div>
        <Link to="/work" className="btn btn-sm btn-outline-secondary">See more work</Link>
      </div>
      {state === "loading" ? (
        <p className="text-muted" role="status">Loading recent work…</p>
      ) : state === "error" ? (
        <div className="alert alert-danger d-flex flex-wrap align-items-center gap-2" role="alert">
          <span>We couldn’t load recent work.</span>
          <button type="button" className="btn btn-sm btn-outline-danger" onClick={() => setRetry((value) => value + 1)}>
            Try again
          </button>
        </div>
      ) : work.length === 0 ? (
        <div className="dashboard-panel d-flex flex-wrap justify-content-between align-items-center gap-2">
          <p className="text-muted mb-0">Fundis haven’t posted work photos yet.</p>
          <Link to="/work" className="btn btn-sm btn-blue">Browse all work</Link>
        </div>
      ) : (
        <div className="row g-3">
          {work.map((item) => (
            <div className="col-6 col-lg-3" key={item.id}>
              <Link to={`/providers/${item.provider_id}`} className="featured-work-card card card-auth h-100 overflow-hidden">
                <img
                  src={item.image}
                  alt={item.caption || `${item.provider_name} work sample`}
                  className="portfolio-image featured-work-image"
                  loading="lazy"
                />
                <div className="card-body py-2">
                  <p className="small fw-semibold mb-0">{item.caption || "Work sample"}</p>
                  <small className="text-muted">{item.provider_name}</small>
                </div>
              </Link>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
