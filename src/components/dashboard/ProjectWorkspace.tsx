"use client";

import { useState, useEffect } from "react";
import { MapContainer, resolveGeometry } from "@/components/map/MapContainer";
import { useMapStore } from "@/lib/store/mapStore";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Button } from "@/components/ui/button";
import { Plus, Search, ChevronRight, MapPin, Users, Share2, ListFilter, Trash2, Pencil, Loader2 } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetTrigger, SheetTitle, SheetDescription, SheetHeader } from "@/components/ui/sheet";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

// Import Modals
import { GroupModal } from "./GroupModal";
import { AreaModal } from "./AreaModal";
import { ManagerModal } from "./ManagerModal";
import { ShareModal } from "./ShareModal";
import { AreaStyleModal } from "./AreaStyleModal";
import { ImportKmlButton } from "./ImportKmlButton";
import { deleteArea, updateArea } from "@/app/actions/areaActions";
import { deleteGroup } from "@/app/actions/groupActions";
import { assignAreaToPublisher } from "@/app/actions/assignmentActions";
import { ReferenceModal } from "./ReferenceModal";
import { deleteProjectReference } from "@/app/actions/referenceActions";
import { PublisherModal } from "./PublisherModal";

export function ProjectWorkspace({ 
  project, 
  initialGroups, 
  initialAreas, 
  initialReferences,
  publishers = [],
  activeAssignments = [],
  isProjectAdmin = true,
  writableGroupIds = [],
}: any) {
  const [areas, setAreas] = useState(initialAreas);
  const [groups, setGroups] = useState(initialGroups);
  const [references, setReferences] = useState(initialReferences || []);
  const [originalReferences, setOriginalReferences] = useState<any[]>([]);
  const [activeGroupFilter, setActiveGroupFilter] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");

  const { selectedAreaId, setSelectedAreaId, flyToArea, fitBounds } = useMapStore();

  useEffect(() => {
    setAreas(initialAreas);
  }, [initialAreas]);

  useEffect(() => {
    setGroups(initialGroups);
  }, [initialGroups]);

  useEffect(() => {
    setReferences(initialReferences || []);
  }, [initialReferences]);

  // Modal States
  const [isGroupModalOpen, setIsGroupModalOpen] = useState(false);
  const [editGroupTarget, setEditGroupTarget] = useState<any>(null);
  const [isReferenceModalOpen, setIsReferenceModalOpen] = useState(false);
  const [editReferenceTarget, setEditReferenceTarget] = useState<any>(null);
  const [deleteReferenceTarget, setDeleteReferenceTarget] = useState<any>(null);

  // Styling state
  const [isAreaStyleModalOpen, setIsAreaStyleModalOpen] = useState(false);
  const [styleAreaTarget, setStyleAreaTarget] = useState<any>(null);

  const [isAreaModalOpen, setIsAreaModalOpen] = useState(false);
  const [areaFormData, setAreaFormData] = useState<any>(null);

  const [isManagerModalOpen, setIsManagerModalOpen] = useState(false);
  const [selectedGroupForManager, setSelectedGroupForManager] = useState<any>(null);

  const [isShareModalOpen, setIsShareModalOpen] = useState(false);
  const [shareTarget, setShareTarget] = useState<{ id?: string, name: string, isProject: boolean } | null>(null);
  
  const [isPublisherModalOpen, setIsPublisherModalOpen] = useState(false);

  const [isMobileListOpen, setIsMobileListOpen] = useState(false);
  const [deleteAreaTarget, setDeleteAreaTarget] = useState<any>(null);
  const [deleteGroupTarget, setDeleteGroupTarget] = useState<any>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  useEffect(() => {
    const handleOpenAreaStyleModal = (e: any) => {
      const areaId = e.detail.areaId;
      const targetArea = areas.find((a: any) => a.id === areaId);
      if (targetArea) {
        setStyleAreaTarget(targetArea);
        setIsAreaStyleModalOpen(true);
      }
    };
    window.addEventListener("open-area-style-modal", handleOpenAreaStyleModal);
    return () => window.removeEventListener("open-area-style-modal", handleOpenAreaStyleModal);
  }, [areas]);

  const handleAreaClick = (area: any) => {
    setSelectedAreaId(area.id);
    setIsMobileListOpen(false);

    const geo = resolveGeometry(area);
    if (geo) {
      let minX = 180, maxX = -180, minY = 90, maxY = -90;
      let hasValidCoords = false;
      const extract = (coords: any[]) => {
        if (typeof coords[0] === 'number') {
          hasValidCoords = true;
          if (coords[0] < minX) minX = coords[0];
          if (coords[0] > maxX) maxX = coords[0];
          if (coords[1] < minY) minY = coords[1];
          if (coords[1] > maxY) maxY = coords[1];
        } else if (Array.isArray(coords)) {
          coords.forEach(extract);
        }
      };
      
      const extractFromGeometry = (geometry: any) => {
        if (geometry.type === 'GeometryCollection') {
          geometry.geometries.forEach(extractFromGeometry);
        } else if (geometry.coordinates) {
          extract(geometry.coordinates);
        }
      };
      
      extractFromGeometry(geo);

      if (hasValidCoords && minX < maxX && minY < maxY) {
        fitBounds([[minX, minY], [maxX, maxY]]);
        return;
      }
    }

    // Fallback if no geometry
    if (area.center_lng && area.center_lat) {
      flyToArea(area.center_lng, area.center_lat, 16);
    }
  };

  const handleGroupClick = (groupId: string | null) => {
    setActiveGroupFilter(groupId);
    setIsMobileListOpen(false);

    if (groupId) {
      const groupAreas = areas.filter((a: any) => a.group_id === groupId);
      if (groupAreas.length > 0) {
        let minX = 180, maxX = -180, minY = 90, maxY = -90;
        let hasValidCoords = false;

        const extract = (coords: any[]) => {
          if (typeof coords[0] === 'number') {
            hasValidCoords = true;
            if (coords[0] < minX) minX = coords[0];
            if (coords[0] > maxX) maxX = coords[0];
            if (coords[1] < minY) minY = coords[1];
            if (coords[1] > maxY) maxY = coords[1];
          } else if (Array.isArray(coords)) {
            coords.forEach(extract);
          }
        };

        groupAreas.forEach((a: any) => {
          const geo = resolveGeometry(a);
          if (geo) {
            const extractFromGeometry = (geometry: any) => {
              if (geometry.type === 'GeometryCollection') {
                geometry.geometries.forEach(extractFromGeometry);
              } else if (geometry.coordinates) {
                extract(geometry.coordinates);
              }
            };
            extractFromGeometry(geo);
          }
        });

        if (hasValidCoords && minX < maxX && minY < maxY) {
          fitBounds([[minX, minY], [maxX, maxY]]);
        } else if (groupAreas[0].center_lng) {
          flyToArea(groupAreas[0].center_lng, groupAreas[0].center_lat, 13);
        }
      }
    }
  };

  const handleMapAreaCreate = (feature: any) => {
    setAreaFormData({ geometry: feature.geometry });
    setIsAreaModalOpen(true);
  };

  const openManagerModal = (group: any) => {
    setSelectedGroupForManager(group);
    setIsManagerModalOpen(true);
  };

  const openShareModal = (target: { id?: string, name: string, isProject: boolean }) => {
    setShareTarget(target);
    setIsShareModalOpen(true);
  };

  const handleDeleteArea = async () => {
    if (!deleteAreaTarget) return;
    setIsDeleting(true);
    const res = await deleteArea(deleteAreaTarget.id, project.id);
    setIsDeleting(false);
    if (!res?.error) {
      setAreas((prev: any[]) => prev.filter((a: any) => a.id !== deleteAreaTarget.id));
      if (selectedAreaId === deleteAreaTarget.id) setSelectedAreaId(null);
    }
    setDeleteAreaTarget(null);
  };

  const handleDeleteGroup = async () => {
    if (!deleteGroupTarget) return;
    setIsDeleting(true);
    const res = await deleteGroup(deleteGroupTarget.id, project.id);
    setIsDeleting(false);
    if (!res?.error) {
      setGroups((prev: any[]) => prev.filter((g: any) => g.id !== deleteGroupTarget.id));
      // Remove areas belonging to this group from local state
      setAreas((prev: any[]) => prev.filter((a: any) => a.group_id !== deleteGroupTarget.id));
      if (activeGroupFilter === deleteGroupTarget.id) setActiveGroupFilter(null);
    }
    setDeleteGroupTarget(null);
  };

  const handleDeleteReference = async () => {
    if (!deleteReferenceTarget) return;
    setIsDeleting(true);
    const res = await deleteProjectReference(deleteReferenceTarget.id, project.id);
    setIsDeleting(false);
    if (!res?.error) {
      setReferences((prev: any[]) => prev.filter((r: any) => r.id !== deleteReferenceTarget.id));
    }
    setDeleteReferenceTarget(null);
  };

  const handleReferenceClick = (ref: any) => {
    setIsMobileListOpen(false);
    const geo = resolveGeometry(ref);
    if (geo) {
      let minX = 180, maxX = -180, minY = 90, maxY = -90;
      let hasValidCoords = false;
      const extract = (coords: any[]) => {
        if (typeof coords[0] === 'number') {
          hasValidCoords = true;
          if (coords[0] < minX) minX = coords[0];
          if (coords[0] > maxX) maxX = coords[0];
          if (coords[1] < minY) minY = coords[1];
          if (coords[1] > maxY) maxY = coords[1];
        } else if (Array.isArray(coords)) {
          coords.forEach(extract);
        }
      };
      
      const extractFromGeometry = (geometry: any) => {
        if (geometry.type === 'GeometryCollection') {
          geometry.geometries.forEach(extractFromGeometry);
        } else if (geometry.coordinates) {
          extract(geometry.coordinates);
        }
      };
      
      extractFromGeometry(geo);

      if (hasValidCoords && minX < maxX && minY < maxY) {
        fitBounds([[minX, minY], [maxX, maxY]]);
      }
    }
  };

  const refreshGroups = async () => {
    const { createClient } = await import("@/lib/supabase/client");
    const supabase = createClient();
    const { data } = await supabase
      .from("groups")
      .select("*")
      .eq("project_id", project.id)
      .order("sort_order");
    if (data) {
      setGroups(data);
      // Also update the nested group objects inside areas so styling applies immediately
      setAreas((prev: any[]) => prev.map((a: any) => {
        const updatedGroup = data.find((g: any) => g.id === a.group_id);
        if (updatedGroup) {
          return { ...a, groups: updatedGroup };
        }
        return a;
      }));
    }
  };

  const filteredAreas = areas.filter((a: any) => {
    if (activeGroupFilter && a.group_id !== activeGroupFilter) return false;
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      const areaGroup = groups.find((g: any) => g.id === a.group_id);
      const groupName = areaGroup?.name?.toLowerCase() || "";
      return (
        a.name?.toLowerCase().includes(q) ||
        a.area_number?.toLowerCase().includes(q) ||
        a.description?.toLowerCase().includes(q) ||
        groupName.includes(q)
      );
    }
    return true;
  });

  const SidebarContent = () => (
    <>
      <div className="p-4 border-b border-slate-200 bg-slate-50 shrink-0">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold text-slate-900 truncate pr-2">{project.name}</h2>
          <div className="flex items-center gap-1.5 shrink-0 pr-8 md:pr-0">
            <ImportKmlButton projectId={project.id} onSuccess={() => {
              // Refresh both areas and groups from DB after successful import
              window.location.reload(); 
            }} />
            <Button
              variant="outline"
              size="sm"
              className="h-8 w-8 p-0 shrink-0"
              title="Share Project"
              onClick={() => openShareModal({ name: project.name, isProject: true })}
            >
              <Share2 className="h-4 w-4 text-slate-600" />
            </Button>
          </div>
        </div>
        <div className="relative">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
          <Input
            type="text"
            placeholder="Search areas..."
            className="pl-9 bg-white"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>
      </div>

      <div className="flex-1 overflow-y-auto">
        <div className="p-4 space-y-6">
          {/* GROUPS */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-sm font-medium text-slate-500 uppercase tracking-wider">Groups</h3>
              <Button variant="ghost" size="sm" className="h-6 w-6 p-0" onClick={() => setIsGroupModalOpen(true)}>
                <Plus className="h-4 w-4" />
              </Button>
            </div>
            <div className="space-y-1">
              <button
                onClick={() => handleGroupClick(null)}
                className={`w-full text-left px-3 py-2 text-sm rounded-md transition-colors ${!activeGroupFilter ? "bg-slate-100 font-medium text-slate-900" : "text-slate-600 hover:bg-slate-50"}`}
              >
                All Groups
              </button>
              {groups.map((group: any) => (
                <div key={group.id} className={`flex items-center justify-between px-3 py-2 text-sm rounded-md transition-colors group/item ${activeGroupFilter === group.id ? "bg-slate-100 font-medium text-slate-900" : "text-slate-600 hover:bg-slate-50"}`}>
                  <button
                    onClick={() => handleGroupClick(group.id)}
                    className="flex items-center gap-2 flex-1 truncate"
                  >
                    <div className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: group.color }} />
                    <span className="truncate">{group.name}</span>
                  </button>
                  <div className="flex items-center md:opacity-0 group-hover/item:opacity-100 transition-opacity">
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-6 w-6 p-0"
                      title="Edit Group"
                      onClick={() => { setEditGroupTarget(group); setIsGroupModalOpen(true); }}
                    >
                      <Pencil className="h-3.5 w-3.5 text-slate-400 hover:text-indigo-500" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-6 w-6 p-0"
                      title="Share Group"
                      onClick={() => openShareModal({ id: group.id, name: group.name, isProject: false })}
                    >
                      <Share2 className="h-3.5 w-3.5 text-slate-400 hover:text-indigo-500" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-6 w-6 p-0 ml-1"
                      title="Manage Group Users"
                      onClick={() => openManagerModal(group)}
                    >
                      <Users className="h-4 w-4 text-slate-400 hover:text-indigo-500" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-6 w-6 p-0 ml-1"
                      title="Delete Group"
                      onClick={() => setDeleteGroupTarget(group)}
                    >
                      <Trash2 className="h-3.5 w-3.5 text-slate-400 hover:text-red-500" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </div>
          {/* REFERENCES */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-sm font-medium text-slate-500 uppercase tracking-wider">Reference Lines</h3>
              <Button variant="ghost" size="sm" className="h-6 w-6 p-0" onClick={() => { setEditReferenceTarget(null); setIsReferenceModalOpen(true); }}>
                <Plus className="h-4 w-4" />
              </Button>
            </div>
            <div className="space-y-1">
              {references.length === 0 ? (
                <p className="text-sm text-slate-400 py-1 px-3">No references added.</p>
              ) : (
                references.map((ref: any) => (
                  <div key={ref.id} className="flex items-center justify-between rounded-md transition-colors group/ref border border-transparent hover:bg-slate-50">
                    <button
                      onClick={() => handleReferenceClick(ref)}
                      className="flex-1 flex items-center gap-2 px-3 py-2 text-sm truncate text-slate-700 hover:text-indigo-700"
                    >
                      <div className="w-3 h-0.5 shrink-0" style={{ backgroundColor: ref.color }} />
                      <span className="truncate">{ref.name}</span>
                    </button>
                    <div className="flex items-center md:opacity-0 group-hover/ref:opacity-100 transition-opacity">
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-7 w-7 p-0 mr-1"
                        title="Edit Reference"
                        onClick={(e) => { 
                          e.stopPropagation(); 
                          setOriginalReferences([...references]);
                          setEditReferenceTarget(ref);
                          setIsReferenceModalOpen(true);
                        }}
                      >
                        <Pencil className="h-3.5 w-3.5 text-slate-400 hover:text-indigo-500" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-7 w-7 p-0 mr-1"
                        title="Delete Reference"
                        onClick={(e) => { 
                          e.stopPropagation(); 
                          setDeleteReferenceTarget(ref); 
                        }}
                      >
                        <Trash2 className="h-3.5 w-3.5 text-slate-400 hover:text-red-500" />
                      </Button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* PUBLISHERS */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-sm font-medium text-slate-500 uppercase tracking-wider">Publishers (Penyiar)</h3>
            </div>
            <div className="space-y-1">
              <Button variant="outline" className="w-full text-xs h-8 justify-start font-normal text-slate-600 bg-white" onClick={() => setIsPublisherModalOpen(true)}>
                <Users className="w-3.5 h-3.5 mr-2" />
                Manage {publishers.length} Publishers
              </Button>
            </div>
          </div>

          {/* AREAS */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-sm font-medium text-slate-500 uppercase tracking-wider">Areas</h3>
            </div>
            <div className="space-y-1">
              {filteredAreas.length === 0 ? (
                <p className="text-sm text-slate-400 py-2">No areas found.</p>
              ) : (
                filteredAreas.map((area: any) => (
                  <div key={area.id} className={`flex items-center justify-between rounded-md transition-colors group/area ${selectedAreaId === area.id ? "bg-indigo-50 border border-indigo-100" : "border border-transparent hover:bg-slate-50"}`}>
                    <button
                      onClick={() => handleAreaClick(area)}
                      className={`flex-1 flex items-center gap-2 px-3 py-2 text-sm truncate ${selectedAreaId === area.id ? "text-indigo-700" : "text-slate-700"}`}
                    >
                      <MapPin className={`h-4 w-4 shrink-0 ${selectedAreaId === area.id ? "text-indigo-500" : "text-slate-400"}`} />
                      <div className="flex flex-col items-start truncate">
                        <span className="truncate">{area.area_number} - {area.name}</span>
                        {(() => {
                          const assignment = activeAssignments.find((a: any) => a.area_id === area.id);
                          const pubName = assignment ? publishers.find((p: any) => p.id === assignment.publisher_id)?.name : null;
                          return pubName ? (
                            <span className="text-[10px] text-indigo-500 bg-indigo-50 px-1 rounded truncate mt-0.5 max-w-full">
                              Penyiar: {pubName}
                            </span>
                          ) : null;
                        })()}
                      </div>
                    </button>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-7 w-7 p-0 mr-1 md:opacity-0 group-hover/area:opacity-100 transition-opacity"
                      title="Delete Area"
                      onClick={(e) => { e.stopPropagation(); setDeleteAreaTarget(area); }}
                    >
                      <Trash2 className="h-3.5 w-3.5 text-slate-400 hover:text-red-500" />
                    </Button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </>
  );

  return (
    <div className="flex h-full w-full relative overflow-hidden">

      {/* Desktop Sidebar */}
      <div className="hidden md:flex w-80 bg-white border-r border-slate-200 flex-col h-full shadow-sm z-10 shrink-0">
        <SidebarContent />
      </div>

      {/* Mobile Floating Trigger */}
      <div className="absolute top-4 left-4 z-20 md:hidden">
        <Sheet open={isMobileListOpen} onOpenChange={setIsMobileListOpen}>
          <SheetTrigger className="shadow-lg rounded-full flex items-center justify-center h-12 w-12 p-0 bg-white text-slate-900 border border-slate-200 hover:bg-slate-50">
            <ListFilter className="h-5 w-5" />
          </SheetTrigger>
          <SheetContent side="left" className="w-[85vw] sm:w-80 p-0 flex flex-col h-full bg-white">
            <SheetTitle className="sr-only">Areas List</SheetTitle>
            <SheetDescription className="sr-only">Browse project areas</SheetDescription>
            <SidebarContent />
          </SheetContent>
        </Sheet>
      </div>

      {/* Map Area */}
      <div className="flex-1 relative w-full h-full">
        <MapContainer
          areas={areas.map((a: any) => {
            const assignment = activeAssignments.find((assign: any) => assign.area_id === a.id);
            const pubName = assignment ? publishers.find((p: any) => p.id === assignment.publisher_id)?.name : null;
            return { ...a, publisher_name: pubName };
          })}
          references={references}
          onAreaCreate={handleMapAreaCreate}
          onAreaUpdate={async (areaId, geometry) => {
            // Optimistically update UI
            setAreas((prev: any[]) => prev.map((a: any) => a.id === areaId ? { ...a, geometry } : a));
            
            // Persist to database
            const res = await updateArea(areaId, project.id, { geometry });
            if (res.error) {
              console.error("Failed to save area geometry:", res.error);
              alert("Failed to save changes. Please try again.");
            }
          }}
          onAreaDelete={(id) => setAreas((prev: any[]) => prev.filter((a: any) => a.id !== id))}
        />

        {/* Selected Area Panel overlay */}
        {selectedAreaId && (
          <div className="absolute bottom-0 left-0 w-full rounded-t-xl md:bottom-auto md:top-4 md:right-4 md:left-auto md:w-80 bg-white md:rounded-xl shadow-[0_-4px_6px_-1px_rgba(0,0,0,0.1)] md:shadow-lg border border-slate-200 overflow-hidden z-20 transition-all">
            {(() => {
              const selectedArea = areas.find((a: any) => a.id === selectedAreaId);
              if (!selectedArea) return null;
              const group = groups.find((g: any) => g.id === selectedArea.group_id);
              return (
                <div className="max-h-[35vh] md:max-h-none flex flex-col">
                  <div className="h-1 w-12 bg-slate-200 rounded-full mx-auto mt-2 md:hidden shrink-0" />
                  <div className="h-2 w-full mt-2 md:mt-0 shrink-0" style={{ backgroundColor: group?.color || "#cbd5e1" }} />
                  <div className="p-5 overflow-y-auto flex-1">
                    <div className="flex justify-between items-start mb-1">
                      <span className="text-xs font-semibold text-slate-500 tracking-wider uppercase">Area {selectedArea.area_number}</span>
                      <Button variant="ghost" size="sm" className="h-6 w-6 p-0 rounded-full hidden md:inline-flex" onClick={() => setSelectedAreaId(null)}>×</Button>
                    </div>
                    <div className="flex justify-between items-start">
                      <h3 className="text-lg font-bold text-slate-900 mb-2">{selectedArea.name}</h3>
                      <Button variant="ghost" size="sm" className="h-6 w-6 p-0 rounded-full md:hidden" onClick={() => setSelectedAreaId(null)}>×</Button>
                    </div>
                    <div className="flex flex-wrap gap-2 mb-4">
                      <div className="inline-flex items-center px-2 py-1 rounded-md bg-slate-100 text-xs font-medium text-slate-700">
                        <div className="w-2 h-2 rounded-full mr-1.5 shrink-0" style={{ backgroundColor: group?.color || "#cbd5e1" }} />
                        {group?.name || "Unknown Group"}
                      </div>
                      {(() => {
                        const assignment = activeAssignments.find((a: any) => a.area_id === selectedArea.id);
                        const pubName = assignment ? publishers.find((p: any) => p.id === assignment.publisher_id)?.name : null;
                        return pubName ? (
                          <div className="inline-flex items-center px-2 py-1 rounded-md bg-emerald-50 text-xs font-medium text-emerald-700 border border-emerald-100">
                            <svg className="w-3.5 h-3.5 mr-1" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" /></svg>
                            {pubName}
                          </div>
                        ) : null;
                      })()}
                    </div>

                    <div className="space-y-4">
                      <div>
                        <h4 className="text-xs font-medium text-slate-500 mb-1">Description</h4>
                        <p className="text-sm text-slate-700">{selectedArea.description || "No description provided."}</p>
                      </div>

                      <div className="flex flex-col gap-2 pt-4 border-t border-slate-100">
                        <div className="flex gap-2">
                          <Button
                            className="flex-1 text-xs"
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              setAreaFormData(selectedArea);
                              setIsAreaModalOpen(true);
                            }}
                          >
                            Edit Details
                          </Button>
                          <Button
                            className="flex-1 text-xs"
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              if ((window as any).__mapEditVertices) {
                                (window as any).__mapEditVertices(selectedArea.id);
                              }
                            }}
                          >
                            Edit Anchors
                          </Button>
                        </div>
                        <div className="flex gap-2">
                          <Button
                            className="flex-1 text-xs"
                            variant="default"
                            size="sm"
                            onClick={() => window.open(`/dashboard/projects/${project.id}/areas/${selectedArea.id}/print`, '_blank')}
                          >
                            Share/Print
                          </Button>
                          <Button
                            className="flex-1 text-xs"
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              const url = `${window.location.origin}/view/area/${selectedArea.id}`;
                              navigator.clipboard.writeText(url);
                              alert("Public link copied to clipboard!");
                            }}
                          >
                            Copy Link
                          </Button>
                        </div>
                        <Button
                          className="w-full text-xs text-red-500 hover:text-red-600 border-red-200 hover:bg-red-50"
                          variant="outline"
                          size="sm"
                          onClick={() => setDeleteAreaTarget(selectedArea)}
                        >
                          <Trash2 className="h-3.5 w-3.5 mr-1" />
                          Delete Area
                        </Button>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })()}
          </div>
        )}
      </div>

      {/* Modals */}
      <GroupModal
        isOpen={isGroupModalOpen}
        onClose={() => { setIsGroupModalOpen(false); setEditGroupTarget(null); }}
        projectId={project.id}
        initialData={editGroupTarget}
        onSuccess={async () => {
          await refreshGroups();
          setIsGroupModalOpen(false);
          setEditGroupTarget(null);
        }}
      />

      <AreaModal
        isOpen={isAreaModalOpen}
        onClose={() => {
          setIsAreaModalOpen(false);
          setAreaFormData(null);
        }}
        onSuccess={({ type: actionType, area: savedArea }) => {
          if (actionType === "create") {
            // Attach group color so the map renders it with the right color immediately
            const group = groups.find((g: any) => g.id === savedArea.group_id);
            const areaWithGroup = { ...savedArea, groups: group ? { color: group.color } : null };
            setAreas((prev: any[]) => [...prev, areaWithGroup]);
          } else if (actionType === "edit") {
            setAreas((prev: any[]) => prev.map((a: any) => a.id === savedArea.id ? { ...a, ...savedArea } : a));
          }
          setIsAreaModalOpen(false);
          setAreaFormData(null);
        }}
        projectId={project.id}
        groups={groups}
        publishers={publishers}
        activeAssignments={activeAssignments}
        isProjectAdmin={isProjectAdmin}
        writableGroupIds={writableGroupIds}
        initialData={areaFormData}
        onGroupCreated={async () => {
          await refreshGroups();
        }}
      />

      <AreaStyleModal
        isOpen={isAreaStyleModalOpen}
        onClose={() => {
          setIsAreaStyleModalOpen(false);
          setStyleAreaTarget(null);
        }}
        onSuccess={(updatedArea) => {
          setAreas((prev: any[]) => prev.map((a: any) => a.id === updatedArea.id ? { ...a, ...updatedArea } : a));
          setIsAreaStyleModalOpen(false);
          setStyleAreaTarget(null);
        }}
        projectId={project.id}
        area={styleAreaTarget}
      />
      
      <PublisherModal
        isOpen={isPublisherModalOpen}
        onClose={() => setIsPublisherModalOpen(false)}
        projectId={project.id}
        publishers={publishers}
        activeAssignments={activeAssignments}
        areas={areas}
        groups={groups}
      />

      {selectedGroupForManager && (
        <ManagerModal
          isOpen={isManagerModalOpen}
          onClose={() => {
            setIsManagerModalOpen(false);
            setSelectedGroupForManager(null);
          }}
          projectId={project.id}
          groupId={selectedGroupForManager.id}
          groupName={selectedGroupForManager.name}
        />
      )}

      {shareTarget && (
        <ShareModal
          isOpen={isShareModalOpen}
          onClose={() => {
            setIsShareModalOpen(false);
            setShareTarget(null);
          }}
          projectId={project.id}
          groupId={shareTarget.isProject ? null : shareTarget.id}
          title={shareTarget.name}
        />
      )}

      {/* Delete Area Confirmation */}
      <AlertDialog open={!!deleteAreaTarget} onOpenChange={(o) => !o && setDeleteAreaTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Area</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete <strong>{deleteAreaTarget?.area_number} – {deleteAreaTarget?.name}</strong>? This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeleteArea}
              disabled={isDeleting}
              className="bg-red-600 hover:bg-red-700 text-white min-w-[120px]"
            >
              {isDeleting ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Deleting...</> : "Delete Area"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Delete Group Confirmation */}
      <AlertDialog open={!!deleteGroupTarget} onOpenChange={(o) => !o && setDeleteGroupTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Group</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete <strong>{deleteGroupTarget?.name}</strong>? All areas inside this group will also be permanently deleted.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeleteGroup}
              disabled={isDeleting}
              className="bg-red-600 hover:bg-red-700 text-white min-w-[120px]"
            >
              {isDeleting ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Deleting...</> : "Delete Group"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Delete Reference Confirmation */}
      <AlertDialog open={!!deleteReferenceTarget} onOpenChange={(o) => !o && setDeleteReferenceTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Reference Line</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to remove the reference line <strong>{deleteReferenceTarget?.name}</strong>? This will not delete the original area in the source project.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeleteReference}
              disabled={isDeleting}
              className="bg-red-600 hover:bg-red-700 text-white min-w-[120px]"
            >
              {isDeleting ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Removing...</> : "Remove"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Reference Line Modal */}
      <Sheet 
        open={isReferenceModalOpen} 
        onOpenChange={(o) => {
          if (!o) {
            if (editReferenceTarget) setReferences(originalReferences);
            setIsReferenceModalOpen(false);
            setEditReferenceTarget(null);
          } else {
            setIsReferenceModalOpen(true);
          }
        }}
      >
        <SheetContent className="font-sans sm:max-w-md p-0">
          <SheetHeader className="px-6 pt-6 pb-2">
            <SheetTitle>{editReferenceTarget ? "Edit Reference Line" : "Add Reference Line"}</SheetTitle>
            <SheetDescription>
              {editReferenceTarget ? "Update the reference line styling." : "Import a boundary from another project as a guide."}
            </SheetDescription>
          </SheetHeader>
          <ReferenceModal 
            projectId={project.id} 
            initialData={editReferenceTarget}
            onPreviewChange={(updates) => {
              if (updates.id) {
                setReferences((prev: any[]) => prev.map((r: any) => r.id === updates.id ? { ...r, ...updates } : r));
              }
            }}
            onClose={() => {
              if (editReferenceTarget) setReferences(originalReferences);
              setIsReferenceModalOpen(false);
              setEditReferenceTarget(null);
            }} 
            onSuccess={async (updatedData) => {
              if (updatedData) {
                setReferences((prev: any[]) => prev.map((r: any) => r.id === updatedData.id ? { ...r, ...updatedData } : r));
              } else {
                // Fetch newly added references dynamically
                const { createClient } = await import("@/lib/supabase/client");
                const supabase = createClient();
                const { data } = await supabase.from('project_references').select(`
                  id, name, color, weight, dash_array, created_at, source_area_id,
                  areas:source_area_id ( geometry, geojson )
                `).eq('project_id', project.id);
                if (data) setReferences(data);
              }
              setIsReferenceModalOpen(false);
              setEditReferenceTarget(null);
            }} 
          />
        </SheetContent>
      </Sheet>
    </div>
  );
}
