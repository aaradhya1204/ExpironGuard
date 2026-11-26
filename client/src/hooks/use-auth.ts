import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, type LoginRequest } from "@shared/routes";
import { useToast } from "@/hooks/use-toast";
import { useLocation } from "wouter";
import { API_BASE } from "@/lib/api-base";

export function useAuth() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [, setLocation] = useLocation();

  const userQuery = useQuery({
    queryKey: [api.auth.me.path],
    queryFn: async () => {
      const res = await fetch(`${API_BASE}${api.auth.me.path}`, { credentials: "include" });
      if (res.status === 401) return null;
      if (!res.ok) throw new Error("Failed to fetch user");
      return api.auth.me.responses[200].parse(await res.json());
    },
    retry: false,
  });

  const loginMutation = useMutation({
    mutationFn: async (credentials: LoginRequest & { role: "admin" | "user" }) => {
      const res = await fetch(`${API_BASE}${api.auth.login.path}`, {
        method: api.auth.login.method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(credentials),
        credentials: "include",
      });

      if (!res.ok) {
        if (res.status === 401) {
          throw new Error("Invalid credentials");
        }
        throw new Error("Login failed");
      }
      return api.auth.login.responses[200].parse(await res.json());
    },
    onSuccess: (user) => {
      queryClient.setQueryData([api.auth.me.path], user);
      toast({
        title: "Welcome to ExpironGuard v2.0!",
        description: `Logged in as ${user.username}`,
      });
      if (user.role === "admin") setLocation("/admin");
      else setLocation("/dashboard");
    },
    onError: (error: Error) => {
      toast({
        variant: "destructive",
        title: "Login failed",
        description: error.message,
      });
    },
  });

  const updateGoals = useMutation({
    mutationFn: async (goals: { dailyCalorieGoal: number; dailyProteinGoal: number }) => {
      const res = await fetch(`${API_BASE}${api.auth.updateGoals.path}`, {
        method: api.auth.updateGoals.method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(goals),
        credentials: "include",
      });
      if (!res.ok) throw new Error("Failed to update macro targets");
      return api.auth.updateGoals.responses[200].parse(await res.json());
    },
    onSuccess: (user) => {
      queryClient.setQueryData([api.auth.me.path], user);
      toast({ title: "Daily macro goals saved" });
    },
    onError: (error: Error) => {
      toast({ variant: "destructive", title: "Error", description: error.message });
    },
  });

  const logoutMutation = useMutation({
    mutationFn: async () => {
      await fetch(`${API_BASE}${api.auth.logout.path}`, {
        method: api.auth.logout.method,
        credentials: "include",
      });
    },
    onSuccess: () => {
      queryClient.setQueryData([api.auth.me.path], null);
      queryClient.removeQueries({ queryKey: [api.ai.rescueRecipes.path] });
      queryClient.removeQueries({ queryKey: [api.ai.mealPlan.path] });
      setLocation("/");
      toast({
        title: "Logged out",
        description: "See you next time!",
      });
    },
  });

  return {
    user: userQuery.data,
    isLoading: userQuery.isLoading,
    login: loginMutation.mutate,
    isLoggingIn: loginMutation.isPending,
    updateGoals,
    logout: logoutMutation.mutate,
  };
}
