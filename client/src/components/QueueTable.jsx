export default function QueueTable({ queue, getEstimatedWait }) {
  return (
    <div style={styles.wrapper}>
      <h2 style={styles.title}>Queue Status</h2>

      <table style={styles.table}>
        <thead>
          <tr>
            <th style={styles.th}>Token</th>
            <th style={styles.th}>Name</th>
            <th style={styles.th}>Status</th>
            <th style={styles.th}>Estimated Wait</th>
          </tr>
        </thead>

        <tbody>
          {queue.map((p, i) => (
            <tr key={p.token} style={styles.tr}>
              <td style={styles.td}>{p.token}</td>
              <td style={styles.td}>{p.name}</td>
              <td style={styles.td}>{p.status}</td>
              <td style={styles.td}>
                {getEstimatedWait ? getEstimatedWait(i) : i * 10 + 10} min
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const styles = {
  wrapper: {
    marginTop: "20px",
    fontFamily: "Arial, sans-serif",
    color: "#111",
  },

  title: {
    marginBottom: "10px",
    fontSize: "20px",
    fontWeight: "bold",
  },

  table: {
    width: "100%",
    borderCollapse: "collapse",
    background: "#fff",
    border: "1px solid #ddd",
  },

  th: {
    border: "1px solid #ddd",
    padding: "10px",
    textAlign: "left",
    background: "#f5f5f5",
    fontWeight: "bold",
    color: "#000",
  },

  td: {
    border: "1px solid #ddd",
    padding: "10px",
    color: "#111",
  },

  tr: {
    background: "#fff",
  },
};