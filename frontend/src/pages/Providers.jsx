import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { api } from "../api";
import ProviderCard from "../components/ProviderCard";

export default function Providers() {
  const [sp, setSp] = useSearchParams();
  const [cats, setCats] = useState([]);
  const [counties, setCounties] = useState([]);
  const [data, setData] = useState(null);

  useEffect(() => {
    api("/providers/categories/").then(setCats);
    api("/providers/counties/").then(setCounties);
  }, []);
  useEffect(() => { setData(null); api(`/providers/?${sp}`).then(setData).catch(() => setData({ results: [], count: 0 })); }, [sp]);

  const set = (k, v) => {
    const n = new URLSearchParams(sp);
    v ? n.set(k, v) : n.delete(k);
    if (k !== "page") n.delete("page");
    setSp(n);
  };
  const page = Number(sp.get("page") || 1);

  return (
    <div className="container py-4">
      <div className="row g-2 mb-4">
        <div className="col-md-4"><input className="form-control" placeholder="Search…" defaultValue={sp.get("q") || ""}
          onKeyDown={(e) => e.key === "Enter" && set("q", e.target.value.trim())} /></div>
        <div className="col-6 col-md-4">
          <select className="form-select" value={sp.get("category") || ""} onChange={(e) => set("category", e.target.value)}>
            <option value="">All categories</option>
            {cats.map((c) => <option key={c.id} value={c.slug}>{c.name}</option>)}
          </select>
        </div>
        <div className="col-6 col-md-4">
          <select className="form-select" value={sp.get("county") || ""} onChange={(e) => set("county", e.target.value)}>
            <option value="">All counties</option>
            {counties.map((c) => <option key={c}>{c}</option>)}
          </select>
        </div>
      </div>

      {!data ? <p className="text-muted">Loading…</p> : data.results.length === 0 ? (
        <p className="text-muted">No verified providers match your search yet.</p>
      ) : (
        <>
          <div className="row g-3">
            {data.results.map((p) => <div className="col-md-6 col-lg-4" key={p.id}><ProviderCard p={p} /></div>)}
          </div>
          <div className="d-flex justify-content-center gap-2 mt-4">
            <button className="btn btn-outline-secondary" disabled={!data.previous} onClick={() => set("page", page - 1)}>Previous</button>
            <button className="btn btn-outline-secondary" disabled={!data.next} onClick={() => set("page", page + 1)}>Next</button>
          </div>
        </>
      )}
    </div>
  );
}
