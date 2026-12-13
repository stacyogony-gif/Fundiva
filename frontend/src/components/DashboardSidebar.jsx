import { Link, NavLink } from "react-router-dom";
import { useAuth } from "../AuthContext";
import NotificationsMenu from "./NotificationsMenu";

const LINKS = {
  customer: [
    { to: "/dashboard", label: "Overview", end: true },
    { to: "/customer/activities", label: "Bookings & activity" },
    { to: "/providers", label: "Find a fundi" },
    { to: "/work", label: "Explore work" },
  ],
  provider: [
    { to: "/dashboard", label: "Overview", end: true },
    { to: "/provider/profile", label: "My profile" },
    { to: "/provider/portfolio", label: "My portfolio" },
    { to: "/dashboard#provider-availability-heading", label: "Availability" },
    { to: "/dashboard#provider-bookings-heading", label: "Booking requests" },
    { to: "/providers", label: "Find a fundi" },
    { to: "/work", label: "Explore work" },
  ],
  admin: [
    { to: "/dashboard", label: "Overview", end: true },
    { to: "/admin/verification", label: "Provider verification" },
    { to: "/admin/reports", label: "Customer reports" },
    { to: "/admin/booking-issues", label: "Booking issues" },
    { to: "/providers", label: "Find a fundi" },
    { to: "/work", label: "Explore work" },
  ],
  guest: [
    { to: "/providers", label: "Find a fundi" },
    { to: "/work", label: "Explore work" },
  ],
};

export default function DashboardSidebar() {
  const { user, logout } = useAuth();
  const links = LINKS[user?.role] || LINKS.guest;

  return (
    <aside className="dashboard-sidebar">
      <Link to="/" className="dashboard-sidebar-brand">Fundi<span>va</span></Link>
      <p className="dashboard-sidebar-label mb-2">{user ? "WORKSPACE" : "EXPLORE"}</p>
      <nav className="dashboard-sidebar-nav" aria-label="Dashboard">
        {links.map(({ to, label, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) => `dashboard-sidebar-link${isActive && !to.includes("#") ? " is-active" : ""}`}
          >
            {label}
          </NavLink>
        ))}
      </nav>
      <div className="dashboard-sidebar-actions">
        {user ? (
          <>
            <NotificationsMenu workspace />
            <button type="button" className="btn btn-sm btn-outline-danger w-100" onClick={logout}>Logout</button>
          </>
        ) : (
          <>
            <Link to="/login" className="btn btn-sm btn-outline-light">Log in</Link>
            <Link to="/register" className="btn btn-sm btn-blue">Sign up</Link>
          </>
        )}
      </div>
    </aside>
  );
}

export function DashboardWorkspace({ children }) {
  return (
    <div className="dashboard-layout">
      <DashboardSidebar />
      <div className="dashboard-content dashboard">{children}</div>
    </div>
  );
}
