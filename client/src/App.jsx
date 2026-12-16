import { BrowserRouter, Routes, Route, Navigate, useLocation } from "react-router-dom";
import { ThemeProvider } from "./context/ThemeContext.jsx";
import { AuthProvider } from "./context/AuthContext.jsx";
import Navbar from "./components/layout/Navbar.jsx";
import Footer from "./components/layout/Footer.jsx";
import IntroOverlay from "./components/brand/IntroOverlay.jsx";

// Pages
import Home from "./pages/Home.jsx";
import StudentLogin from "./pages/auth/StudentLogin.jsx";
import StudentSignup from "./pages/auth/StudentSignup.jsx";
import CompleteProfile from "./pages/auth/CompleteProfile.jsx";
import ClubLogin from "./pages/auth/ClubLogin.jsx";
import ClubSignup from "./pages/auth/ClubSignup.jsx";
import AdminLogin from "./pages/auth/AdminLogin.jsx";
import ForgotPassword from "./pages/auth/ForgotPassword.jsx";
import ResetPassword from "./pages/auth/ResetPassword.jsx";
import PrivacyPage from "./pages/legal/PrivacyPage.jsx";
import TermsPage from "./pages/legal/TermsPage.jsx";

// Dashboards (Foundation Placeholders for T12)
import StudentDashboard from "./pages/student/StudentDashboard.jsx";
import StudentDayPage from "./pages/student/StudentDayPage.jsx";
import ClubDashboard from "./pages/club/ClubDashboard.jsx";
import ClubEventDetail from "./pages/club/ClubEventDetail.jsx";
import ClubDoorScan from "./pages/club/ClubDoorScan.jsx";
import AdminDashboard from "./pages/admin/AdminDashboard.jsx";
import AdminProctors from "./pages/admin/AdminProctors.jsx";
import AdminCatalog from "./pages/admin/AdminCatalog.jsx";
import ProctorDashboard from "./pages/proctor/ProctorDashboard.jsx";
import ProctorStudentDetail from "./pages/proctor/ProctorStudentDetail.jsx";

// Route Guard
import ProtectedRoute from "./routes/ProtectedRoute.jsx";
import ErrorBoundary from "./components/common/ErrorBoundary.jsx";
import { Activity, CalendarDays, ShieldCheck, Sparkles } from "lucide-react";

