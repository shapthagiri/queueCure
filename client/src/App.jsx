import { useEffect, useState } from "react";
import api from "./services/api";

import AddPatientForm from "./components/AddPatientForm";
import QueueTable from "./components/QueueTable";

function App() {
  const [queue, setQueue] = useState([]);
  const [status, setStatus] = useState("Loading...");
  const [doctorStatus, setDoctorStatus] = useState("available");

  const loadQueue = async () => {
    try {
      const res = await api.get("/queue");

      const data = res.data;
      const patients = data.queue || [];

      setQueue(patients);
      setDoctorStatus(data.doctorStatus || "available");

      setStatus("🟢 Live System Connected");
    } catch (err) {
      setStatus("🔴 Connection Failed");
      console.error(err);
    }
  };

  const callNext = async () => {
    try {
      await api.post("/queue/next");
      loadQueue();
    } catch (err) {
      console.error("Call Next Error:", err.message);
    }
  };

  useEffect(() => {
    loadQueue();
  }, []);

  return (
    <div style={styles.container}>
      {/* HEADER */}
      <div style={styles.header}>
        <h1 style={styles.title}>🏥 QueueCure 2026</h1>
        <p style={styles.subTitle}>{status}</p>
      </div>

      {/* DASHBOARD CARDS */}
      <div style={styles.cardRow}>
        <div style={styles.card}>
          <h3>Current Token</h3>
          <p style={styles.bigText}>
            {queue.find((p) => p.status === "in-progress")?.token || "None"}
          </p>
        </div>

        <div style={styles.card}>
          <h3>Queue Length</h3>
          <p style={styles.bigText}>{queue.length}</p>
        </div>

        <div style={styles.card}>
          <h3>Doctor Status</h3>
          <p style={styles.status}>{doctorStatus}</p>
        </div>
      </div>

      {/* ACTION PANEL */}
      <div style={styles.actionBox}>
        <AddPatientForm refreshQueue={loadQueue} />

        <button onClick={callNext} style={styles.callBtn}>
          📞 Call Next Token
        </button>
      </div>

      {/* QUEUE TABLE */}
      <div style={styles.tableBox}>
        <QueueTable queue={queue} />
      </div>
    </div>
  );
}

const styles = {
  container: {
    minHeight: "100vh",
    padding: "20px",
    background: "linear-gradient(135deg, #0B1020, #111827, #1E293B)",
    color: "white",
    fontFamily: "Arial",
  },

  header: {
    textAlign: "center",
    marginBottom: "20px",
  },

  title: {
    fontSize: "32px",
    fontWeight: "bold",
  },

  subTitle: {
    opacity: 0.8,
  },

  cardRow: {
    display: "flex",
    gap: "15px",
    justifyContent: "center",
    marginBottom: "20px",
    flexWrap: "wrap",
  },

  card: {
    background: "rgba(255,255,255,0.08)",
    padding: "20px",
    borderRadius: "12px",
    minWidth: "180px",
    textAlign: "center",
    backdropFilter: "blur(10px)",
    boxShadow: "0 10px 30px rgba(0,0,0,0.3)",
  },

  bigText: {
    fontSize: "28px",
    fontWeight: "bold",
    marginTop: "10px",
  },

  status: {
    color: "#22C55E",
    fontWeight: "bold",
    marginTop: "10px",
  },

  actionBox: {
    display: "flex",
    justifyContent: "space-between",
    gap: "20px",
    alignItems: "center",
    marginBottom: "20px",
    flexWrap: "wrap",
  },

  callBtn: {
    padding: "12px 18px",
    background: "#EF4444",
    border: "none",
    borderRadius: "10px",
    color: "white",
    fontWeight: "bold",
    cursor: "pointer",
    boxShadow: "0 5px 15px rgba(0,0,0,0.3)",
  },

  tableBox: {
    background: "rgba(255,255,255,0.05)",
    padding: "10px",
    borderRadius: "12px",
    backdropFilter: "blur(10px)",
  },
};

export default App;