import { useNavigate } from "react-router";
import { StaffNav } from "./StaffNav";

export function HistoryPage() {
  const navigate = useNavigate();

  return (
    <div>
      <StaffNav />
      <h1>Audit History</h1>
      <p>System audit trail of official actions</p>
      <button onClick={() => navigate("/staff")}>Back to Today</button>
    </div>
  );
}