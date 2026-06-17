import { redirect } from "next/navigation";

// The review step is now part of the combined report workspace at /prepare
// (prepare inputs + generated report on one scrolling page). Keep this route
// as a redirect so existing links (dashboard, property hub, pickers) still work.
export default async function ReviewPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  redirect(`/audits/${id}/prepare`);
}
