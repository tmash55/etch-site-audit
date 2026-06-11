import Link from "next/link";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/supabase/server";
import PropertyForm from "@/components/PropertyForm";
import { createProperty } from "../actions";

export default async function NewPropertyPage() {
  const { user } = await requireUser();
  if (!user) redirect("/login");

  return (
    <div>
      <Link href="/" className="text-sm font-semibold text-etch-mid">
        ← Properties
      </Link>
      <h1 className="mt-2 text-xl font-extrabold tracking-tight">
        Add Property
      </h1>
      <p className="mt-1 text-sm text-gray-500">
        It&apos;ll be assigned to you and ready to audit right away.
      </p>

      <PropertyForm action={createProperty} submitLabel="Add Property" />
    </div>
  );
}
