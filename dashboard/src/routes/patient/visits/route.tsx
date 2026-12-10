import { Outlet, createFileRoute } from "@tanstack/react-router"

export const Route = createFileRoute("/patient/visits")({
  component: VisitsLayout,
})

function VisitsLayout() {
  return <Outlet />
}
