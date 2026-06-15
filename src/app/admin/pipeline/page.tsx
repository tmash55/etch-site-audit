import { redirect } from "next/navigation";
import { requireUser } from "@/lib/supabase/server";
import PipelineBoard from "@/components/admin/PipelineBoard";

export type PipelineItem = {
  id: string;
  title: string;
  description: string;
  value: number;
  status: string;
  propertyId: string;
  propertyName: string;
  pmName: string;
};

export default async function PipelinePage() {
  const { supabase, user } = await requireUser();
  if (!user) redirect("/login");

  const { data } = await supabase
    .from("recommendations")
    .select(
      "id, description, estimated_value, status, property_id, properties(name, users:assigned_pm_user_id(name)), audits(pm_user_id)"
    )
    .order("estimated_value", { ascending: false })
    .limit(500);

  /* eslint-disable @typescript-eslint/no-explicit-any */
  const items: PipelineItem[] = (data ?? []).map((r: any) => {
    const desc: string = r.description ?? "";
    const sep = desc.indexOf(": ");
    return {
      id: r.id,
      title: sep > 0 ? desc.slice(0, sep) : desc.slice(0, 60),
      description: sep > 0 ? desc.slice(sep + 2) : desc,
      value: Number(r.estimated_value ?? 0),
      status: r.status ?? "suggested",
      propertyId: r.property_id,
      propertyName: r.properties?.name ?? "Property",
      pmName: r.properties?.users?.name ?? "Unassigned",
    };
  });
  /* eslint-enable @typescript-eslint/no-explicit-any */

  return <PipelineBoard items={items} />;
}
