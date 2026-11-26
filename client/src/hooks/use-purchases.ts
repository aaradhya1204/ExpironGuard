import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api, buildUrl, type StorageState } from "@shared/routes";
import { useToast } from "@/hooks/use-toast";
import { API_BASE } from "@/lib/api-base";

export function usePurchases() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const list = useQuery({
    queryKey: [api.purchases.list.path],
    queryFn: async () => {
      const res = await fetch(`${API_BASE}${api.purchases.list.path}`, { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch pantry items");
      return api.purchases.list.responses[200].parse(await res.json());
    },
  });

  const create = useMutation({
    mutationFn: async (productIds: number[]) => {
      const res = await fetch(`${API_BASE}${api.purchases.create.path}`, {
        method: api.purchases.create.method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ productIds }),
        credentials: "include",
      });
      if (!res.ok) throw new Error("Failed to save items to pantry");
      return api.purchases.create.responses[201].parse(await res.json());
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [api.purchases.list.path] });
      toast({
        title: "Added to Smart Pantry",
        description: "Items saved to your purchase history & Eat Me First heatmap",
      });
    },
    onError: (error: Error) => {
      toast({ variant: "destructive", title: "Save failed", description: error.message });
    },
  });

  const updateStorage = useMutation({
    mutationFn: async ({ id, storageState }: { id: number; storageState: StorageState }) => {
      const url = buildUrl(api.purchases.updateStorage.path, { id });
      const res = await fetch(`${API_BASE}${url}`, {
        method: api.purchases.updateStorage.method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ storageState }),
        credentials: "include",
      });
      if (!res.ok) throw new Error("Failed to update storage timer");
      return api.purchases.updateStorage.responses[200].parse(await res.json());
    },
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: [api.purchases.list.path] });
      const label =
        updated.purchase.storageState === "opened"
          ? "Opened timer started"
          : updated.purchase.storageState === "frozen"
          ? "Moved to Freezer (shelf life extended)"
          : "Reset to Sealed";
      toast({ title: updated.product.name, description: label });
    },
    onError: (error: Error) => {
      toast({ variant: "destructive", title: "Timer update failed", description: error.message });
    },
  });

  const remove = useMutation({
    mutationFn: async ({
      id,
      outcome = "ate",
    }: {
      id: number;
      outcome?: "ate" | "wasted" | "delete";
    }) => {
      const url = `${buildUrl(api.purchases.remove.path, { id })}?outcome=${outcome}`;
      const res = await fetch(`${API_BASE}${url}`, {
        method: api.purchases.remove.method,
        credentials: "include",
      });
      if (!res.ok) throw new Error("Failed to delete item from purchase history");
      return api.purchases.remove.responses[200].parse(await res.json());
    },
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: [api.purchases.list.path] });
      queryClient.invalidateQueries({ queryKey: [api.auth.me.path] });
      toast({
        title:
          res.outcome === "ate"
            ? "Marked eaten & removed from history"
            : res.outcome === "wasted"
            ? "Logged waste & removed from history"
            : "Deleted from purchase history",
      });
    },
    onError: (error: Error) => {
      toast({ variant: "destructive", title: "Delete failed", description: error.message });
    },
  });

  const seedDemo = useMutation({
    mutationFn: async () => {
      const res = await fetch(`${API_BASE}${api.purchases.seedDemo.path}`, {
        method: api.purchases.seedDemo.method,
        credentials: "include",
      });
      if (!res.ok) throw new Error("Failed to load sample pantry");
      return api.purchases.seedDemo.responses[201].parse(await res.json());
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [api.purchases.list.path] });
      toast({ title: "Sample fridge loaded!" });
    },
  });

  return {
    purchases: list.data,
    isLoading: list.isLoading,
    create,
    updateStorage,
    remove,
    seedDemo,
  };
}
