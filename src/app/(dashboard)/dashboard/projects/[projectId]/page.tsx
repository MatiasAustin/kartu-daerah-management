import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { ProjectWorkspace } from "@/components/dashboard/ProjectWorkspace";
import { redirect } from "next/navigation";

export default async function ProjectPage({ params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  // Fetch Project details
  const { data: project } = await supabase
    .from("projects")
    .select("*")
    .eq("id", projectId)
    .single();

  if (!project) {
    redirect("/dashboard/projects");
  }

  // Fetch Groups
  const { data: groups } = await supabase
    .from("groups")
    .select("*")
    .eq("project_id", projectId)
    .order("sort_order", { ascending: true });

  // Fetch Areas using RPC to get geometry as proper GeoJSON
  // PostgREST returns PostGIS geometry as EWKB hex by default.
  // We call an RPC that uses ST_AsGeoJSON to return proper GeoJSON.
  let areas: any[] = [];
  const { data: rpcAreas, error: rpcError } = await supabase
    .rpc("get_areas_for_project", { p_project_id: projectId });

  if (!rpcError && rpcAreas) {
    // RPC succeeded — attach group from groups array
    areas = rpcAreas.map((a: any) => {
      const g = groups?.find((grp: any) => grp.id === a.group_id);
      return {
        ...a,
        groups: g || { color: a.group_color || "#ef4444", name: "No Group" },
      };
    });
    console.log("[ServerDebug] Areas via RPC:", areas.length, "first geojson:", areas[0]?.geojson?.substring?.(0, 80));
  } else {
    // RPC not available yet — fallback to regular query
    console.log("[ServerDebug] RPC failed:", rpcError?.message, "— using fallback query");
    const { data: fallbackAreas, error: areasError } = await supabase
      .from("areas")
      .select("*, groups(name, color, stroke_weight, dash_array)")
      .eq("project_id", projectId);
    areas = fallbackAreas || [];
    if (areas.length > 0) {
      const first = areas[0];
      console.log("[ServerDebug] First area:", first.name);
      console.log("[ServerDebug] geometry type:", typeof first.geometry);
      console.log("[ServerDebug] geometry value:", JSON.stringify(first.geometry)?.substring(0, 200));
    } else {
      console.log("[ServerDebug] No areas. areasError:", areasError);
    }
  }

  // Fetch Project References
  const { data: references } = await supabase
    .from("project_references")
    .select("id, name, color, weight, dash_array, source_area_id, areas!inner(geometry, geojson)")
    .eq("project_id", projectId);

  // Parse reference geometries
  const parsedReferences = (references || []).map((ref: any) => ({
    ...ref,
    geometry: ref.areas?.geojson || ref.areas?.geometry
  }));

  // Fetch Publishers
  const { data: publishers } = await supabase
    .from("publishers")
    .select("*")
    .eq("project_id", projectId)
    .order("name", { ascending: true });

  // Fetch Active Assignments for the areas in this project
  const { data: assignments } = await supabase
    .from("area_assignments")
    .select("area_id, publisher_id")
    .eq("is_active", true);

  // Determine user's project role and writable groups
  const adminClient = createAdminClient();
  let isProjectAdmin = project.owner_id === user.id;

  if (!isProjectAdmin) {
    const { data: adminRow } = await adminClient
      .from("project_admins")
      .select("id")
      .eq("project_id", projectId)
      .eq("user_id", user.id)
      .maybeSingle();
    isProjectAdmin = !!adminRow;
  }

  let writableGroupIds: string[] = [];
  if (isProjectAdmin) {
    writableGroupIds = (groups || []).map((g: any) => g.id);
  } else {
    const projectGroupIds = (groups || []).map((g: any) => g.id);
    if (projectGroupIds.length > 0) {
      const { data: perms } = await adminClient
        .from("group_permissions")
        .select("group_id, can_create, can_edit")
        .eq("user_id", user.id)
        .in("group_id", projectGroupIds);

      const { data: mgrs } = await adminClient
        .from("group_managers")
        .select("group_id")
        .eq("user_id", user.id)
        .in("group_id", projectGroupIds);

      const permMap = new Map((perms || []).map((p: any) => [p.group_id, p]));
      const allowedSet = new Set<string>();

      for (const p of perms || []) {
        if (p.can_create || p.can_edit) allowedSet.add(p.group_id);
      }
      for (const m of mgrs || []) {
        if (!permMap.has(m.group_id)) allowedSet.add(m.group_id);
      }
      writableGroupIds = Array.from(allowedSet);
    }
  }

  return (
    <div className="flex h-full w-full">
      <ProjectWorkspace 
        project={project} 
        initialGroups={groups || []} 
        initialAreas={areas || []} 
        initialReferences={parsedReferences}
        publishers={publishers || []}
        activeAssignments={assignments || []}
        isProjectAdmin={isProjectAdmin}
        writableGroupIds={writableGroupIds}
      />
    </div>
  );
}
