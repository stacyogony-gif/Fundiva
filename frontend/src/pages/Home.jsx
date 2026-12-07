import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api } from "../api";

export default function Home() {
  const [cats, setCats] = useState([]);
  const [q, setQ] = useState("");
  const nav = useNavigate();
  useEffect(() => { api("/providers/categories/").then(setCats).catch(() => {}); }, []);

  return (
    <>
      <section className="hero py-5">
        <div className="container py-4 text-center">
          <h1 className="display-5 fw-bold">Find trusted local <span style={{ color: "var(--teal)" }}>fundis</span></h1>
          <p className="lead opacity-75">Verified service providers across Kenya, one booking away.</p>
          <form className="d-flex gap-2 mx-auto" style={{ maxWidth: 520 }}
            onSubmit={(e) => { e.preventDefault(); nav(`/providers?q=${encodeURIComponent(q)}`); }}>
            <input className="form-control form-control-lg" placeholder="Plumber, electrician, cleaner…" value={q} onChange={(e) => setQ(e.target.value)} />
            <button className="btn btn-teal btn-lg">Search</button>
          </form>
        </div>
      </section>
      <div className="container py-5">
        <h4 className="mb-3">Browse by category</h4>
        <div className="row g-3">
          {cats.map((c) => (
            <div className="col-6 col-md-4 col-lg-3" key={c.id}>
              <Link to={`/providers?category=${c.slug}`} className="card cat-card card-auth h-100 text-center p-3">
                <div style={{ fontSize: "2rem" }}>{c.emoji}</div>
                <div className="fw-semibold">{c.name}</div>
              </Link>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
