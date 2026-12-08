import { Route, Routes } from "react-router-dom";
import Navbar from "./components/Navbar";
import ProtectedRoute from "./components/ProtectedRoute";
import AdminVerification from "./pages/AdminVerification";
import Dashboard from "./pages/Dashboard";
import Home from "./pages/Home";
import Login from "./pages/Login";
import ProviderDetail from "./pages/ProviderDetail";
import ProviderPortfolio from "./components/ProviderPortfolio";
import ProviderProfile from "./pages/ProviderProfile";
import Providers from "./pages/Providers";
import Register from "./pages/Register";

export default function App() {
  return (
    <>
      <Navbar />
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="/providers" element={<Providers />} />
        <Route path="/providers/:id" element={<ProviderDetail />} />
        <Route path="/dashboard" element={<ProtectedRoute><Dashboard /></ProtectedRoute>} />
        <Route path="/provider/profile" element={<ProtectedRoute roles={["provider"]}><ProviderProfile /></ProtectedRoute>} />
        <Route path="/provider/portfolio" element={<ProtectedRoute roles={["provider"]}><ProviderPortfolio /></ProtectedRoute>} />
        <Route path="/admin/verification" element={<ProtectedRoute roles={["admin"]}><AdminVerification /></ProtectedRoute>} />
      </Routes>
    </>
  );
}
