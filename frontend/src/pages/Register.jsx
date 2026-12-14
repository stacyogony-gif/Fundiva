import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../AuthContext";
import { fieldErrors } from "../api";
import Field from "../components/Field";

export default function Register() {
  const { register, login } = useAuth();
  const nav = useNavigate();
  const location = useLocation();
  const [f, setF] = useState(() => ({
    first_name: "",
    last_name: "",
    email: "",
    phone: "",
    password: "",
    role: location.state?.role || "customer",
  }));
  const [errs, setErrs] = useState({});
  const [busy, setBusy] = useState(false);
  const on = (e) => setF({ ...f, [e.target.name]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true); setErrs({});
    try { await register(f); await login(f.email, f.password); nav(location.state?.from || "/dashboard", { replace: true }); }
    catch (e) { setErrs(fieldErrors(e)); }
    finally { setBusy(false); }
  };

  return (
    <div className="container py-5" style={{ maxWidth: 520 }}>
      <div className="card card-auth p-4">
        <h3 className="mb-1">Create your account</h3>
        <p className="text-muted">Join Fundiva as a customer or a service provider.</p>
        <form onSubmit={submit} noValidate>
          <div className="btn-group w-100 mb-3">
            {[["customer", "I need a service"], ["provider", "I offer services"]].map(([v, l]) => (
              <button type="button" key={v} onClick={() => setF({ ...f, role: v })}
                className={`btn ${f.role === v ? "btn-blue" : "btn-outline-secondary"}`}>{l}</button>
            ))}
          </div>
          <div className="row">
            <div className="col-6"><Field label="First name" name="first_name" value={f.first_name} onChange={on} error={errs.first_name} /></div>
            <div className="col-6"><Field label="Last name" name="last_name" value={f.last_name} onChange={on} error={errs.last_name} /></div>
          </div>
          <Field label="Email" type="email" name="email" value={f.email} onChange={on} error={errs.email} />
          <Field label="Phone" name="phone" placeholder="0712345678" value={f.phone} onChange={on} error={errs.phone} />
          <Field label="Password" type="password" name="password" value={f.password} onChange={on} error={errs.password || errs.non_field_errors} />
          <button className="btn btn-blue w-100" disabled={busy}>{busy ? "Creating…" : "Sign up"}</button>
        </form>
        <p className="mt-3 mb-0 text-center">Have an account? <Link to="/login" state={location.state}>Login</Link></p>
      </div>
    </div>
  );
}
