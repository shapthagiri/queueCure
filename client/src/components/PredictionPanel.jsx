import { useEffect, useState } from "react";
import api from "../services/api";
import socket from "../services/socket";

export default function PredictionPanel() {
  const [predictions, setPredictions] = useState([]);

  const load = async () => {
    const res = await api.get("/prediction");
    setPredictions(res.data.predictions || []);
  };

  useEffect(() => {
    load();

    socket.on("queue-updated", load);

    return () => socket.off("queue-updated");
  }, []);

  return (
    <div style={{ marginTop: "20px" }}>
      <h2>🧠 Smart Predictions</h2>

      <table border="1" width="100%">
        <thead>
          <tr>
            <th>Token</th>
            <th>Position</th>
            <th>Wait Time</th>
            <th>Status</th>
          </tr>
        </thead>

        <tbody>
          {predictions.map((p) => (
            <tr key={p.token}>
              <td>{p.token}</td>
              <td>{p.position}</td>
              <td>{p.estimatedWait} min</td>
              <td>{p.message}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}