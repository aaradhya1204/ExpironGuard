import { useMemo, useState } from "react";
import { usePurchases } from "@/hooks/use-purchases";
import { useHousehold } from "@/hooks/use-household";
import { useAuth } from "@/hooks/use-auth";
import { useAiStatus } from "@/hooks/use-ai";
import {
  getDaysRemaining,
  getEffectiveExpiryForPurchase,
  getUrgencyTier,
  type UrgencyTier,
} from "@shared/intelligence";
import { PantryHeatmapCard } from "@/components/PantryHeatmapCard";
import { VoiceKitchenBar } from "@/components/VoiceKitchenBar";
import { RescueChefPanel } from "@/components/RescueChefPanel";
import { MealPlannerPanel } from "@/components/MealPlannerPanel";
import { HouseholdShieldPanel } from "@/components/HouseholdShieldPanel";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  CalendarDays,
  ChefHat,
  Flame,
  Leaf,
  Search,
  Shield,
  ShoppingBag,
  Sparkles,
} from "lucide-react";
import { Link } from "wouter";

const TIER_FILTERS: Array<{ id: "all" | UrgencyTier; label: string; dot: string }> = [
  { id: "all", label: "All Items", dot: "bg-slate-500" },
  { id: "expired", label: "Expired", dot: "bg-red-700" },
  { id: "today", label: "Eat Today", dot: "bg-red-500" },
  { id: "soon", label: "Next 48h", dot: "bg-amber-500" },
  { id: "week", label: "This Week", dot: "bg-emerald-600" },
  { id: "fresh", label: "Fresh / Frozen", dot: "bg-teal-600" },
];

