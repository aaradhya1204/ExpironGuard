import { useEffect, useState } from "react";
import { useAiFeatures } from "@/hooks/use-ai";
import type { Product, Purchase } from "@shared/schema";
import { getDaysRemaining, getEffectiveExpiryForPurchase } from "@shared/intelligence";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  ChefHat,
  Flame,
  Loader2,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Timer,
} from "lucide-react";

interface RescueChefPanelProps {
  purchases: Array<{ purchase: Purchase; product: Product }>;
}

const APPLIANCES = [
  { id: "any", label: "Any Appliance" },
  { id: "tawa", label: "Tawa / Pan" },
  { id: "microwave", label: "Microwave" },
  { id: "air_fryer", label: "Air-Fryer" },
  { id: "no_cook", label: "No-Cook / Blender" },
] as const;

function StepTimer({ seconds }: { seconds: number }) {
  const [remaining, setRemaining] = useState(seconds);
  const [running, setRunning] = useState(false);

  useEffect(() => {
    if (!running || remaining <= 0) return;
    const id = setInterval(() => {
      setRemaining((r) => {
        if (r <= 1) {
          setRunning(false);
          return 0;
        }
        return r - 1;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [running, remaining]);

  const mins = Math.floor(remaining / 60);
  const secs = remaining % 60;
  const formatted = `${mins}:${secs.toString().padStart(2, "0")}`;

  return (
    <div className="inline-flex items-center gap-1.5 bg-slate-900 text-white px-2.5 py-1 rounded-full text-xs font-mono">
      <Timer className="w-3.5 h-3.5 text-emerald-400" />
      <span className={remaining === 0 ? "text-emerald-400 font-bold" : ""}>
        {remaining === 0 ? "Done!" : formatted}
      </span>
      <button
        type="button"
        onClick={() => setRunning((r) => !r)}
        className="hover:text-emerald-300 p-0.5"
        title={running ? "Pause timer" : "Start timer"}
      >
        {running ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
      </button>
      <button
        type="button"
        onClick={() => {
          setRunning(false);
          setRemaining(seconds);
        }}
        className="hover:text-amber-300 p-0.5"
        title="Reset timer"
      >
        <RotateCcw className="w-3 h-3" />
      </button>
    </div>
  );
}

export function RescueChefPanel({ purchases }: RescueChefPanelProps) {
  const [appliance, setAppliance] = useState<(typeof APPLIANCES)[number]["id"]>("any");
  const { rescueRecipes, cachedRecipes } = useAiFeatures();
  const activeRecipes = rescueRecipes.data ?? cachedRecipes;

  const urgentItems = [...purchases]
    .filter((i) => getDaysRemaining(getEffectiveExpiryForPurchase(i.purchase, i.product)) >= 0)
    .sort((a, b) => {
      return (
        getDaysRemaining(getEffectiveExpiryForPurchase(a.purchase, a.product)) -
        getDaysRemaining(getEffectiveExpiryForPurchase(b.purchase, b.product))
      );
    })
    .slice(0, 4);

  return (
    <Card className="p-5 sm:p-6 bg-white border border-slate-200/80 shadow-sm space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-amber-100 text-amber-700 flex items-center justify-center">
            <ChefHat className="w-6 h-6" />
          </div>
          <div>
            <h3 className="font-display font-bold text-xl text-slate-900">
              AI “Rescue My Fridge” Chef
            </h3>
            <p className="text-xs text-slate-500">
              Auto-picks your 2–4 items closest to expiry and builds 15-minute recipes respecting your Family Shield.
            </p>
          </div>
        </div>

        <Button
          disabled={urgentItems.length === 0 || rescueRecipes.isPending}
          onClick={() => rescueRecipes.mutate({ appliance })}
          className="bg-amber-500 hover:bg-amber-600 text-white shadow-sm"
        >
          {rescueRecipes.isPending ? (
            <>
              <Loader2 className="w-4 h-4 mr-2 animate-spin" />
              Cooking Ideas...
            </>
          ) : (
            <>
              <Sparkles className="w-4 h-4 mr-2" />
              Generate 15-Min Rescue Recipes
            </>
          )}
        </Button>
      </div>

      {/* Urgent Items Preview */}
      <div className="bg-amber-50/70 border border-amber-200/80 rounded-xl p-3.5 space-y-2">
        <div className="text-xs font-bold text-amber-900 flex items-center gap-1.5">
          <Flame className="w-3.5 h-3.5 text-amber-600" />
          Soonest-to-Expire Spotlight ({urgentItems.length} items ready to rescue):
        </div>
        {urgentItems.length === 0 ? (
          <p className="text-xs text-amber-800">
            No active non-expired items in your pantry right now. Scan items in Smart Trolley or load sample fridge!
          </p>
        ) : (
          <div className="flex flex-wrap gap-1.5">
            {urgentItems.map(({ purchase, product }) => {
              const days = getDaysRemaining(
                getEffectiveExpiryForPurchase(purchase, product)
              );
              return (
                <Badge
                  key={purchase.id}
                  variant="outline"
                  className="bg-white border-amber-300 text-amber-950"
                >
                  {product.name} ({days === 0 ? "Today" : `${days}d left`})
                </Badge>
              );
            })}
          </div>
        )}
      </div>

      {/* Appliance Filter */}
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-xs font-semibold text-slate-600 mr-1">Appliance:</span>
        {APPLIANCES.map((app) => (
          <button
            key={app.id}
            type="button"
            onClick={() => setAppliance(app.id)}
            className={`text-xs px-3 py-1.5 rounded-full border transition-colors ${
              appliance === app.id
                ? "bg-slate-900 text-white border-slate-900 font-semibold"
                : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
            }`}
          >
            {app.label}
          </button>
        ))}
      </div>

      {/* Generated Recipes */}
      {activeRecipes && (
        <div className="grid gap-4 md:grid-cols-2">
          {activeRecipes.recipes.map((recipe) => (
            <div
              key={recipe.id}
              className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h4 className="font-display font-bold text-base text-slate-900">
                    {recipe.title}
                  </h4>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {recipe.prepMinutes} mins • {recipe.appliance} • {recipe.calories} kcal •{" "}
                    {recipe.proteinG}g protein
                  </p>
                </div>
                <Badge className="bg-emerald-600 text-white text-[10px]">
                  {activeRecipes.source === "nvidia" ? "NVIDIA AI" : "Smart Chef"}
                </Badge>
              </div>

              <div className="text-[11px] text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-2.5 py-1.5 font-medium">
                {recipe.dietNote}
              </div>

              <div className="flex flex-wrap gap-1">
                {recipe.usedPantryItems.map((item: string) => (
                  <span
                    key={item}
                    className="text-[11px] bg-amber-100 text-amber-900 px-2 py-0.5 rounded-full font-medium"
                  >
                    Rescues: {item}
                  </span>
                ))}
              </div>

              {recipe.extraIngredients.length > 0 && (
                <div className="text-xs text-slate-600">
                  <span className="font-semibold">Pantry staples:</span>{" "}
                  {recipe.extraIngredients.join(", ")}
                </div>
              )}

              <ol className="space-y-2.5 pt-1">
                {recipe.steps.map((step: { instruction: string; timerSeconds?: number }, i: number) => (
                  <li
                    key={i}
                    className="bg-white border border-slate-200 rounded-xl p-2.5 text-xs space-y-1.5"
                  >
                    <div className="text-slate-800 leading-relaxed">
                      <span className="font-bold text-emerald-700 mr-1.5">
                        Step {i + 1}:
                      </span>
                      {step.instruction}
                    </div>
                    {step.timerSeconds ? (
                      <StepTimer seconds={step.timerSeconds} />
                    ) : null}
                  </li>
                ))}
              </ol>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}
