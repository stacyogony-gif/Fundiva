import { useEffect, useState } from "react";
import { api } from "../api";

const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

function emptySchedule() {
  return DAYS.map((_, weekday) => ({
    weekday,
    enabled: false,
    start_time: "09:00",
    end_time: "17:00",
  }));
}

export default function ProviderAvailabilityManager() {
  const [schedule, setSchedule] = useState(emptySchedule);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    let active = true;
    api("/providers/me/availability/")
      .then((data) => {
        if (!active || !data.configured) return;
        const byDay = new Map(data.slots.map((slot) => [slot.weekday, slot]));
        setSchedule(DAYS.map((_, weekday) => ({
          weekday,
          enabled: byDay.has(weekday),
          start_time: byDay.get(weekday)?.start_time?.slice(0, 5) || "09:00",
          end_time: byDay.get(weekday)?.end_time?.slice(0, 5) || "17:00",
        })));
      })
      .catch(() => {
        if (active) setError("We couldn’t load your weekly availability.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, []);

  const updateDay = (weekday, changes) => {
    setSaved(false);
    setSchedule((current) => current.map((day) => day.weekday === weekday ? { ...day, ...changes } : day));
  };

  const save = async (event) => {
    event.preventDefault();
    setError("");
    setSaved(false);
    const invalidDay = schedule.find((day) => day.enabled && day.start_time >= day.end_time);
    if (invalidDay) {
      setError(`${DAYS[invalidDay.weekday]} end time must be after its start time.`);
      return;
    }

    setBusy(true);
    try {
      await api("/providers/me/availability/", {
        method: "PUT",
        body: schedule.filter((day) => day.enabled).map(({ weekday, start_time, end_time }) => ({
          weekday,
          start_time,
          end_time,
        })),
      });
      setSaved(true);
    } catch (requestError) {
      setError(requestError?.availability?.[0] || requestError?.detail || "We couldn’t save your availability.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="dashboard-panel mb-4" aria-labelledby="provider-availability-heading">
      <h2 id="provider-availability-heading" className="h5 mb-1">Weekly availability</h2>
      <p className="small text-muted mb-3">
        Customers can request appointments during these hours. Before you set a schedule, requests are allowed at any time.
      </p>
      {error && <div className="alert alert-danger py-2" role="alert">{error}</div>}
      {saved && <div className="alert alert-success py-2" role="status">Your availability was saved.</div>}
      {loading ? (
        <p className="text-muted mb-0" role="status">Loading your schedule…</p>
      ) : (
        <form onSubmit={save}>
          <div className="d-grid gap-2">
            {schedule.map((day) => (
              <div className="row g-2 align-items-center" key={day.weekday}>
                <div className="col-4 col-md-3">
                  <label className="form-check-label fw-semibold" htmlFor={`availability-day-${day.weekday}`}>
                    {DAYS[day.weekday]}
                  </label>
                  <input
                    id={`availability-day-${day.weekday}`}
                    className="form-check-input ms-2"
                    type="checkbox"
                    checked={day.enabled}
                    disabled={busy}
                    onChange={(event) => updateDay(day.weekday, { enabled: event.target.checked })}
                  />
                </div>
                <div className="col">
                  <label className="visually-hidden" htmlFor={`availability-start-${day.weekday}`}>
                    {DAYS[day.weekday]} start time
                  </label>
                  <input
                    id={`availability-start-${day.weekday}`}
                    className="form-control form-control-sm"
                    type="time"
                    value={day.start_time}
                    disabled={!day.enabled || busy}
                    onChange={(event) => updateDay(day.weekday, { start_time: event.target.value })}
                    required={day.enabled}
                  />
                </div>
                <div className="col-auto">to</div>
                <div className="col">
                  <label className="visually-hidden" htmlFor={`availability-end-${day.weekday}`}>
                    {DAYS[day.weekday]} end time
                  </label>
                  <input
                    id={`availability-end-${day.weekday}`}
                    className="form-control form-control-sm"
                    type="time"
                    value={day.end_time}
                    disabled={!day.enabled || busy}
                    onChange={(event) => updateDay(day.weekday, { end_time: event.target.value })}
                    required={day.enabled}
                  />
                </div>
              </div>
            ))}
          </div>
          <button type="submit" className="btn btn-sm btn-blue mt-3" disabled={busy}>
            {busy ? "Saving…" : "Save weekly availability"}
          </button>
        </form>
      )}
    </section>
  );
}
