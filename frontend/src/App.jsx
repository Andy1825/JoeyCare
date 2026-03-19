import React, { useState, useEffect } from "react";
import { Routes, Route, Navigate, useNavigate } from "react-router-dom";
import { logoutATIM, loginATIM } from "./services/atim";
import LoginPage from "./features/auth/LoginPage";
import RegisterPage from "./features/auth/RegisterPage";
import AdminPage from "./features/auth/AdminPage";
import VtkViewer from "./features/viewer/VtkViewer";
import DicomViewer from "./features/viewer/DicomViewer";
import VisorEcografiaDoble from "./features/comparacion/VisorEcografiaDoble";
import AppHeader from "./components/AppHeader";
import Sidebar from "./components/AppSidebar";
import MiPerfil from "./features/profile/ProfilePage";
import ReportHistoryPage from "./features/profile/ReportHistoryPage";
import ReportsPage from "./features/reports/ReportsPage";
import ReportDetailPage from "./features/reports/ReportDetailPage";
import BuscarPacientes from "./features/buscar_paciente/BuscarPacientesPage";
import CargarEcografia from "./features/cargar_ecografia/CargarEcografiaPage";
import DashboardPage from "./features/dashboard/dashBoardPage";
import PacientePage from "./features/paciente/PacientePage";
import CrearPacientePage from "./features/crear_paciente/CrearPacientePage";

import "./App.css";

export default function App() {
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [user, setUser] = useState(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    const storedUser = sessionStorage.getItem("user");
    if (storedUser) {
      try {
        const userData = JSON.parse(storedUser);
        console.log("Parsed user data:", userData);

        if (userData.rol && userData.especialidad && userData.sede && userData.especialidad_descripcion !== undefined && userData.foto_perfil !== undefined) {
          setUser(userData);
          setIsLoggedIn(true);
        } else {
          sessionStorage.removeItem("user");
        }
      } catch (error) {
        console.error("Error parsing user data from sessionStorage:", error);
        sessionStorage.removeItem("user");
      }
    }
  }, []);

  async function handleLogin(form) {
    try {
      const response = await fetch("http://localhost:4000/api/medicos/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: form.username, password: form.password }),
      });

      if (!response.ok) throw new Error("Credenciales inválidas");

      const userData = await response.json();
      setUser(userData);
      setIsLoggedIn(true);
      sessionStorage.setItem("user", JSON.stringify(userData));

      // Auth contra ATIM (no bloquea el login si falla)
      loginATIM().then((r) => {
        if (r.success) console.log("✅ ATIM autenticado");
        else console.warn("⚠️ ATIM no disponible:", r.error);
      });
    } catch (error) {
      alert(error.message || "Error en el inicio de sesión");
    }
  }

  function handleLogout() {
    setUser(null);
    setIsLoggedIn(false);
    sessionStorage.removeItem("user");
    logoutATIM();
    navigate("/");
  }

  if (!isLoggedIn) {
    return (
      <Routes>
        <Route path="/register" element={<RegisterPage />} />
        <Route path="*" element={<LoginPage onSubmit={handleLogin} />} />
      </Routes>
    );
  }

  if (user?.rol_id === 1) {
    return <AdminPage onLogout={handleLogout} />;
  }

  return (
    <Routes>
      <Route path="/comparar-ecografias" element={
        <VisorEcografiaDoble user={user} />
      } />
      <Route path="*" element={
        <>
          <AppHeader user={user} onToggleSidebar={() => setSidebarOpen(!sidebarOpen)} onLogout={handleLogout} />
          <div className="app-container">
            <Sidebar isOpen={sidebarOpen} />
            <div className="main-content">
              <Routes>
                <Route path="/perfil" element={<MiPerfil user={user} />} />
                <Route path="/historial-reportes" element={<ReportHistoryPage user={user} />} />
                <Route path="/reportes" element={<ReportsPage />} />
                <Route path="/reportes/:id" element={<ReportDetailPage />} />
                <Route path="/buscar-pacientes" element={<BuscarPacientes />} />
                <Route path="/crear-paciente" element={<CrearPacientePage />} />
                <Route path="/neonato/:id" element={<PacientePage />} />
                <Route path="/visualizar-ecografias" element={<VtkViewer user={user} />} />
                <Route path="/dicom-test" element={<DicomViewer />} />
                <Route path="/cargar-ecografias" element={<CargarEcografia />} />
                <Route path="/dashboard" element={<DashboardPage />} />
                <Route path="/" element={<Navigate to="/visualizar-ecografias" replace />} />
              </Routes>
            </div>
          </div>
        </>
      } />
    </Routes>
  );
}
