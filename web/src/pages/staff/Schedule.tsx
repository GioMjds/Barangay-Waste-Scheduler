import { useNavigate } from "react-router";
import { StaffNav } from "./StaffNav";

export function SchedulePage() {
  const navigate = useNavigate();

  return (
    <div>
      <StaffNav />
      <h1>Schedule Management</h1>
      <p>Date range preview and bulk exceptions</p>
      <button onClick={() => navigate("/staff")}>Back to Today</button>
    </div>
  );
}