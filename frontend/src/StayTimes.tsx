export default function StayTimes({ check_in_time, check_out_time, timezone }: { check_in_time?: string | null; check_out_time?: string | null; timezone?: string }) {
  return <p>{check_in_time && check_out_time ? <>Check-in from {check_in_time} · Check-out by {check_out_time} ({timezone ?? "Europe/Paris"})</> : "Check-in and check-out times are not specified. Arrange with the host."}</p>;
}
