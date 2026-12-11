import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../AuthContext";
import Field from "../components/Field";

export default function Login() {
  const { login } = useAuth();
  const nav = useNavigate();
  const location = useLocation();
  const [f, setF] = useState({ email: "", password: "" });
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const on = (e) => setF({ ...f, [e.target.name]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true); setErr("");
    try { await login(f.email, f.password); nav(location.state?.from || "/dashboard", { replace: true }); }
    catch { setErr("Invalid email or password."); }
    finally { setBusy(false); }
  };

  return (
    <div className="container py-5" style={{ maxWidth: 440 }}>
      <div className="card card-auth p-4">
        <h3 className="mb-1">Welcome back</h3>
        <p className="text-muted">Log in to your Fundiva account.</p>
        {err && <div className="alert alert-danger py-2">{err}</div>}
        <form onSubmit={submit} noValidate>
          <Field label="Email" type="email" name="email" value={f.email} onChange={on} required />
          <Field label="Password" type="password" name="password" value={f.password} onChange={on} required />
          <button className="btn btn-blue w-100" disabled={busy}>{busy ? "Signing in…" : "Login"}</button>
        </form>
        <p className="mt-3 mb-0 text-center">No account? <Link to="/register" state={location.state}>Sign up</Link></p>
      </div>
    </div>
  );
}