export default function UserDashboard() {
  const { user } = useAuth();
  const { purchases, isLoading, updateStorage, remove, seedDemo } = usePurchases();
  const { profiles } = useHousehold();
  const { data: aiStatus } = useAiStatus();

  const [searchTerm, setSearchTerm] = useState("");
  const [tierFilter, setTierFilter] = useState<"all" | UrgencyTier>("all");

  const sortedAndFiltered = useMemo(() => {
    const items = [...(purchases || [])];

    items.sort((a, b) => {
      const da = getDaysRemaining(
        getEffectiveExpiryForPurchase(a.purchase, a.product)
      );
      const db = getDaysRemaining(
        getEffectiveExpiryForPurchase(b.purchase, b.product)
      );
      return da - db;
    });

    return items.filter(({ purchase, product }) => {
      const matchesSearch = product.name
        .toLowerCase()
        .includes(searchTerm.toLowerCase());
      if (!matchesSearch) return false;

      if (tierFilter === "all") return true;
      const days = getDaysRemaining(
        getEffectiveExpiryForPurchase(purchase, product)
      );
      return getUrgencyTier(days) === tierFilter;
    });
  }, [purchases, searchTerm, tierFilter]);

  const counts = useMemo(() => {
    const map: Record<UrgencyTier, number> = {
      expired: 0,
      today: 0,
      soon: 0,
      week: 0,
      fresh: 0,
    };
    for (const { purchase, product } of purchases || []) {
      const days = getDaysRemaining(
        getEffectiveExpiryForPurchase(purchase, product)
      );
      map[getUrgencyTier(days)] += 1;
    }
    return map;
  }, [purchases]);

  return (
    <div className="min-h-screen bg-slate-50 pb-20">
      {/* Header */}
      <header className="bg-white border-b border-slate-200/80 pt-7 pb-8 px-4 sm:px-6 lg:px-8">
        <div className="max-w-7xl mx-auto flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2 mb-1.5">
              <Badge className="bg-emerald-600 text-white">ExpironGuard v2.0</Badge>
              <Badge
                variant="outline"
                className={
                  aiStatus?.nvidiaConfigured
                    ? "border-indigo-300 bg-indigo-50 text-indigo-700"
                    : "border-slate-300 bg-slate-50 text-slate-600"
                }
              >
                <Sparkles className="w-3 h-3 mr-1" />
                {aiStatus?.nvidiaConfigured
                  ? "NVIDIA AI Connected"
                  : "Smart Engine Mode"}
              </Badge>
            </div>
            <h1 className="text-3xl font-display font-bold text-slate-900">
              Smart Pantry & Eat Me First
            </h1>
            <p className="text-sm text-slate-500 mt-0.5">
              Dynamic Opened/Frozen timers, voice updates, family allergy shield, and 1-tap delete once eaten.
            </p>
          </div>

          {/* Stats */}
          <div className="flex flex-wrap gap-3">
            <div className="bg-emerald-50 border border-emerald-200 rounded-2xl px-4 py-2.5 flex items-center gap-2.5">
              <Leaf className="w-5 h-5 text-emerald-600" />
              <div>
                <div className="text-lg font-bold text-emerald-900 leading-none">
                  {user?.itemsRescued ?? 0}
                </div>
                <div className="text-[11px] text-emerald-700 font-medium">
                  Items Eaten / Rescued
                </div>
              </div>
            </div>
            <div className="bg-red-50 border border-red-200 rounded-2xl px-4 py-2.5 flex items-center gap-2.5">
              <Flame className="w-5 h-5 text-red-600" />
              <div>
                <div className="text-lg font-bold text-red-900 leading-none">
                  {counts.today + counts.expired}
                </div>
                <div className="text-[11px] text-red-700 font-medium">
                  Urgent / Eat Today
                </div>
              </div>
            </div>
            <div className="bg-slate-100 border border-slate-200 rounded-2xl px-4 py-2.5 flex items-center gap-2.5">
              <Shield className="w-5 h-5 text-slate-700" />
              <div>
                <div className="text-lg font-bold text-slate-900 leading-none">
                  {profiles.filter((p) => p.isActive).length}
                </div>
                <div className="text-[11px] text-slate-600 font-medium">
                  Active Family Profiles
                </div>
              </div>
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-6 space-y-6">
        <Tabs defaultValue="heatmap" className="space-y-6">
          <TabsList className="grid grid-cols-2 sm:grid-cols-4 h-auto p-1 bg-white border border-slate-200 rounded-2xl shadow-sm">
            <TabsTrigger
              value="heatmap"
              className="py-2.5 rounded-xl data-[state=active]:bg-slate-900 data-[state=active]:text-white text-xs sm:text-sm font-semibold"
            >
              <Flame className="w-4 h-4 mr-1.5" />
              Eat Me First ({purchases?.length ?? 0})
            </TabsTrigger>
            <TabsTrigger
              value="chef"
              className="py-2.5 rounded-xl data-[state=active]:bg-amber-500 data-[state=active]:text-white text-xs sm:text-sm font-semibold"
            >
              <ChefHat className="w-4 h-4 mr-1.5" />
              Rescue Chef
            </TabsTrigger>
            <TabsTrigger
              value="planner"
              className="py-2.5 rounded-xl data-[state=active]:bg-indigo-600 data-[state=active]:text-white text-xs sm:text-sm font-semibold"
            >
              <CalendarDays className="w-4 h-4 mr-1.5" />
              3-Day Planner
            </TabsTrigger>
            <TabsTrigger
              value="shield"
              className="py-2.5 rounded-xl data-[state=active]:bg-emerald-600 data-[state=active]:text-white text-xs sm:text-sm font-semibold"
            >
              <Shield className="w-4 h-4 mr-1.5" />
              Household Shield
            </TabsTrigger>
          </TabsList>

          {/* TAB 1: EAT ME FIRST HEATMAP + VOICE */}
          <TabsContent value="heatmap" className="space-y-6">
            <VoiceKitchenBar />

            {/* Priority Heatmap Filter Strip + Search */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="flex flex-wrap gap-1.5">
                {TIER_FILTERS.map((t) => {
                  const count =
                    t.id === "all" ? purchases?.length ?? 0 : counts[t.id];
                  const active = tierFilter === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setTierFilter(t.id)}
                      className={`inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-full border transition-all ${
                        active
                          ? "bg-slate-900 text-white border-slate-900 shadow-sm"
                          : "bg-white text-slate-700 border-slate-200 hover:bg-slate-100"
                      }`}
                    >
                      <span className={`w-2 h-2 rounded-full ${t.dot}`} />
                      {t.label} ({count})
                    </button>
                  );
                })}
              </div>

              <div className="relative w-full md:w-72">
                <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <Input
                  placeholder="Search pantry & history..."
                  className="pl-9 bg-white"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                />
              </div>
            </div>

            {isLoading ? (
              <div className="grid gap-5 md:grid-cols-2">
                {[1, 2, 3, 4].map((i) => (
                  <Skeleton key={i} className="h-[240px] rounded-2xl" />
                ))}
              </div>
            ) : sortedAndFiltered.length > 0 ? (
              <div className="grid gap-5 md:grid-cols-2">
                {sortedAndFiltered.map(({ purchase, product }) => (
                  <PantryHeatmapCard
                    key={purchase.id}
                    purchase={purchase}
                    product={product}
                    profiles={profiles}
                    isUpdating={
                      updateStorage.isPending || remove.isPending
                    }
                    onChangeStorage={(purchaseId, storageState) =>
                      updateStorage.mutate({ id: purchaseId, storageState })
                    }
                    onDeletePurchase={(purchaseId, outcome) =>
                      remove.mutate({ id: purchaseId, outcome })
                    }
                  />
                ))}
              </div>
            ) : (
              <div className="text-center py-16 bg-white rounded-3xl shadow-sm border border-dashed border-slate-300 space-y-4">
                <ShoppingBag className="mx-auto h-14 w-14 text-slate-300" />
                <div>
                  <h3 className="text-xl font-bold text-slate-900">
                    {purchases && purchases.length > 0
                      ? "No items match this urgency filter"
                      : "Your pantry & purchase history is empty"}
                  </h3>
                  <p className="text-sm text-slate-500 mt-1 max-w-md mx-auto">
                    Scan products in Smart Trolley to check labels & add them here, or load sample fridge items to test v2 features right away.
                  </p>
                </div>
                <div className="flex flex-wrap justify-center gap-3">
                  <Link href="/trolley">
                    <Button>Open Smart Label Scanner</Button>
                  </Link>
                  {(!purchases || purchases.length === 0) && (
                    <Button
                      variant="outline"
                      disabled={seedDemo.isPending}
                      onClick={() => seedDemo.mutate()}
                    >
                      {seedDemo.isPending ? "Loading..." : "Load Sample Fridge"}
                    </Button>
                  )}
                </div>
              </div>
            )}
          </TabsContent>

          {/* TAB 2: RESCUE CHEF */}
          <TabsContent value="chef">
            <RescueChefPanel purchases={purchases || []} />
          </TabsContent>

          {/* TAB 3: 3-DAY MACRO PLANNER */}
          <TabsContent value="planner">
            <MealPlannerPanel />
          </TabsContent>

          {/* TAB 4: HOUSEHOLD SHIELD */}
          <TabsContent value="shield">
            <HouseholdShieldPanel />
          </TabsContent>
        </Tabs>
      </main>
    </div>
  );
}
