"use server";

import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { revalidatePath } from "next/cache";

async function checkAreaPermission(
  userId: string,
  projectId: string,
  groupId: string,
  action: "create" | "edit" | "delete"
): Promise<{ allowed: true } | { allowed: false; error: string }> {
  const adminClient = createAdminClient();

  const { data: project } = await adminClient
    .from("projects")
    .select("owner_id")
    .eq("id", projectId)
    .maybeSingle();

  if (!project) {
    return { allowed: false, error: "Project not found." };
  }

  // Verify the group belongs to this project
  const { data: group } = await adminClient
    .from("groups")
    .select("id, name, project_id")
    .eq("id", groupId)
    .eq("project_id", projectId)
    .maybeSingle();

  if (!group) {
    return { allowed: false, error: "Group tidak ditemukan pada proyek ini." };
  }

  // 1. Project Owner has full access
  if (project.owner_id === userId) {
    return { allowed: true };
  }

  // 2. Project Admin (Co-Owner) has full access
  const { data: adminRow } = await adminClient
    .from("project_admins")
    .select("id")
    .eq("project_id", projectId)
    .eq("user_id", userId)
    .maybeSingle();

  if (adminRow) {
    return { allowed: true };
  }

  // 3. Group Manager / Permissions check
  const { data: perm } = await adminClient
    .from("group_permissions")
    .select("can_create, can_edit, can_delete")
    .eq("group_id", groupId)
    .eq("user_id", userId)
    .maybeSingle();

  if (perm) {
    const allowed =
      (action === "create" && perm.can_create) ||
      (action === "edit" && perm.can_edit) ||
      (action === "delete" && perm.can_delete);
    if (allowed) return { allowed: true };
  } else {
    // Fallback: if listed in group_managers without an explicit group_permissions row
    const { data: managerRow } = await adminClient
      .from("group_managers")
      .select("id")
      .eq("group_id", groupId)
      .eq("user_id", userId)
      .maybeSingle();
    if (managerRow) return { allowed: true };
  }

  const actionLabel =
    action === "create" ? "menambahkan" : action === "edit" ? "mengubah" : "menghapus";
  return {
    allowed: false,
    error: `Anda tidak memiliki izin untuk ${actionLabel} area di group "${group.name}". Pilih group yang Anda kelola atau minta admin proyek memberi akses.`,
  };
}

export async function createArea(
  projectId: string,
  groupId: string,
  data: any
): Promise<{ error: string } | { success: true; area: Record<string, any> | null }> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    return { error: "Not authenticated" };
  }

  const permCheck = await checkAreaPermission(user.id, projectId, groupId, "create");
  if (!permCheck.allowed) {
    return { error: permCheck.error };
  }

  const adminClient = createAdminClient();

  // 1. Resolve Location Name (Reverse Geocoding)
  let resolvedName = data.name;
  if (!resolvedName && data.center_lng && data.center_lat) {
    try {
      const res = await fetch(`https://nominatim.openstreetmap.org/reverse?lat=${data.center_lat}&lon=${data.center_lng}&format=jsonv2`, {
        headers: { 'User-Agent': 'KartuDaerahApp/1.0' }
      });
      if (res.ok) {
        const geoData = await res.json();
        if (geoData?.address) {
          resolvedName = geoData.address.village || geoData.address.suburb || geoData.address.neighbourhood || geoData.address.town || geoData.address.city || "Unknown Area";
        }
      }
    } catch (e) {
      console.error("Geocoding failed", e);
    }
  }
  if (!resolvedName) resolvedName = "New Area";

  // 2. Resolve Unique Name
  const { data: existingNames } = await adminClient
    .from("areas")
    .select("name")
    .eq("project_id", projectId)
    .ilike("name", `${resolvedName}%`);

  if (existingNames && existingNames.length > 0) {
    const nameSet = new Set(existingNames.map(d => d.name));
    if (nameSet.has(resolvedName)) {
      let counter = 1;
      while (nameSet.has(`${resolvedName} ${counter}`)) counter++;
      resolvedName = `${resolvedName} ${counter}`;
    }
  }

  // 3. Auto-Numbering (Slot Recycling)
  let areaNumber = data.area_number;
  if (!areaNumber) {
    const { data: areasData } = await adminClient
      .from("areas")
      .select("area_number")
      .eq("project_id", projectId);
      
    let missingNumber = 1;
    if (areasData) {
      const existingNums = areasData
        .map(a => {
          const match = a.area_number?.match(/\d+$/);
          return match ? parseInt(match[0], 10) : 0;
        })
        .filter(n => n > 0)
        .sort((a, b) => a - b);

      for (const num of existingNums) {
        if (num === missingNumber) missingNumber++;
        else if (num > missingNumber) break;
      }
    }
    areaNumber = String(missingNumber).padStart(3, '0');
  }

  // Expecting data.geometry to be a valid GeoJSON Polygon/MultiPolygon
  // We use PostGIS ST_GeomFromGeoJSON for insertion.
  const { data: created, error } = await adminClient.from("areas").insert({
    project_id: projectId,
    group_id: groupId,
    area_number: areaNumber,
    name: resolvedName,
    description: data.description,
    geometry: data.geometry,
    center_lng: data.center_lng,
    center_lat: data.center_lat,
    created_by: user.id
  }).select("id, project_id, group_id, area_number, name, description, center_lng, center_lat, created_by, created_at").single();

  if (error) {
    console.error("Error creating area:", error);
    return { error: error.message };
  }

  revalidatePath(`/dashboard/projects/${projectId}`);
  return { success: true, area: created };
}

