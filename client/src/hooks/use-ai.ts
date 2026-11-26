import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@shared/routes";
import { useToast } from "@/hooks/use-toast";
import { API_BASE } from "@/lib/api-base";

export function useAiStatus() {
  return useQuery({
    queryKey: [api.ai.status.path],
    queryFn: async () => {
      const res = await fetch(`${API_BASE}${api.ai.status.path}`, { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch AI status");
      return api.ai.status.responses[200].parse(await res.json());
    },
  });
}

export function useAiFeatures() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const analyzeLabel = useMutation({
    mutationFn: async (productId: number) => {
      const res = await fetch(`${API_BASE}${api.ai.analyzeLabel.path}`, {
        method: api.ai.analyzeLabel.method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ productId }),
        credentials: "include",
      });
      if (!res.ok) throw new Error("Failed to audit product label");
      return api.ai.analyzeLabel.responses[200].parse(await res.json());
    },
  });

  const voiceCommand = useMutation({
    mutationFn: async (transcript: string) => {
      const res = await fetch(`${API_BASE}${api.ai.voiceCommand.path}`, {
        method: api.ai.voiceCommand.method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ transcript }),
        credentials: "include",
      });
      if (!res.ok) throw new Error("Voice command could not be processed");
      return api.ai.voiceCommand.responses[200].parse(await res.json());
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: [api.purchases.list.path] });
      queryClient.invalidateQueries({ queryKey: [api.auth.me.path] });
      toast({
        title: "Voice Kitchen Update",
        description: data.summary,
      });
    },
    onError: (err: Error) => {
      toast({ variant: "destructive", title: "Voice error", description: err.message });
    },
  });

  const cachedRecipesQuery = useQuery({
    queryKey: [api.ai.rescueRecipes.path],
    queryFn: () => null as any,
    enabled: false,
    staleTime: Infinity,
  });

  const rescueRecipes = useMutation({
    mutationFn: async (input: {
      appliance: "any" | "tawa" | "microwave" | "air_fryer" | "no_cook";
      purchaseIds?: number[];
    }) => {
      const res = await fetch(`${API_BASE}${api.ai.rescueRecipes.path}`, {
        method: api.ai.rescueRecipes.method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
        credentials: "include",
      });
      if (!res.ok) throw new Error("Failed to generate rescue recipes");
      return api.ai.rescueRecipes.responses[200].parse(await res.json());
    },
    onSuccess: (data) => {
      queryClient.setQueryData([api.ai.rescueRecipes.path], data);
    },
  });

  const cachedMealPlanQuery = useQuery({
    queryKey: [api.ai.mealPlan.path],
    queryFn: () => null as any,
    enabled: false,
    staleTime: Infinity,
  });

  const mealPlan = useMutation({
    mutationFn: async (input?: { dailyCalorieGoal?: number; dailyProteinGoal?: number }) => {
      const res = await fetch(`${API_BASE}${api.ai.mealPlan.path}`, {
        method: api.ai.mealPlan.method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input || {}),
        credentials: "include",
      });
      if (!res.ok) throw new Error("Failed to generate 3-day meal plan");
      return api.ai.mealPlan.responses[200].parse(await res.json());
    },
    onSuccess: (data) => {
      queryClient.setQueryData([api.ai.mealPlan.path], data);
    },
  });

  return {
    analyzeLabel,
    voiceCommand,
    rescueRecipes,
    cachedRecipes: cachedRecipesQuery.data as
      | { source: "nvidia" | "local"; focusItems: string[]; recipes: any[] }
      | undefined,
    mealPlan,
    cachedMealPlan: cachedMealPlanQuery.data as
      | { source: "nvidia" | "local"; days: any[] }
      | undefined,
  };
}
