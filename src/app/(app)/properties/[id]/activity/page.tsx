import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { requireUser } from "@/lib/supabase/server";
import { fetchActivity } from "@/lib/activity";
import ActivityFeed from "@/components/ActivityFeed";

export default async function PropertyActivityPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { supabase, user } = await requireUser();
  if (!user) redirect("/login");

  const { data: property } = await supabase
    .from("properties")
    .select("id, name")
    .eq("id", id)
    .single();
  if (!property) notFound();

  const entries = await fetchActivity(supabase, id);

  return (
    <div>
      <Link
        href={`/properties/${id}`}
        className="text-sm font-semibold text-etch-mid"
      >
        ← {property.name}
      </Link>
      <h1 className="mb-1 mt-2 text-2xl font-extrabold tracking-tight">
        Activity
      </h1>
      <p className="mb-5 text-sm text-gray-500">
        Everything that&apos;s happened at {property.name}.
      </p>

      <ActivityFeed entries={entries} />
    </div>
  );
}