export async function updateArea(areaId: string, projectId: string, data: any) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    return { error: "Not authenticated" };
  }

  const adminClient = createAdminClient();
  const { data: existingArea } = await adminClient
    .from("areas")
    .select("group_id, project_id")
    .eq("id", areaId)
    .maybeSingle();

  if (!existingArea) {
    return { error: "Area not found." };
  }

  const permCheck = await checkAreaPermission(user.id, existingArea.project_id, existingArea.group_id, "edit");
  if (!permCheck.allowed) {
    return { error: permCheck.error };
  }

  if (data.group_id && data.group_id !== existingArea.group_id) {
    const targetPermCheck = await checkAreaPermission(user.id, existingArea.project_id, data.group_id, "create");
    if (!targetPermCheck.allowed) {
      return { error: targetPermCheck.error };
    }
  }
  
  const updatePayload: any = {};
  if (data.name) updatePayload.name = data.name;
  if (data.area_number) updatePayload.area_number = data.area_number;
  if (data.description !== undefined) updatePayload.description = data.description;
  if (data.geometry) updatePayload.geometry = data.geometry;
  if (data.center_lng) updatePayload.center_lng = data.center_lng;
  if (data.center_lat) updatePayload.center_lat = data.center_lat;
  if (data.group_id) updatePayload.group_id = data.group_id;
  if (data.color !== undefined) updatePayload.color = data.color;
  if (data.stroke_weight !== undefined) updatePayload.stroke_weight = data.stroke_weight;
  if (data.dash_array !== undefined) updatePayload.dash_array = data.dash_array;

  const { error } = await adminClient
    .from("areas")
    .update(updatePayload)
    .eq("id", areaId);

  if (error) {
    return { error: error.message };
  }

  revalidatePath(`/dashboard/projects/${projectId}`);
  return { success: true };
}

export async function deleteArea(areaId: string, projectId: string) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    return { error: "Not authenticated" };
  }

  const adminClient = createAdminClient();
  const { data: existingArea } = await adminClient
    .from("areas")
    .select("group_id, project_id")
    .eq("id", areaId)
    .maybeSingle();

  if (!existingArea) {
    return { error: "Area not found." };
  }

  const permCheck = await checkAreaPermission(user.id, existingArea.project_id, existingArea.group_id, "delete");
  if (!permCheck.allowed) {
    return { error: permCheck.error };
  }
  
  const { error } = await adminClient
    .from("areas")
    .delete()
    .eq("id", areaId);

  if (error) {
    return { error: error.message };
  }

  revalidatePath(`/dashboard/projects/${projectId}`);
  return { success: true };
}
