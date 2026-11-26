import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api, buildUrl, type InsertHouseholdProfile } from "@shared/routes";
import { useToast } from "@/hooks/use-toast";
import { API_BASE } from "@/lib/api-base";

export function useHousehold() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const list = useQuery({
    queryKey: [api.household.list.path],
    queryFn: async () => {
      const res = await fetch(`${API_BASE}${api.household.list.path}`, { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch household profiles");
      return api.household.list.responses[200].parse(await res.json());
    },
  });

  const create = useMutation({
    mutationFn: async (data: InsertHouseholdProfile) => {
      const res = await fetch(`${API_BASE}${api.household.create.path}`, {
        method: api.household.create.method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
        credentials: "include",
      });
      if (!res.ok) throw new Error("Failed to add family member");
      return api.household.create.responses[201].parse(await res.json());
    },
    onSuccess: (profile) => {
      queryClient.invalidateQueries({ queryKey: [api.household.list.path] });
      toast({ title: `${profile.name} added to Household Shield` });
    },
    onError: (error: Error) => {
      toast({ variant: "destructive", title: "Error", description: error.message });
    },
  });

  const update = useMutation({
    mutationFn: async ({
      id,
      data,
    }: {
      id: number;
      data: Partial<InsertHouseholdProfile>;
    }) => {
      const url = buildUrl(api.household.update.path, { id });
      const res = await fetch(`${API_BASE}${url}`, {
        method: api.household.update.method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
        credentials: "include",
      });
      if (!res.ok) throw new Error("Failed to update profile");
      return api.household.update.responses[200].parse(await res.json());
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [api.household.list.path] });
    },
  });

  const remove = useMutation({
    mutationFn: async (id: number) => {
      const url = buildUrl(api.household.remove.path, { id });
      const res = await fetch(`${API_BASE}${url}`, {
        method: api.household.remove.method,
        credentials: "include",
      });
      if (!res.ok) throw new Error("Failed to delete profile");
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [api.household.list.path] });
      toast({ title: "Profile removed" });
    },
  });

  return {
    profiles: list.data || [],
    isLoading: list.isLoading,
    create,
    update,
    remove,
  };
}
