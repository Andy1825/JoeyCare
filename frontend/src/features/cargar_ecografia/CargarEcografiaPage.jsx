// src/features/viewer/CargarEcografiaPage.jsx
import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { uploadDicomEncrypted, pingATIM, isATIMAuthenticated, loginATIM } from "../../services/atim";
import "./CargarEcografia.css";

const CargarEcografiaPage = () => {
  const [searchParams] = useSearchParams();
  const [pacientes, setPacientes] = useState([]);
  const [file, setFile] = useState(null);
  const [query, setQuery] = useState("");
  const [patient, setPatient] = useState(null);
  const [openList, setOpenList] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [user, setUser] = useState(null);
  const [atimAvailable, setAtimAvailable] = useState(false);
  const [syncToAtim, setSyncToAtim] = useState(true);
  const [uploadStatus, setUploadStatus] = useState(""); // "joeycare" | "atim" | ""
  const listRef = useRef(null);

  // Tipos permitidos
  const allowedTypes = [".png", ".jpg", ".jpeg", ".dcm", ".dicom"];

  // Cargar user del sessionStorage
  useEffect(() => {
    const storedUser = sessionStorage.getItem("user");
    if (storedUser) {
      try {
        const userData = JSON.parse(storedUser);
        setUser(userData);
      } catch (error) {
        console.error("Error parsing user data:", error);
      }
    }
  }, []);

  // Verificar disponibilidad de ATIM y autenticarse
  useEffect(() => {
    (async () => {
      try {
        const isUp = await pingATIM();
        setAtimAvailable(isUp);
        if (isUp && !isATIMAuthenticated()) {
          await loginATIM();
        }
      } catch (err) {
        console.warn("ATIM no disponible:", err.message);
        setAtimAvailable(false);
      }
    })();
  }, []);

  // Cargar neonatos y verificar parámetro de paciente
  useEffect(() => {
    const cargarNeonatos = async () => {
      try {
        setLoading(true);
        setError(null);
        const response = await fetch("http://localhost:4000/api/neonatos");
        if (!response.ok) throw new Error(`Error del servidor: ${response.status}`);
        const data = await response.json();
        setPacientes(data || []);

        // Verificar si hay un parámetro de paciente en la URL
        const patientId = searchParams.get('patient');
        if (patientId && data) {
          const selectedPatient = data.find(p => p.id.toString() === patientId);
          if (selectedPatient) {
            setPatient(selectedPatient);
            setQuery(`${selectedPatient.documento} — ${selectedPatient.nombre} ${selectedPatient.apellido}`);
          }
        }
      } catch (err) {
        console.error("Error cargando neonatos:", err);
        setError("No se pudieron cargar los neonatos. Usando datos de prueba.");
        setPacientes([
          { id: "123", nombre: "Bebé García" },
          { id: "456", nombre: "Bebé Rodríguez" },
          { id: "789", nombre: "Bebé López" },
          { id: "012", nombre: "Bebé Martínez" },
          { id: "345", nombre: "Bebé González" },
        ]);
      } finally {
        setLoading(false);
      }
    };
    cargarNeonatos();
  }, [searchParams]);

  // Filtrar pacientes
  const suggestions = useMemo(() => {
    if (!query.trim()) return [];
    const q = query.toLowerCase();
    return pacientes.filter(
      (p) => p.documento.toString().includes(q) || p.nombre.toLowerCase().includes(q) || p.apellido.toLowerCase().includes(q)
    ).slice(0, 6);
  }, [query, pacientes]);

  // Click fuera
  useEffect(() => {
    function handleClickOutside(e) {
      if (listRef.current && !listRef.current.contains(e.target)) setOpenList(false);
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Validar tipo de archivo
  const handleChangeFile = (e) => {
    const selected = e.target.files[0];
    if (!selected) return setFile(null);

    const ext = selected.name.split(".").pop().toLowerCase();
    if (!allowedTypes.includes("." + ext)) {
      alert(`Tipo de archivo no permitido. Usa: ${allowedTypes.join(", ")}`);
      e.target.value = null;
      return setFile(null);
    }

    setFile(selected);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!patient) return alert("Selecciona primero un neonato");
    if (!file) return alert("Por favor selecciona un archivo válido");
    if (!user) return alert("Usuario no autenticado");

    try {
      setIsSubmitting(true);

      // ── 1. Subir a JoeyCare (backend local) ──
      setUploadStatus("joeycare");
      const formData = new FormData();
      formData.append("imagen", file);
      formData.append("uploader_medico_id", user.id.toString());

      const response = await fetch(
        `http://localhost:4000/api/ecografias/${patient.id}`,
        { method: "POST", body: formData }
      );

      if (!response.ok) {
        const contentType = response.headers.get("content-type");
        let errorMessage = "Error al subir ecografía";
        if (contentType && contentType.includes("application/json")) {
          const errorData = await response.json();
          errorMessage = errorData.message || errorMessage;
        } else {
          const errorText = await response.text();
          console.error("Respuesta del servidor:", errorText);
          errorMessage = `Error ${response.status}: ${response.statusText}`;
        }
        throw new Error(errorMessage);
      }

      // ── 2. Sincronizar a ATIM con cifrado AES-256 doble capa ──
      let atimSynced = false;
      let atimSyncError = "";
      let atimIsUpNow = atimAvailable;

      if (syncToAtim) {
        atimIsUpNow = await pingATIM();
        setAtimAvailable(atimIsUpNow);
      }

      if (syncToAtim && atimIsUpNow) {
        try {
          setUploadStatus("atim");
          // El archivo se cifra con AES-256-CBC en el navegador antes de enviarse
          // y viaja dentro de un túnel TLS → doble capa de cifrado
          await uploadDicomEncrypted(file);
          atimSynced = true;
        } catch (atimErr) {
          console.error("Error sincronizando con ATIM:", atimErr);
          atimSyncError = atimErr?.message || "Error desconocido";
          // No bloqueamos: la ecografía ya se guardó en JoeyCare
        }
      }

      const atimMsg = syncToAtim
        ? atimSynced
          ? " | Sincronizado con ATIM ✅"
          : atimIsUpNow
            ? ` | Error al sincronizar con ATIM: ${atimSyncError} ⚠️`
            : " | ATIM no disponible (se sincronizará después) ⚠️"
        : "";

      alert(
        `Ecografía subida correctamente para ${patient.nombre} ${patient.apellido}${atimMsg}`
      );
      setFile(null);
      setPatient(null);
      setQuery("");
    } catch (err) {
      console.error("Error al subir:", err);
      alert(err.message || "Error al subir ecografía");
    } finally {
      setIsSubmitting(false);
      setUploadStatus("");
    }
  };

  const handlePick = (p) => {
    setPatient(p);
    setQuery(`${p.documento} — ${p.nombre} ${p.apellido}`);
    setOpenList(false);
  };

  const resetPatient = () => {
    setPatient(null);
    setQuery("");
  };

  if (loading) {
    return (
      <div className="cargar-page">
        <div className="cargar-card">
          <div className="loading">Cargando pacientes...</div>
        </div>
      </div>
    );
  }

  return (
    <div className="page-container">
      {/* Header del Cargar Ecografías */}
      <header className="cargar-header">
        <div className="cargar-title">
          <h1>📁 Cargar Ecografías</h1>
        </div>
      </header>

      <div className="cargar-card">

        {error && (
          <div className="error-message">
            {error}
          </div>
        )}

        <div className="campo">
          <label className="cargar-label">Neonato</label>
          <div className="patient-picker" ref={listRef}>
            <input
              className="cargar-input"
              placeholder="Buscar por documento o nombre"
              value={query}
              onChange={(e) => { 
                setQuery(e.target.value); 
                setPatient(null); 
                setOpenList(true); 
              }}
              onFocus={() => setOpenList(true)}
              disabled={!!patient} 
            />
            {patient && (
              <button type="button" className="mini-btn" onClick={resetPatient} title="Cambiar paciente">
                Cambiar
              </button>
            )}

            {openList && suggestions.length > 0 && !patient && (
              <ul className="patient-list">
                {suggestions.map((p) => (
                  <li key={p.id} className="patient-item" onClick={() => handlePick(p)}>
                    <span className="patient-id">{p.documento}</span>
                    <span className="patient-name">{p.nombre} {p.apellido}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
          {!patient && (
            <div className="cargar-hint">
              Selecciona un neonato para habilitar la carga.
              {pacientes.length === 0 && " (No hay neonatos disponibles)"}
            </div>
          )}
          {patient && (
            <div className="pill-ok">
              Neonato seleccionado: <strong>{patient.documento}</strong> — {patient.nombre} {patient.apellido}
            </div>
          )}
        </div>

        <form onSubmit={handleSubmit}>
          <label className="cargar-label">Archivo (.png, .jpg, .jpeg, .dcm, .dicom)</label>
          <input
            className="cargar-input"
            type="file"
            accept=".png,.jpg,.jpeg,.dcm,.dicom"
            onChange={handleChangeFile}
            disabled={!patient}
          />
          <div className="cargar-hint">Tamaño recomendado &lt; 10 MB.</div>

          {/* ── Toggle de sincronización ATIM ── */}
          <div className="atim-sync-toggle" style={{ margin: "12px 0", display: "flex", alignItems: "center", gap: 10 }}>
            <label style={{ display: "flex", alignItems: "center", gap: 6, cursor: "pointer" }}>
              <input
                type="checkbox"
                checked={syncToAtim}
                onChange={(e) => setSyncToAtim(e.target.checked)}
              />
              Sincronizar con ATIM (cifrado AES-256 doble capa)
            </label>
            <span
              style={{
                display: "inline-block",
                width: 10,
                height: 10,
                borderRadius: "50%",
                background: atimAvailable ? "#22c55e" : "#ef4444",
              }}
              title={atimAvailable ? "ATIM conectado" : "ATIM no disponible"}
            />
          </div>

          {/* ── Indicador de progreso ── */}
          {isSubmitting && uploadStatus && (
            <div className="upload-progress" style={{ margin: "8px 0", padding: "8px 12px", borderRadius: 8, background: "#f0f9ff", color: "#1e40af", fontSize: 14 }}>
              {uploadStatus === "joeycare" && "⏳ Subiendo a JoeyCare..."}
              {uploadStatus === "atim" && "🔐 Cifrando y sincronizando con ATIM..."}
            </div>
          )}

          <button
            type="submit"
            className="cargar-btn"
            disabled={!patient || !file || isSubmitting}
          >
            {isSubmitting ? "Subiendo..." : "Subir"}
          </button>
        </form>

        {file && <div className="cargar-filename">Seleccionado: {file.name}</div>}
      </div>
    </div>
  );
};

export default CargarEcografiaPage;