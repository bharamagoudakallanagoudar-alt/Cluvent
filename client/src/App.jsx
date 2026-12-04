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

// Dashboards (Foundation Placeholders for T12)
import StudentDashboard from "./pages/student/StudentDashboard.jsx";
import StudentDayPage from "./pages/student/StudentDayPage.jsx";
import ClubDashboard from "./pages/club/ClubDashboard.jsx";
import ClubEventDetail from "./pages/club/ClubEventDetail.jsx";
import ClubDoorScan from "./pages/club/ClubDoorScan.jsx";
import AdminDashboard from "./pages/admin/AdminDashboard.jsx";
import AdminProctors from "./pages/admin/AdminProctors.jsx";
import ProctorDashboard from "./pages/proctor/ProctorDashboard.jsx";
import ProctorStudentDetail from "./pages/proctor/ProctorStudentDetail.jsx";

// Route Guard
import ProtectedRoute from "./routes/ProtectedRoute.jsx";
import ErrorBoundary from "./components/common/ErrorBoundary.jsx";

function RouteStage({ children }) {
  const { pathname } = useLocation();
  return (
    <div key={pathname} className="cv-route-enter">
      {children}
    </div>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <BrowserRouter>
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
        </BrowserRouter>
      </AuthProvider>
    </ThemeProvider>
  );
}
