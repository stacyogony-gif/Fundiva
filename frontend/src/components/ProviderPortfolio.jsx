import { useEffect, useRef, useState } from "react";
import { api, fieldErrors } from "../api";

function messageFrom(error) {
  const errors = fieldErrors(error);
  return errors.image || errors.caption || errors.detail || "Something went wrong. Please try again.";
}

export default function ProviderPortfolio() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [caption, setCaption] = useState("");
  const [image, setImage] = useState(null);
  const [inputKey, setInputKey] = useState(0);
  const [editingId, setEditingId] = useState(null);
  const [editCaption, setEditCaption] = useState("");
  const [editImage, setEditImage] = useState(null);
  const [viewingItem, setViewingItem] = useState(null);
  const viewDialog = useRef(null);

  const load = () => {
    setLoading(true);
    setLoadError("");
    api("/providers/me/portfolio/")
      .then(setItems)
      .catch(() => setLoadError("We couldn’t load your portfolio. Please try again."))
      .finally(() => setLoading(false));
  };

  useEffect(() => { load(); }, []);

  useEffect(() => {
    if (viewingItem && viewDialog.current && !viewDialog.current.open) {
      viewDialog.current.showModal();
    }
  }, [viewingItem]);

  const addItem = async (event) => {
    event.preventDefault();
    setError("");
    if (!image) {
      setError("Choose a photo to upload.");
      return;
    }

    const body = new FormData();
    body.append("image", image);
    body.append("caption", caption);
    setBusy(true);
    try {
      const item = await api("/providers/me/portfolio/", { method: "POST", body });
      setItems((current) => [item, ...current]);
      setCaption("");
      setImage(null);
      setInputKey((key) => key + 1);
    } catch (e) {
      setError(messageFrom(e));
    } finally {
      setBusy(false);
    }
  };

  const beginEdit = (item) => {
    setEditingId(item.id);
    setEditCaption(item.caption);
    setEditImage(null);
    setError("");
  };

  const updateItem = async (event, item) => {
    event.preventDefault();
    setError("");
    const body = new FormData();
    body.append("caption", editCaption);
    if (editImage) body.append("image", editImage);

    setBusy(true);
    try {
      const updated = await api(`/providers/me/portfolio/${item.id}/`, { method: "PATCH", body });
      setItems((current) => current.map((entry) => entry.id === updated.id ? updated : entry));
      setEditingId(null);
      setEditImage(null);
    } catch (e) {
      setError(messageFrom(e));
    } finally {
      setBusy(false);
    }
  };

  const deleteItem = async (item) => {
    if (!window.confirm("Delete this portfolio photo?")) return;
    setError("");
    setBusy(true);
    try {
      await api(`/providers/me/portfolio/${item.id}/`, { method: "DELETE" });
      setItems((current) => current.filter((entry) => entry.id !== item.id));
      if (editingId === item.id) setEditingId(null);
    } catch (e) {
      setError(messageFrom(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="container py-4 py-lg-5" style={{ maxWidth: 960 }}>
      <div className="mb-3">
        <p className="dashboard-eyebrow mb-2">PROVIDER WORKSPACE</p>
        <h1 className="dashboard-title mb-1">My portfolio</h1>
        <p className="text-muted mb-0">Show customers examples of your work. Photos must be JPG, PNG, or WebP and 5 MB or smaller.</p>
      </div>

      {error && <div className="alert alert-danger py-2" role="alert">{error}</div>}
      {loadError && (
        <div className="alert alert-danger d-flex justify-content-between align-items-center gap-2" role="alert">
          <span>{loadError}</span>
          <button type="button" className="btn btn-sm btn-outline-danger" onClick={load}>Try again</button>
        </div>
      )}

      <form className="card card-auth p-3 mb-3" onSubmit={addItem}>
        <h5 className="mb-3">Add a work photo</h5>
        <div className="row g-2 align-items-end">
          <div className="col-md-5">
            <label className="form-label fw-semibold" htmlFor="portfolio-image">Photo</label>
            <input id="portfolio-image" key={inputKey} type="file" accept="image/jpeg,image/png,image/webp"
              className="form-control" onChange={(event) => setImage(event.target.files?.[0] || null)} />
          </div>
          <div className="col-md-5">
            <label className="form-label fw-semibold" htmlFor="portfolio-caption">Caption (optional)</label>
            <input id="portfolio-caption" type="text" maxLength="200" className="form-control"
              value={caption} onChange={(event) => setCaption(event.target.value)} />
          </div>
          <div className="col-md-2 d-grid">
            <button type="submit" className="btn btn-blue" disabled={busy}>{busy ? "Saving…" : "Add photo"}</button>
          </div>
        </div>
      </form>

      {loading ? <p className="text-muted">Loading portfolio…</p> : loadError ? null : items.length === 0 ? (
        <div className="dashboard-panel text-muted">Your portfolio is empty. Add a photo of your work to get started.</div>
      ) : (
        <div className="row g-3">
          {items.map((item) => (
            <div className="col-sm-6 col-lg-3" key={item.id}>
              <article className="card card-auth h-100 overflow-hidden">
                <img src={item.image} alt={item.caption || "Provider work sample"} className="portfolio-image" loading="lazy" />
                <div className="card-body">
                  {editingId === item.id ? (
                    <form onSubmit={(event) => updateItem(event, item)}>
                      <label className="form-label fw-semibold" htmlFor={`portfolio-caption-${item.id}`}>Caption</label>
                      <input id={`portfolio-caption-${item.id}`} type="text" maxLength="200" className="form-control mb-2"
                        value={editCaption} onChange={(event) => setEditCaption(event.target.value)} />
                      <label className="form-label fw-semibold" htmlFor={`portfolio-image-${item.id}`}>Replace photo (optional)</label>
                      <input id={`portfolio-image-${item.id}`} key={`edit-${item.id}-${inputKey}`} type="file"
                        accept="image/jpeg,image/png,image/webp" className="form-control mb-3"
                        onChange={(event) => setEditImage(event.target.files?.[0] || null)} />
                      <div className="d-flex gap-2">
                        <button className="btn btn-sm btn-blue" disabled={busy}>Save changes</button>
                        <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => setEditingId(null)}>Cancel</button>
                      </div>
                    </form>
                  ) : (
                    <>
                      <p className="mb-3">{item.caption || <span className="text-muted">No caption</span>}</p>
                      <div className="d-flex flex-wrap gap-2">
                        <button type="button" className="btn btn-sm btn-outline-primary" disabled={busy} onClick={() => setViewingItem(item)}>View</button>
                        <button type="button" className="btn btn-sm btn-outline-secondary" disabled={busy} onClick={() => beginEdit(item)}>Edit</button>
                        <button type="button" className="btn btn-sm btn-outline-danger" disabled={busy} onClick={() => deleteItem(item)}>Delete</button>
                      </div>
                    </>
                  )}
                </div>
              </article>
            </div>
          ))}
        </div>
      )}

      {viewingItem && (
        <dialog
          ref={viewDialog}
          className="portfolio-view-dialog"
          aria-labelledby="portfolio-view-title"
          onClose={() => setViewingItem(null)}
        >
          <div className="d-flex justify-content-between align-items-start gap-3 mb-3">
            <h2 id="portfolio-view-title" className="h5 mb-0">
              {viewingItem.caption || "Work photo"}
            </h2>
            <button type="button" className="btn-close" aria-label="Close" onClick={() => viewDialog.current?.close()} />
          </div>
          <img
            src={viewingItem.image}
            alt={viewingItem.caption || "Provider work sample"}
            className="portfolio-view-image"
          />
          {viewingItem.caption && <p className="text-muted mt-3 mb-0">{viewingItem.caption}</p>}
        </dialog>
      )}
    </main>
  );
}
