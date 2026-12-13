import { Link } from "react-router-dom";
import { useAuth } from "../AuthContext";
import NotificationsMenu from "./NotificationsMenu";

export default function Navbar() {
  const { user, logout } = useAuth();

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
            <NotificationsMenu />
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
