import { useState } from "react";
import { api, fieldErrors } from "../api";

export default function BookingReviewForm({ booking, onSubmitted }) {
  const [rating, setRating] = useState("5");
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [submitted, setSubmitted] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    setError("");
    setBusy(true);
    try {
      await api(`/providers/my-bookings/${booking.id}/review/`, {
        method: "POST",
        body: { rating: Number(rating), comment },
      });
      setSubmitted(true);
      onSubmitted();
    } catch (requestError) {
      const errors = fieldErrors(requestError);
      setError(errors.detail || errors.rating || "Your review couldn’t be posted. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  if (submitted) return <p className="small text-success mt-3 mb-0" role="status">Thanks for sharing your review.</p>;

  return (
    <form className="border-top mt-3 pt-3" onSubmit={submit}>
      <h4 className="h6">How was the service?</h4>
      {error && <div className="alert alert-danger py-2" role="alert">{error}</div>}
      <div className="row g-2 align-items-end">
        <div className="col-sm-4">
          <label htmlFor={`review-rating-${booking.id}`} className="form-label small fw-semibold">Rating</label>
          <select
            id={`review-rating-${booking.id}`}
            className="form-select form-select-sm"
            value={rating}
            onChange={(event) => setRating(event.target.value)}
            disabled={busy}
          >
            <option value="5">5 — Excellent</option>
            <option value="4">4 — Good</option>
            <option value="3">3 — Okay</option>
            <option value="2">2 — Poor</option>
            <option value="1">1 — Very poor</option>
          </select>
        </div>
        <div className="col-sm-8">
          <label htmlFor={`review-comment-${booking.id}`} className="form-label small fw-semibold">Comment (optional)</label>
          <textarea
            id={`review-comment-${booking.id}`}
            className="form-control form-control-sm"
            rows={2}
            maxLength={1000}
            value={comment}
            onChange={(event) => setComment(event.target.value)}
            disabled={busy}
          />
        </div>
      </div>
      <button type="submit" className="btn btn-sm btn-blue mt-2" disabled={busy}>
        {busy ? "Posting…" : "Post review"}
      </button>
    </form>
  );
}
