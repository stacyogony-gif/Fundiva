import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api } from "../api";
import ProviderCard from "../components/ProviderCard";

export default function Home() {
  const [cats, setCats] = useState([]);
  const [counties, setCounties] = useState([]);
  const [q, setQ] = useState("");
  const [county, setCounty] = useState("");
  const [featured, setFeatured] = useState([]);
  const [categoriesError, setCategoriesError] = useState("");
  const [countiesError, setCountiesError] = useState("");
  const [providersError, setProvidersError] = useState("");
  const [loadingProviders, setLoadingProviders] = useState(true);
  const nav = useNavigate();

  useEffect(() => {
    api("/providers/categories/")
      .then(setCats)
      .catch(() => setCategoriesError("Categories could not be loaded. Please try again later."));
    api("/providers/counties/")
      .then(setCounties)
      .catch(() => setCountiesError("Locations could not be loaded. Please try again later."));
    api("/providers/")
      .then((data) => setFeatured((data.results || []).slice(0, 3)))
      .catch(() => setProvidersError("Featured providers could not be loaded. Please try again later."))
      .finally(() => setLoadingProviders(false));
  }, []);

  const search = (event) => {
    event.preventDefault();
    const params = new URLSearchParams();
    if (q.trim()) params.set("q", q.trim());
    if (county) params.set("county", county);
    nav(`/providers${params.size ? `?${params}` : ""}`);
  };

  return (
    <>
      <section className="hero py-5">
        <div className="container py-4 text-center">
          <p className="home-eyebrow mb-2">LOCAL SKILLS, RIGHT WHEN YOU NEED THEM</p>
          <h1 className="display-5 fw-bold">Find trusted local <span style={{ color: "var(--blue)" }}>fundis</span></h1>
          <p className="lead opacity-75 mb-4">Connect with verified service providers across Kenya, one booking away.</p>
          <form className="home-search mx-auto" onSubmit={search}>
            <div className="row g-2">
              <div className="col-12 col-md">
                <label className="visually-hidden" htmlFor="home-service-search">What service do you need?</label>
                <input
                  id="home-service-search"
                  className="form-control form-control-lg"
                  placeholder="Plumber, electrician, cleaner…"
                  value={q}
                  onChange={(event) => setQ(event.target.value)}
                />
              </div>
              <div className="col-12 col-md-4">
                <label className="visually-hidden" htmlFor="home-county-search">Choose a county</label>
                <select
                  id="home-county-search"
                  className="form-select form-select-lg"
                  value={county}
                  onChange={(event) => setCounty(event.target.value)}
                  disabled={Boolean(countiesError)}
                >
                  <option value="">All locations</option>
                  {counties.map((place) => <option key={place} value={place}>{place}</option>)}
                </select>
              </div>
              <div className="col-12 col-md-auto">
                <button className="btn btn-blue btn-lg w-100">Search</button>
              </div>
            </div>
            {countiesError && <p className="small text-warning mb-0 mt-2" role="alert">{countiesError}</p>}
          </form>
        </div>
      </section>

      <section className="container py-5" aria-labelledby="categories-heading">
        <div className="d-flex flex-wrap justify-content-between align-items-end gap-2 mb-3">
          <div>
            <p className="home-eyebrow mb-1">FIND THE RIGHT HELP</p>
            <h2 className="h3 mb-0" id="categories-heading">Browse by category</h2>
          </div>
          <Link className="home-text-link" to="/providers">View all services <span aria-hidden="true">→</span></Link>
        </div>
        {categoriesError ? (
          <p className="text-muted" role="alert">{categoriesError}</p>
        ) : (
          <div className="row g-3">
            {cats.map((category) => (
              <div className="col-6 col-md-4 col-lg-3" key={category.id}>
                <Link to={`/providers?category=${category.slug}`} className="card cat-card card-auth h-100 text-center p-3">
                  <div className="fw-semibold">{category.name}</div>
                </Link>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="home-featured py-5" aria-labelledby="featured-heading">
        <div className="container">
          <div className="d-flex flex-wrap justify-content-between align-items-end gap-2 mb-4">
            <div>
              <p className="home-eyebrow mb-1">READY TO GET STARTED?</p>
              <h2 className="h3 mb-0" id="featured-heading">Featured providers</h2>
            </div>
            <Link className="home-text-link" to="/providers">Explore all providers <span aria-hidden="true">→</span></Link>
          </div>
          {loadingProviders ? (
            <p className="text-muted">Loading providers…</p>
          ) : providersError ? (
            <p className="text-muted" role="alert">{providersError}</p>
          ) : featured.length ? (
            <div className="row g-3">
              {featured.map((provider) => (
                <div className="col-md-6 col-lg-4" key={provider.id}>
                  <ProviderCard p={provider} />
                </div>
              ))}
            </div>
          ) : (
            <div className="home-empty-state">
              <p className="mb-2 fw-semibold">No verified providers to feature just yet.</p>
              <p className="mb-0 text-muted">Browse again soon or explore all available services.</p>
            </div>
          )}
        </div>
      </section>

      <section className="container py-5" aria-labelledby="how-heading">
        <div className="text-center mb-4">
          <p className="home-eyebrow mb-1">SIMPLE FROM START TO FINISH</p>
          <h2 className="h3 mb-0" id="how-heading">How Fundiva works</h2>
        </div>
        <div className="row g-3">
          {[
            ["01", "Search nearby", "Choose a service and county to find verified providers in your area."],
            ["02", "Compare and choose", "Review provider profiles, experience, and starting prices."],
            ["03", "Request a booking", "Send a booking request and coordinate the job directly through Fundiva."],
          ].map(([number, title, description]) => (
            <div className="col-md-4" key={number}>
              <article className="home-step h-100">
                <span className="home-step-number">{number}</span>
                <h3 className="h5 mt-3">{title}</h3>
                <p className="text-muted mb-0">{description}</p>
              </article>
            </div>
          ))}
        </div>
      </section>

      <section className="home-provider-cta py-5">
        <div className="container d-flex flex-column flex-md-row align-items-md-center justify-content-between gap-3">
          <div>
            <p className="home-eyebrow mb-1">GROW YOUR BUSINESS</p>
            <h2 className="h3 mb-2">Are you a skilled service provider?</h2>
            <p className="mb-0 opacity-75">Create a profile and help customers in your area find your services.</p>
          </div>
          <Link className="btn btn-light btn-lg flex-shrink-0" to="/register" state={{ role: "provider" }}>
            Become a provider
          </Link>
        </div>
      </section>

      <footer className="home-footer">
        <div className="container py-5">
          <div className="row g-4">
            <div className="col-md-5">
              <Link to="/" className="home-footer-brand">Fundi<span>va</span></Link>
              <p className="mt-3 mb-0">Find trusted local service providers across Kenya and book with confidence.</p>
            </div>
            <div className="col-6 col-md-3">
              <h2 className="home-footer-heading">Explore</h2>
              <nav className="home-footer-links" aria-label="Explore">
                <Link to="/providers">Find a fundi</Link>
                <Link to="/#categories-heading">Service categories</Link>
              </nav>
            </div>
            <div className="col-6 col-md-4">
              <h2 className="home-footer-heading">Get started</h2>
              <nav className="home-footer-links" aria-label="Get started">
                <Link to="/register">Create an account</Link>
                <Link to="/register" state={{ role: "provider" }}>Offer your services</Link>
                <Link to="/login">Log in</Link>
              </nav>
            </div>
          </div>
          <div className="home-footer-bottom mt-4 pt-3">
            <small>© {new Date().getFullYear()} Fundiva. Find local services, made simple.</small>
          </div>
        </div>
      </footer>
    </>
  );
}
