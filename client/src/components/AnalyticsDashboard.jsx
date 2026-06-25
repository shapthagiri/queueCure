import { useEffect, useState } from "react";
import api from "../services/api";
import socket from "../services/socket";

export default function AnalyticsDashboard() {
  const [data, setData] = useState({
    served: 0,
    queueLength: 0,
    avgWait: 0,
    score: 100,
    insight: "System stable",
  });

  const calculate = (queue) => {
    const served = queue.filter((p) => p.status === "completed").length;
    const waiting = queue.filter((p) => p.status === "waiting");

    const avgWait =
      waiting.length > 0 ? waiting.length * 10 : 0;

    const queueLength = queue.length;

    // Smart scoring logic (IMPORTANT FOR HACKATHON)
    let score = 100;

    if (queueLength > 10) score -= 20;
    if (queueLength > 20) score -= 40;
    if (avgWait > 30) score -= 20;
    if (served > 20) score += 10;

    let insight = "System running smoothly";

    if (queueLength > 15) {
      insight = "High load detected — consider increasing efficiency";
    } else if (queueLength > 25) {
      insight = "Critical queue congestion!";
    } else if (avgWait > 20) {
      insight = "Waiting time increasing";
    }

    return {
      served,
      queueLength,
      avgWait,
      score: Math.max(0, Math.min(100, score)),
      insight,
    };
  };

  const load = async () => {
    const res = await api.get("/queue");
    const queue = res.data.queue || [];

    setData(calculate(queue));
  };

  useEffect(() => {
    load();

    socket.on("queue-updated", (res) => {
      const queue = res.queue || [];
      setData(calculate(queue));
    });

    return () => socket.off("queue-updated");
  }, []);

  return (
    <div style={styles.container}>
      <h2>📊 Live Analytics Dashboard</h2>

      <div style={styles.grid}>
        <div style={styles.card}>
          <h3>Patients Served</h3>
          <p>{data.served}</p>
        </div>

        <div style={styles.card}>
          <h3>Queue Length</h3>
          <p>{data.queueLength}</p>
        </div>

        <div style={styles.card}>
          <h3>Avg Wait Time</h3>
          <p>{data.avgWait} min</p>
        </div>

        <div style={styles.card}>
          <h3>Performance Score</h3>
          <p>{data.score}/100</p>
        </div>
      </div>

      <div style={styles.insight}>
        🧠 {data.insight}
      </div>
    </div>
  );
}

const styles = {
  container: {
    marginTop: "30px",
    padding: "20px",
    background: "#0B1020",
    color: "white",
    borderRadius: "12px",
  },
  grid: {
    display: "grid",
    gridTemplateColumns: "repeat(4, 1fr)",
    gap: "10px",
    marginTop: "15px",
  },
  card: {
    background: "#111827",
    padding: "15px",
    borderRadius: "10px",
    textAlign: "center",
  },
  insight: {
    marginTop: "20px",
    padding: "15px",
    background: "#1E293B",
    borderRadius: "10px",
    textAlign: "center",
    fontWeight: "bold",
  },
};