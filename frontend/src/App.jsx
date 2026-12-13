import { Route, Routes, useLocation } from "react-router-dom";
import { DashboardWorkspace } from "./components/DashboardSidebar";
import Navbar from "./components/Navbar";
import ProtectedRoute from "./components/ProtectedRoute";
import AdminVerification from "./pages/AdminVerification";
import AdminReports from "./pages/AdminReports";
import AdminBookingIssues from "./pages/AdminBookingIssues";
import Dashboard from "./pages/Dashboard";
import CustomerActivities from "./pages/CustomerActivities";
import Home from "./pages/Home";
import Login from "./pages/Login";
import ProviderDetail from "./pages/ProviderDetail";
import ProviderPortfolio from "./components/ProviderPortfolio";
import ProviderProfile from "./pages/ProviderProfile";
import ProviderWork from "./pages/ProviderWork";
import Providers from "./pages/Providers";
import Register from "./pages/Register";

export default function App() {
  const { pathname } = useLocation();
  const workspacePaths = new Set([
    "/dashboard",
    "/customer/activities",
    "/provider/profile",
    "/provider/portfolio",
    "/admin/verification",
    "/admin/reports",
    "/admin/booking-issues",
    "/providers",
    "/work",
  ]);
  const hasWorkspace = workspacePaths.has(pathname) || /^\/providers\/\d+$/.test(pathname);

  return (
    <>
      {!hasWorkspace && <Navbar />}
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="/providers" element={<DashboardWorkspace><Providers /></DashboardWorkspace>} />
        <Route path="/providers/:id" element={<DashboardWorkspace><ProviderDetail /></DashboardWorkspace>} />
        <Route path="/work" element={<DashboardWorkspace><ProviderWork /></DashboardWorkspace>} />
        <Route path="/dashboard" element={<ProtectedRoute><DashboardWorkspace><Dashboard /></DashboardWorkspace></ProtectedRoute>} />
        <Route path="/customer/activities" element={<ProtectedRoute roles={["customer"]}><DashboardWorkspace><CustomerActivities /></DashboardWorkspace></ProtectedRoute>} />
        <Route path="/provider/profile" element={<ProtectedRoute roles={["provider"]}><DashboardWorkspace><ProviderProfile /></DashboardWorkspace></ProtectedRoute>} />
        <Route path="/provider/portfolio" element={<ProtectedRoute roles={["provider"]}><DashboardWorkspace><ProviderPortfolio /></DashboardWorkspace></ProtectedRoute>} />
        <Route path="/admin/verification" element={<ProtectedRoute roles={["admin"]}><DashboardWorkspace><AdminVerification /></DashboardWorkspace></ProtectedRoute>} />
        <Route path="/admin/reports" element={<ProtectedRoute roles={["admin"]}><DashboardWorkspace><AdminReports /></DashboardWorkspace></ProtectedRoute>} />
        <Route path="/admin/booking-issues" element={<ProtectedRoute roles={["admin"]}><DashboardWorkspace><AdminBookingIssues /></DashboardWorkspace></ProtectedRoute>} />
      </Routes>
    </>
  );
}
