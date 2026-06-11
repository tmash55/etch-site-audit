import { redirect } from "next/navigation";
import { requireUser } from "@/lib/supabase/server";
import { fetchActivity } from "@/lib/activity";
import ActivityFeed from "@/components/ActivityFeed";
import { MailIcon } from "@/components/icons";

export default async function ActivityPage() {
  const { supabase, user } = await requireUser();
  if (!user) redirect("/login");

  const entries = await fetchActivity(supabase);

  return (
    <div>
      <h1 className="mb-1 mt-2 text-2xl font-extrabold tracking-tight">
        Activity
      </h1>
      <p className="mb-5 text-sm text-gray-500">
        Everything that happened across your properties, as it happened.
      </p>

      {entries.length === 0 ? (
        <div className="flex flex-col items-center border-t border-etch-soft py-16 text-center">
          <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-etch-bright/10 text-etch-mid">
            <MailIcon className="h-7 w-7" />
          </span>
          <p className="mt-4 font-bold">Nothing logged yet</p>
          <p className="mt-1 max-w-[260px] text-sm text-gray-500">
            Start an audit — every step shows up here.
          </p>
        </div>
      ) : (
        <ActivityFeed entries={entries} showPropertyFilter />
      )}
    </div>
  );
}