function RouteStage({ children }) {
  const { pathname } = useLocation();
  const isAuthPage = /^\/(login|signup|club\/login|club\/signup|admin\/login|forgot-password|reset-password|complete-profile)/.test(pathname);
  return (
    <div key={pathname} className={`cv-route-enter min-w-0 w-full ${isAuthPage ? "mx-auto max-w-7xl px-4 xl:grid xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] xl:items-center xl:gap-8 xl:px-8" : ""}`}>
      {isAuthPage && (
        <aside className="relative hidden min-h-[560px] min-w-0 overflow-hidden rounded-[2rem] border border-blue-200/70 bg-gradient-to-br from-[#12234f] via-[#1d3f96] to-[#2d5bff] p-10 text-white shadow-xl xl:flex xl:flex-col xl:justify-between">
          <div aria-hidden="true" className="absolute -right-24 -top-24 h-80 w-80 rounded-full bg-white/10 blur-2xl" />
          <div className="relative">
            <div className="mb-12 inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-semibold text-blue-50"><Sparkles className="h-4 w-4" />BMSCE campus events</div>
            <p className="mb-3 text-sm font-semibold uppercase tracking-[0.18em] text-blue-200">Find your next campus moment</p>
            <h2 className="max-w-lg text-4xl font-bold leading-tight">One place to discover, join and celebrate.</h2>
            <p className="mt-5 max-w-md text-sm leading-6 text-blue-100">Explore club events, keep your entry ticket ready and build a record of what you learn and contribute.</p>
          </div>
          <div className="relative grid gap-3">
            <div className="flex items-center gap-3 rounded-2xl border border-white/15 bg-white/10 p-4 backdrop-blur"><CalendarDays className="h-5 w-5 text-blue-200" /><div><p className="text-sm font-bold">Events across campus</p><p className="mt-0.5 text-xs text-blue-100">Browse schedules and available seats.</p></div></div>
            <div className="flex items-center gap-3 rounded-2xl border border-white/15 bg-white/10 p-4 backdrop-blur"><Activity className="h-5 w-5 text-blue-200" /><div><p className="text-sm font-bold">Your participation, together</p><p className="mt-0.5 text-xs text-blue-100">Keep registrations, points and certificates in view.</p></div></div>
            <div className="flex items-center gap-3 rounded-2xl border border-white/15 bg-white/10 p-4 backdrop-blur"><ShieldCheck className="h-5 w-5 text-blue-200" /><div><p className="text-sm font-bold">Role-based access</p><p className="mt-0.5 text-xs text-blue-100">Separate spaces for students, club leads and admins.</p></div></div>
          </div>
        </aside>
      )}
      <div className="min-w-0">{children}</div>
    </div>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <BrowserRouter>
        <AuthProvider>
          {/* Once-per-session brand intro */}
          <IntroOverlay />

          <div className="min-h-screen flex flex-col bg-bg text-ink relative overflow-x-clip transition-colors duration-200">
            {/* Ambient Refraction Blobs behind glass cards */}
            <div 
              aria-hidden="true" 
              className="accent-blob top-[-10rem] left-[-10rem] w-[32rem] h-[32rem] bg-accent/20 dark:bg-accent/15" 
            />
            <div 
              aria-hidden="true" 
              className="accent-blob top-[30rem] right-[-12rem] w-[36rem] h-[36rem] bg-indigo-500/15 dark:bg-indigo-500/10" 
            />
            <div 
              aria-hidden="true" 
              className="accent-blob bottom-[-10rem] left-[20%] w-[30rem] h-[30rem] bg-blue-500/15 dark:bg-blue-600/10" 
            />

            {/* Sticky Glass Navbar */}
            <Navbar />

            {/* Main Application Routes */}
            <main className="flex-1 relative z-10">
              <RouteStage>
              <Routes>
                {/* Public Home Page */}
                <Route path="/" element={<Home />} />
                <Route path="/privacy" element={<PrivacyPage />} />
                <Route path="/terms" element={<TermsPage />} />

                {/* 3 Dedicated Auth Doors */}
                <Route path="/login" element={<StudentLogin />} />
                <Route path="/signup" element={<StudentSignup />} />
                <Route
                  path="/complete-profile"
                  element={
                    <ProtectedRoute allowedRoles={["student"]}>
                      <CompleteProfile />
                    </ProtectedRoute>
                  }
                />
                <Route path="/club/login" element={<ClubLogin />} />
                <Route path="/club/signup" element={<ClubSignup />} />
                <Route path="/admin/login" element={<AdminLogin />} />
                <Route
                  path="/forgot-password"
                  element={
                    <ErrorBoundary onReset={() => { window.location.href = "/forgot-password"; }}>
                      <ForgotPassword />
                    </ErrorBoundary>
                  }
                />
                <Route
                  path="/reset-password"
                  element={
                    <ErrorBoundary onReset={() => { window.location.href = "/forgot-password"; }}>
                      <ResetPassword />
                    </ErrorBoundary>
                  }
                />

                {/* Role Protected Dashboards */}
                <Route
                  path="/student"
                  element={
                    <ProtectedRoute allowedRoles={["student"]}>
                      <ErrorBoundary>
                        <StudentDashboard />
                      </ErrorBoundary>
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/student/calendar/:date"
                  element={
                    <ProtectedRoute allowedRoles={["student"]}>
                      <ErrorBoundary>
                        <StudentDayPage />
                      </ErrorBoundary>
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/club"
                  element={
                    <ProtectedRoute allowedRoles={["club_lead"]}>
                      <ErrorBoundary onReset={() => { window.location.href = "/club"; }}>
                        <ClubDashboard />
                      </ErrorBoundary>
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/club/events/:eventId"
                  element={
                    <ProtectedRoute allowedRoles={["club_lead"]}>
                      <ErrorBoundary onReset={() => { window.location.href = "/club"; }}>
                        <ClubEventDetail />
                      </ErrorBoundary>
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/club/events/:eventId/scan"
                  element={
                    <ProtectedRoute allowedRoles={["club_lead"]}>
                      <ErrorBoundary onReset={() => { window.location.href = "/club"; }}>
                        <ClubDoorScan />
                      </ErrorBoundary>
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/admin"
                  element={
                    <ProtectedRoute allowedRoles={["admin"]}>
                      <ErrorBoundary onReset={() => { window.location.href = "/admin"; }}>
                        <AdminDashboard />
                      </ErrorBoundary>
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/admin/proctors"
                  element={
                    <ProtectedRoute allowedRoles={["admin"]}>
                      <ErrorBoundary>
                        <AdminProctors />
                      </ErrorBoundary>
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/admin/catalog"
                  element={
                    <ProtectedRoute allowedRoles={["admin"]}>
                      <ErrorBoundary><AdminCatalog /></ErrorBoundary>
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/proctor"
                  element={
                    <ProtectedRoute allowedRoles={["proctor"]}>
                      <ErrorBoundary>
                        <ProctorDashboard />
                      </ErrorBoundary>
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/proctor/students/:studentId"
                  element={
                    <ProtectedRoute allowedRoles={["proctor"]}>
                      <ErrorBoundary>
                        <ProctorStudentDetail />
                      </ErrorBoundary>
                    </ProtectedRoute>
                  }
                />

                {/* Catch-all redirect to Home */}
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
              </RouteStage>
            </main>

            {/* Global Footer */}
            <Footer />
          </div>
        </AuthProvider>
      </BrowserRouter>
    </ThemeProvider>
  );
}
