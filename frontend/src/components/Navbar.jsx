import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../AuthContext";
import { api } from "../api";

export default function Navbar() {
  const { user, logout } = useAuth();
  const [notifications, setNotifications] = useState([]);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [notificationsLoading, setNotificationsLoading] = useState(false);
  const [notificationsError, setNotificationsError] = useState("");

  const loadNotifications = useCallback(async () => {
    if (!user) return;
    setNotificationsLoading(true);
    setNotificationsError("");
    try {
      setNotifications(await api("/providers/notifications/"));
    } catch {
      setNotificationsError("Notifications couldn’t be loaded.");
    } finally {
      setNotificationsLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (user) {
      loadNotifications();
    } else {
      setNotifications([]);
      setNotificationsOpen(false);
    }
  }, [user, loadNotifications]);

  const toggleNotifications = () => {
    if (!notificationsOpen) loadNotifications();
    setNotificationsOpen((open) => !open);
  };

  const markNotificationRead = async (notification) => {
    if (notification.is_read) return;
    try {
      const updated = await api(`/providers/notifications/${notification.id}/read/`, { method: "POST" });
      setNotifications((current) => current.map((item) => item.id === updated.id ? updated : item));
    } catch {
      setNotificationsError("This notification couldn’t be marked as read.");
    }
  };

  const unreadCount = notifications.filter((notification) => !notification.is_read).length;

  return (
    <nav className="navbar navbar-expand navbar-fundiva px-3">
      <Link to="/" className="navbar-brand brand">Fundi<span>va</span></Link>
      <Link to="/providers" className="nav-link text-white-50 ms-3">Find a Fundi</Link>
      {user?.role === "provider" && (
        <Link to="/provider/portfolio" className="nav-link text-white-50 ms-2">My portfolio</Link>
      )}
      <div className="ms-auto d-flex gap-2 align-items-center">
        {user ? (
          <>
            <span className="text-white-50 d-none d-sm-inline">{user.first_name}</span>
            <div className="position-relative">
              <button
                type="button"
                className="btn btn-sm btn-outline-light"
                aria-expanded={notificationsOpen}
                onClick={toggleNotifications}
              >
                Notifications
                {unreadCount > 0 && <span className="badge text-bg-danger ms-1">{unreadCount}</span>}
              </button>
              {notificationsOpen && (
                <section className="position-absolute end-0 mt-2 bg-white rounded-3 shadow p-2 text-dark"
                  style={{ width: "min(360px, 85vw)", zIndex: 1050 }} aria-label="Notifications">
                  <div className="d-flex justify-content-between align-items-center px-2 py-1">
                    <strong>Notifications</strong>
                    <Link to="/dashboard" className="small" onClick={() => setNotificationsOpen(false)}>Dashboard</Link>
                  </div>
                  {notificationsError && <p className="alert alert-danger small py-2 mb-2" role="alert">{notificationsError}</p>}
                  {notificationsLoading ? (
                    <p className="small text-muted px-2 mb-2" role="status">Loading…</p>
                  ) : notifications.length === 0 ? (
                    <p className="small text-muted px-2 mb-2">You’re all caught up.</p>
                  ) : (
                    <div className="d-grid gap-1" style={{ maxHeight: 320, overflowY: "auto" }}>
                      {notifications.map((notification) => (
                        <button
                          type="button"
                          key={notification.id}
                          className={`btn btn-sm text-start ${notification.is_read ? "btn-light" : "btn-primary-subtle"}`}
                          onClick={() => markNotificationRead(notification)}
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
            <Link to="/dashboard" className="btn btn-sm btn-outline-light">Dashboard</Link>
            <button className="btn btn-sm btn-blue" onClick={logout}>Logout</button>
          </>
        ) : (
          <>
            <Link to="/login" className="btn btn-sm btn-outline-light">Login</Link>
            <Link to="/register" className="btn btn-sm btn-blue">Sign up</Link>
          </>
        )}
      </div>
    </nav>
  );
}
