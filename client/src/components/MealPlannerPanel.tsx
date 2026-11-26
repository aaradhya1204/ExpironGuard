import { useState } from "react";
import { useAuth } from "@/hooks/use-auth";
import { useAiFeatures } from "@/hooks/use-ai";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { CalendarDays, Loader2, Save, Sparkles, Target } from "lucide-react";

export function MealPlannerPanel() {
  const { user, updateGoals } = useAuth();
  const { mealPlan, cachedMealPlan } = useAiFeatures();
  const activePlan = mealPlan.data ?? cachedMealPlan;

  const [calories, setCalories] = useState<number>(user?.dailyCalorieGoal ?? 2000);
  const [protein, setProtein] = useState<number>(user?.dailyProteinGoal ?? 90);

  const handleSaveAndGenerate = () => {
    updateGoals.mutate({ dailyCalorieGoal: calories, dailyProteinGoal: protein });
    mealPlan.mutate({ dailyCalorieGoal: calories, dailyProteinGoal: protein });
  };

  return (
    <Card className="p-5 sm:p-6 bg-white border border-slate-200/80 shadow-sm space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-indigo-100 text-indigo-700 flex items-center justify-center">
            <CalendarDays className="w-6 h-6" />
          </div>
          <div>
            <h3 className="font-display font-bold text-xl text-slate-900">
              Smart Macro & Expiry 3-Day Meal Planner
            </h3>
            <p className="text-xs text-slate-500">
              Builds a 3-day plan around consuming your soonest-expiring groceries while hitting calorie & protein targets.
            </p>
          </div>
        </div>
      </div>

      {/* Macro Targets Bar */}
      <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 flex flex-wrap items-end gap-4">
        <div>
          <label className="text-xs font-semibold text-slate-700 flex items-center gap-1 mb-1">
            <Target className="w-3.5 h-3.5 text-indigo-600" />
            Daily Calories (kcal)
          </label>
          <Input
            type="number"
            min={800}
            max={6000}
            value={calories}
            onChange={(e) => setCalories(Number(e.target.value) || 2000)}
            className="w-36 bg-white"
          />
        </div>
        <div>
          <label className="text-xs font-semibold text-slate-700 block mb-1">
            Daily Protein (g)
          </label>
          <Input
            type="number"
            min={20}
            max={350}
            value={protein}
            onChange={(e) => setProtein(Number(e.target.value) || 90)}
            className="w-32 bg-white"
          />
        </div>
        <div className="flex gap-2">
          <Button
            type="button"
            variant="outline"
            disabled={updateGoals.isPending}
            onClick={() =>
              updateGoals.mutate({
                dailyCalorieGoal: calories,
                dailyProteinGoal: protein,
              })
            }
          >
            <Save className="w-4 h-4 mr-1.5" />
            Save Targets
          </Button>
          <Button
            type="button"
            disabled={mealPlan.isPending}
            onClick={handleSaveAndGenerate}
            className="bg-indigo-600 hover:bg-indigo-700 text-white"
          >
            {mealPlan.isPending ? (
              <>
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                Planning 3 Days...
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4 mr-2" />
                Generate 3-Day Rescue Plan
              </>
            )}
          </Button>
        </div>
      </div>

      {/* 3-Day Plan Cards */}
      {activePlan && (
        <div className="grid gap-4 lg:grid-cols-3">
          {activePlan.days.map((day) => {
            const calPct = Math.min(100, Math.round((day.totalCalories / calories) * 100));
            const protPct = Math.min(100, Math.round((day.totalProteinG / protein) * 100));

            return (
              <div
                key={day.day}
                className="rounded-2xl border border-slate-200 bg-slate-50/60 p-4 space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <h4 className="font-display font-bold text-base text-slate-900">
                    {day.label}
                  </h4>
                  <Badge variant="outline" className="text-[10px] shrink-0 bg-white">
                    {activePlan.source === "nvidia" ? "NVIDIA AI" : "Macro Plan"}
                  </Badge>
                </div>

                {/* Macro Progress Bars */}
                <div className="space-y-1.5 bg-white rounded-xl p-2.5 border border-slate-200 text-[11px]">
                  <div>
                    <div className="flex justify-between font-medium text-slate-700 mb-0.5">
                      <span>Calories</span>
                      <span>
                        {day.totalCalories} / {calories} kcal
                      </span>
                    </div>
                    <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-indigo-600 rounded-full"
                        style={{ width: `${calPct}%` }}
                      />
                    </div>
                  </div>
                  <div>
                    <div className="flex justify-between font-medium text-slate-700 mb-0.5">
                      <span>Protein</span>
                      <span>
                        {day.totalProteinG}g / {protein}g
                      </span>
                    </div>
                    <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-emerald-600 rounded-full"
                        style={{ width: `${protPct}%` }}
                      />
                    </div>
                  </div>
                </div>

                {/* Meals */}
                <div className="space-y-2">
                  {day.meals.map((meal: any, idx: number) => (
                    <div
                      key={idx}
                      className="bg-white rounded-xl border border-slate-200 p-3 space-y-1"
                    >
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-bold uppercase tracking-wider text-indigo-700">
                          {meal.slot}
                        </span>
                        <span className="text-slate-500 font-medium">
                          {meal.calories} kcal • {meal.proteinG}g P
                        </span>
                      </div>
                      <div className="font-semibold text-xs text-slate-900">
                        {meal.name}
                      </div>
                      <div className="text-[11px] text-slate-500">{meal.note}</div>
                      {meal.usesExpiringItems.length > 0 && (
                        <div className="flex flex-wrap gap-1 pt-1">
                          {meal.usesExpiringItems.map((it: string) => (
                            <span
                              key={it}
                              className="text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 px-2 py-0.5 rounded-full"
                            >
                              Rescues: {it}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </Card>
  );
}
