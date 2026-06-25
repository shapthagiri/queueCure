import { useState } from "react";
import api from "../services/api";

export default function AddPatientForm({ refreshQueue }) {
  const [name, setName] = useState("");

  const addPatient = async () => {
    if (!name.trim()) return;

    try {
      await api.post("/queue/add", {
        name,
        priority: "normal",
      });

      setName("");
      refreshQueue();
    } catch (err) {
      console.error("Add patient error:", err.message);
    }
  };

  return (
    <div>
      <h2>Add Patient</h2>

      <input
        value={name}
        onChange={(e) => setName(e.target.value)}
        placeholder="Patient Name"
      />

      <button onClick={addPatient}>Add Patient</button>
    </div>
  );
}