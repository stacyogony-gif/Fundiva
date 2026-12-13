import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../AuthContext";
import { api } from "../api";

export default function NotificationsMenu({ workspace = false }) {
  const { user } = useAuth();
  const [notifications, setNotifications] = useState([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const loadNotifications = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError("");
    try {
      setNotifications(await api("/providers/notifications/"));
    } catch {
      setError("Notifications couldn’t be loaded.");
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (user) {
      loadNotifications();
    } else {
      setNotifications([]);
      setOpen(false);
    }
  }, [user, loadNotifications]);

  const markRead = async (notification) => {
    if (notification.is_read) return;
    try {
      const updated = await api(`/providers/notifications/${notification.id}/read/`, { method: "POST" });
      setNotifications((current) => current.map((item) => item.id === updated.id ? updated : item));
    } catch {
      setError("This notification couldn’t be marked as read.");
    }
  };

  const unreadCount = notifications.filter((notification) => !notification.is_read).length;
  const buttonClass = workspace
    ? "btn btn-sm btn-outline-secondary w-100 text-start"
    : "btn btn-sm btn-outline-light";
  const alignment = workspace ? "start-0" : "end-0";
  const menuPlacement = workspace ? "notification-menu-workspace" : "notification-menu-navbar";

  return (
    <div className="position-relative">
      <button
        type="button"
        className={buttonClass}
        aria-expanded={open}
        onClick={() => {
          if (!open) loadNotifications();
          setOpen((current) => !current);
        }}
      >
        Notifications
        {unreadCount > 0 && <span className="badge text-bg-danger ms-1">{unreadCount}</span>}
      </button>
      {open && (
        <section
          className={`notification-menu position-absolute ${alignment} ${menuPlacement} bg-white rounded-3 shadow p-2 text-dark`}
          aria-label="Notifications"
        >
          <div className="d-flex justify-content-between align-items-center px-2 py-1">
            <strong>Notifications</strong>
            <Link to="/dashboard" className="small" onClick={() => setOpen(false)}>Dashboard</Link>
          </div>
          {error && <p className="alert alert-danger small py-2 mb-2" role="alert">{error}</p>}
          {loading ? (
            <p className="small text-muted px-2 mb-2" role="status">Loading…</p>
          ) : notifications.length === 0 ? (
            <p className="small text-muted px-2 mb-2">You’re all caught up.</p>
          ) : (
            <div
              className={`notification-menu-list d-grid gap-1${workspace ? " notification-menu-list-workspace" : ""}`}
            >
              {notifications.map((notification) => (
                <button
                  type="button"
                  key={notification.id}
                  className={`btn btn-sm text-start ${notification.is_read ? "btn-light" : "btn-primary-subtle"}`}
                  onClick={() => markRead(notification)}
                >
                  <span className="d-block fw-semibold">{notification.title}</span>
                  <span className="d-block text-wrap">{notification.message}</span>
                  {!notification.is_read && <span className="small fw-semibold">New</span>}
                </button>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
