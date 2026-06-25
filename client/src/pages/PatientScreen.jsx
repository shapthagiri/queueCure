import { useEffect, useState } from "react";
import api from "../services/api";
import socket from "../services/socket";

function PatientScreen() {
  const [data, setData] = useState({
    queue: [],
    currentToken: null,
    avg: 10,
  });

  const loadData = async () => {
    try {
      const res = await api.get("/queue");
      const d = res.data;

      setData({
        queue: d.queue || [],
        currentToken: d.currentToken,
        avg: d.avgConsultationTime || 10,
      });
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    loadData();

    socket.on("queue-updated", (d) => {
      setData({
        queue: d.queue || [],
        currentToken: d.currentToken,
        avg: d.avgConsultationTime || 10,
      });
    });

    return () => {
      socket.off("queue-updated");
    };
  }, []);

  const tokensAhead =
    data.queue.findIndex((p) => p.token === data.currentToken) === -1
      ? data.queue.length
      : data.queue.findIndex((p) => p.token === data.currentToken);

  const estimatedWait = tokensAhead * data.avg;

  const next5 = data.queue.slice(0, 5);

  return (
    <div style={styles.container}>
      <h1 style={styles.title}>🏥 Patient Waiting Room</h1>

      <div style={styles.card}>
        <h2>NOW SERVING</h2>
        <div style={styles.token}>
          {data.currentToken || "—"}
        </div>
      </div>

      <div style={styles.grid}>
        <div style={styles.box}>
          <h3>Tokens Ahead</h3>
          <p>{tokensAhead}</p>
        </div>

        <div style={styles.box}>
          <h3>Estimated Wait</h3>
          <p>{estimatedWait} min</p>
        </div>
      </div>

      <div style={styles.card}>
        <h3>Upcoming Tokens</h3>
        <div style={styles.row}>
          {next5.map((p) => (
            <div key={p.token} style={styles.badge}>
              {p.token}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

const styles = {
  container: {
    padding: "30px",
    background: "#0B1020",
    color: "white",
    minHeight: "100vh",
    fontFamily: "Arial",
  },
  title: {
    textAlign: "center",
    marginBottom: "20px",
  },
  card: {
    background: "#111827",
    padding: "20px",
    borderRadius: "12px",
    marginBottom: "20px",
    textAlign: "center",
  },
  token: {
    fontSize: "80px",
    fontWeight: "bold",
    color: "#14B8A6",
    textShadow: "0 0 20px #14B8A6",
  },
  grid: {
    display: "flex",
    justifyContent: "space-around",
    marginBottom: "20px",
  },
  box: {
    background: "#1E293B",
    padding: "20px",
    borderRadius: "10px",
    width: "45%",
    textAlign: "center",
  },
  row: {
    display: "flex",
    justifyContent: "center",
    gap: "10px",
    marginTop: "10px",
  },
  badge: {
    padding: "10px",
    background: "#14B8A6",
    borderRadius: "8px",
    color: "black",
    fontWeight: "bold",
  },
};

export default PatientScreen;