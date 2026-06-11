import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { requireUser } from "@/lib/supabase/server";
import PropertyForm from "@/components/PropertyForm";
import { updateProperty } from "../../actions";
import type { Property } from "@/lib/types";

export default async function EditPropertyPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { supabase, user } = await requireUser();
  if (!user) redirect("/login");

  const { data: property } = await supabase
    .from("properties")
    .select("*")
    .eq("id", id)
    .single();
  if (!property) notFound();

  return (
    <div>
      <Link
        href={`/properties/${id}`}
        className="text-sm font-semibold text-etch-mid"
      >
        ← {property.name}
      </Link>
      <h1 className="mt-2 text-xl font-extrabold tracking-tight">
        Edit Property
      </h1>

      <PropertyForm
        action={updateProperty}
        submitLabel="Save Changes"
        property={property as Property}
      />
    </div>
  );
}
