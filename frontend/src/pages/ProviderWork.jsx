import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api";

export default function ProviderWork() {
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let active = true;
    setData(null);
    setError(false);
    api(`/providers/work/?page=${page}`)
      .then((result) => { if (active) setData(result); })
      .catch(() => { if (active) setError(true); });
    return () => { active = false; };
  }, [page, retry]);

  return (
    <main className="container py-4 py-lg-5">
      <div className="d-flex flex-wrap justify-content-between align-items-end gap-3 mb-4">
        <div>
          <p className="dashboard-eyebrow mb-2">PROVIDER PORTFOLIOS</p>
          <h1 className="dashboard-title mb-1">Recent work from local fundis</h1>
          <p className="text-muted mb-0">Browse real work samples from verified service providers.</p>
        </div>
        <Link to="/providers" className="btn btn-blue">Find a fundi</Link>
      </div>

      {error ? (
        <div className="alert alert-danger d-flex flex-wrap align-items-center gap-2" role="alert">
          <span>We couldn’t load provider work.</span>
          <button type="button" className="btn btn-sm btn-outline-danger" onClick={() => setRetry((value) => value + 1)}>
            Try again
          </button>
        </div>
      ) : !data ? (
        <p className="text-muted" role="status">Loading work samples…</p>
      ) : data.results.length === 0 ? (
        <div className="dashboard-panel text-muted">Verified providers haven’t posted work photos yet.</div>
      ) : (
        <>
          <div className="row g-3">
            {data.results.map((item) => (
              <div className="col-sm-6 col-lg-4" key={item.id}>
                <article className="card card-auth h-100 overflow-hidden">
                  <img
                    src={item.image}
                    alt={item.caption || `${item.provider_name} work sample`}
                    className="portfolio-image"
                    loading="lazy"
                  />
                  <div className="card-body">
                    <p className="mb-1">{item.caption || <span className="text-muted">Work sample</span>}</p>
                    <p className="small text-muted mb-3">
                      {item.provider_service ? `${item.provider_service} · ` : ""}
                      {item.provider_name}
                    </p>
                    <Link to={`/providers/${item.provider_id}`} className="btn btn-sm btn-outline-secondary">
                      View provider
                    </Link>
                  </div>
                </article>
              </div>
            ))}
          </div>
          <div className="d-flex justify-content-center align-items-center gap-3 mt-4">
            <button type="button" className="btn btn-outline-secondary" disabled={!data.previous}
              onClick={() => setPage((current) => current - 1)}>
              Previous
            </button>
            <span className="small text-muted">Page {page}</span>
            <button type="button" className="btn btn-outline-secondary" disabled={!data.next}
              onClick={() => setPage((current) => current + 1)}>
              Next
            </button>
          </div>
        </>
      )}
    </main>
  );
}
