export function MetricBar({ label, value }: { label: string; value: number }) {
  return (
    <div className="metric-row">
      <div className="metric-label"><span>{label}</span><b>{value}%</b></div>
      <div className="metric-track"><span style={{ width: `${value}%` }} /></div>
    </div>
  );
}
