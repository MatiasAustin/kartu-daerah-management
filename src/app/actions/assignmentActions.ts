"use server";

import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { revalidatePath } from "next/cache";

export async function assignAreaToPublisher(areaId: string, publisherId: string | null, projectId: string) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) return { error: "Not authenticated" };

  const adminClient = createAdminClient();

  // Verify user is owner, co-owner, or manager of this area's group
  const { data: area } = await adminClient
    .from("areas")
    .select("project_id, group_id")
    .eq("id", areaId)
    .maybeSingle();

  if (!area) return { error: "Area not found" };

  const { data: project } = await adminClient
    .from("projects")
    .select("owner_id")
    .eq("id", area.project_id)
    .maybeSingle();

  let authorized = project?.owner_id === user.id;

  if (!authorized) {
    const { data: adminRow } = await adminClient
      .from("project_admins")
      .select("id")
      .eq("project_id", area.project_id)
      .eq("user_id", user.id)
      .maybeSingle();
    authorized = !!adminRow;
  }

  if (!authorized) {
    const { data: managerRow } = await adminClient
      .from("group_managers")
      .select("id")
      .eq("group_id", area.group_id)
      .eq("user_id", user.id)
      .maybeSingle();
    authorized = !!managerRow;
  }

  if (!authorized) {
    return { error: "Anda tidak memiliki izin untuk mengatur penyiar pada area ini." };
  }

  // 1. Mark existing active assignment as inactive
  await adminClient
    .from("area_assignments")
    .update({ is_active: false, unassigned_at: new Date().toISOString() })
    .eq("area_id", areaId)
    .eq("is_active", true);

  // 2. If assigning a new publisher, insert a new record
  if (publisherId) {
    const { error } = await adminClient
      .from("area_assignments")
      .insert({
        area_id: areaId,
        publisher_id: publisherId,
        assigned_by: user.id,
      });

    if (error) {
      console.error("[assignArea] Supabase error:", error);
      return { error: error.message };
    }
  }

  revalidatePath(`/dashboard/projects/${projectId}`);
  return { success: true };
}
