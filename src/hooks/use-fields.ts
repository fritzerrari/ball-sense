import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Json, TablesUpdate } from "@/integrations/supabase/types";
import { useAuth } from "@/components/AuthProvider";
import { toast } from "sonner";
import type { CalibrationData } from "@/lib/types";

export function useFields() {
  const { clubId } = useAuth();
  return useQuery({
    queryKey: ["fields", clubId],
    queryFn: async () => {
      if (!clubId) return [];
      const { data, error } = await supabase
        .from("fields")
        .select("*")
        .eq("club_id", clubId)
        .order("name");
      if (error) throw error;
      return data;
    },
    enabled: !!clubId,
  });
}

export function useField(id: string | undefined) {
  return useQuery({
    queryKey: ["field", id],
    queryFn: async () => {
      if (!id) return null;
      const { data, error } = await supabase
        .from("fields")
        .select("*")
        .eq("id", id)
        .single();
      if (error) throw error;
      return data;
    },
    enabled: !!id,
  });
}

export function useCreateField() {
  const qc = useQueryClient();
  const { clubId } = useAuth();
  return useMutation({
    mutationFn: async (field: { name: string; width_m?: number; height_m?: number }) => {
      if (!clubId) throw new Error("Kein Verein");
      const { data, error } = await supabase
        .from("fields")
        .insert({ ...field, club_id: clubId })
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["fields"] });
      toast.success("Platz angelegt");
    },
    onError: () => toast.error("Anlegen hat nicht geklappt. Bitte erneut versuchen."),
  });
}

export function useUpdateField() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...updates }: { id: string; name?: string; width_m?: number; height_m?: number; calibration?: CalibrationData | null }) => {
      const { data, error } = await supabase
        .from("fields")
        .update(updates as unknown as TablesUpdate<"fields">)
        .eq("id", id)
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["fields"] });
      qc.invalidateQueries({ queryKey: ["field"] });
      toast.success("Platz gespeichert");
    },
    onError: () => toast.error("Speichern hat nicht geklappt. Bitte erneut versuchen."),
  });
}

export function useDeleteField() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("fields").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["fields"] });
      toast.success("Platz gelöscht");
    },
    onError: (error: { code?: string } | null) =>
      // 23503: Fremdschlüssel – auf dem Platz gibt es Spiele (matches.field_id ON DELETE RESTRICT).
      toast.error(
        error?.code === "23503"
          ? "Auf diesem Platz gibt es schon Spiele. Er bleibt deshalb erhalten."
          : "Löschen hat nicht geklappt. Bitte erneut versuchen.",
      ),
  });
}

export function useSaveCalibration() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ fieldId, calibration }: { fieldId: string; calibration: CalibrationData }) => {
      // Save to Supabase
      const { error } = await supabase
        .from("fields")
        .update({ calibration: calibration as unknown as Json })
        .eq("id", fieldId);
      if (error) throw error;
      // Zusätzlich lokal merken (z. B. für die Aufnahme ohne Netz); privater Modus kann das verbieten.
      try {
        localStorage.setItem(`calibration_${fieldId}`, JSON.stringify(calibration));
      } catch {
        /* nicht kritisch */
      }
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["fields"] });
      qc.invalidateQueries({ queryKey: ["field"] });
      toast.success("Einmessung gespeichert");
    },
    onError: () => toast.error("Speichern hat nicht geklappt. Bitte erneut versuchen."),
  });
}
