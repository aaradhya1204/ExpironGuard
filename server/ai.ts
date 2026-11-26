import type { HouseholdProfile, Product } from "@shared/schema";
import type { PurchaseWithProduct } from "./storage";
import {
  analyzeLabel,
  evaluateHouseholdShield,
  getDaysRemaining,
  getEffectiveExpiryForPurchase,
} from "@shared/intelligence";
import type { MealPlanDay, RescueRecipe } from "@shared/routes";
import { z } from "zod";

const NVIDIA_BASE_URL =
  process.env.NVIDIA_BASE_URL ||
  "https://integrate.api.nvidia.com/v1/chat/completions";
const NVIDIA_MODEL =
  process.env.NVIDIA_MODEL || "nvidia/nemotron-3-ultra-550b-a55b";

export function isNvidiaConfigured(): boolean {
  return Boolean(process.env.NVIDIA_API_KEY?.trim());
}

export function getNvidiaModel(): string {
  return NVIDIA_MODEL;
}

function extractJsonBlock(text: string): unknown {
  const withoutThink = text.replace(/<think>[\s\S]*?<\/think>/gi, "").trim();
  const fenced = withoutThink.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : withoutThink;
  try {
    return JSON.parse(candidate);
  } catch {
    const startObj = candidate.indexOf("{");
    const endObj = candidate.lastIndexOf("}");
    if (startObj !== -1 && endObj > startObj) {
      return JSON.parse(candidate.slice(startObj, endObj + 1));
    }
    throw new Error("Could not parse JSON from NVIDIA response");
  }
}

async function callNvidiaJson<T>(
  systemPrompt: string,
  userPrompt: string,
  schema: z.ZodType<T>
): Promise<T | null> {
  const apiKey = process.env.NVIDIA_API_KEY?.trim();
  if (!apiKey) return null;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 60000);

  try {
    const res = await fetch(NVIDIA_BASE_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: NVIDIA_MODEL,
        temperature: 0.2,
        max_tokens: 2500,
        stream: true,
        chat_template_kwargs: { enable_thinking: false },
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt },
        ],
      }),
      signal: controller.signal,
    });

    if (!res.ok || !res.body) {
      console.warn(`[NVIDIA AI] HTTP ${res.status} — using smart local fallback`);
      return null;
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let content = "";

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() || "";

      for (const line of lines) {
        const trimmedLine = line.trim();
        if (!trimmedLine.startsWith("data: ") || trimmedLine === "data: [DONE]") {
          continue;
        }
        try {
          const chunk = JSON.parse(trimmedLine.slice(6)) as {
            choices?: Array<{ delta?: { content?: string } }>;
          };
          const piece = chunk.choices?.[0]?.delta?.content;
          if (piece) content += piece;
        } catch {
          // Ignore partial/malformed SSE lines
        }
      }
    }

    if (!content) return null;

    const parsed = extractJsonBlock(content);
    return schema.parse(parsed);
  } catch (err) {
    console.warn("[NVIDIA AI] Falling back to smart local engine:", err);
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

// =======================================
// 1. DEEP LABEL BS DETECTOR AUDIT
// =======================================
const labelAuditSchema = z.object({
  aiDeepDive: z.string(),
  hiddenRedFlags: z.array(z.string()),
  cleanerSwap: z.string(),
});

export async function runAiLabelAudit(product: Product): Promise<{
  source: "nvidia" | "local";
  aiDeepDive: string;
  hiddenRedFlags: string[];
  cleanerSwap: string;
}> {
  const localAnalysis = analyzeLabel(product);

  const aiResult = await callNvidiaJson(
    "You are an unflinching food-label detective. Return ONLY valid JSON matching { aiDeepDive: string, hiddenRedFlags: string[], cleanerSwap: string }.",
    `Analyze this grocery product for deceptive packaging claims, hidden sugars/oils, and E-numbers:
Name: ${product.name}
Category: ${product.category}
Marketing Claims: ${(product.marketingClaims || []).join(", ") || "None"}
Ingredients: ${(product.ingredients || []).join(", ") || "Not listed"}
Nutrition: ${JSON.stringify(product.nutritionalInfo)}`,
    labelAuditSchema
  );

  if (aiResult) {
    return { source: "nvidia", ...aiResult };
  }

  const hiddenRedFlags = [
    ...localAnalysis.bsAlerts.map((b) => `${b.claim}: ${b.reality}`),
    ...localAnalysis.decodedAdditives.map(
      (d) => `${d.ingredient} (${d.plainName}): ${d.reason}`
    ),
  ];

  const cleanerSwap =
    localAnalysis.novaScore >= 4
      ? `Swap for a NOVA-1/2 whole-food alternative (e.g., plain ${product.category === "snacks" ? "roasted nuts or Greek yogurt with cocoa" : product.category === "pantry" ? "whole-wheat/millet noodles with homemade spice mix" : "unflavored whole ingredients"}) without emulsifiers or refined syrups.`
      : "Ingredients look straightforward—store properly and enjoy before expiry!";

  const aiDeepDive =
    hiddenRedFlags.length > 0
      ? `${product.name} scores Grade ${localAnalysis.healthGrade} (NOVA ${localAnalysis.novaScore}). Watch out for ${localAnalysis.decodedAdditives.length} industrial additives and ${localAnalysis.hiddenSugars.length + localAnalysis.hiddenFats.length} hidden refined sugars/oils.`
      : `${product.name} earns Grade ${localAnalysis.healthGrade} (NOVA ${localAnalysis.novaScore}) with transparent, minimally processed ingredients.`;

  return {
    source: "local",
    aiDeepDive,
    hiddenRedFlags,
    cleanerSwap,
  };
}

// =======================================
// 2. VOICE-FIRST KITCHEN MODE PARSER
// =======================================
const voiceIntentSchema = z.object({
  actions: z.array(
    z.object({
      action: z.enum(["consume", "open", "freeze", "waste"]),
      purchaseId: z.number(),
    })
  ),
});

export type VoiceActionResult = {
  action: "consume" | "open" | "freeze" | "waste" | "unmatched";
  purchaseId?: number;
  productName: string;
  detail: string;
};

function tokenize(str: string): string[] {
  return str
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 3);
}

function matchClauseToPurchase(
  clause: string,
  pantry: PurchaseWithProduct[]
): PurchaseWithProduct | null {
  const clauseLower = clause.toLowerCase();
  let best: { item: PurchaseWithProduct; score: number } | null = null;

  for (const item of pantry) {
    const tokens = tokenize(item.product.name);
    let score = 0;
    for (const tok of tokens) {
      if (clauseLower.includes(tok)) {
        score += tok.length;
      }
    }
    if (score > 0 && (!best || score > best.score)) {
      best = { item, score };
    }
  }
  return best ? best.item : null;
}

export async function parseVoiceCommands(
  transcript: string,
  pantry: PurchaseWithProduct[]
): Promise<{
  source: "nvidia" | "local";
  parsed: Array<{ action: "consume" | "open" | "freeze" | "waste"; purchaseId: number }>;
}> {
  if (pantry.length === 0) {
    return { source: "local", parsed: [] };
  }

  const pantrySnapshot = pantry.map((p) => ({
    purchaseId: p.purchase.id,
    name: p.product.name,
    storageState: p.purchase.storageState,
  }));

  const aiParsed = await callNvidiaJson(
    `You map spoken kitchen updates to pantry purchaseIds. Return ONLY valid JSON: { "actions": [{ "action": "consume" | "open" | "freeze" | "waste", "purchaseId": number }] }.
- "finished / ate / drank / done with / used up" -> "consume"
- "opened / unsealed / cracked" -> "open"
- "froze / put in freezer / freeze" -> "freeze"
- "threw away / spoiled / expired / wasted / tossed" -> "waste"`,
    `Spoken command: "${transcript}"\nCurrent pantry items:\n${JSON.stringify(pantrySnapshot)}`,
    voiceIntentSchema
  );

  if (aiParsed && aiParsed.actions.length > 0) {
    const validIds = new Set(pantry.map((p) => p.purchase.id));
    const filtered = aiParsed.actions.filter((a) => validIds.has(a.purchaseId));
    if (filtered.length > 0) {
      return { source: "nvidia", parsed: filtered };
    }
  }

  // Deterministic multi-clause local NLP fallback
  const clauses = transcript
    .split(/\b(?:and|then|also)\b|[,.;]/i)
    .map((c) => c.trim())
    .filter(Boolean);

  const actions: Array<{
    action: "consume" | "open" | "freeze" | "waste";
    purchaseId: number;
  }> = [];

  for (const clause of clauses) {
    const lower = clause.toLowerCase();
    let action: "consume" | "open" | "freeze" | "waste" | null = null;

    if (/\b(threw|throw|wasted|waste|spoiled|rotten|tossed|trash|discard)\b/.test(lower)) {
      action = "waste";
    } else if (/\b(froze|freeze|freezer|freezing)\b/.test(lower)) {
      action = "freeze";
    } else if (/\b(opened|open|unsealed|cracked)\b/.test(lower)) {
      action = "open";
    } else if (/\b(finished|finish|ate|eat|eaten|consumed|consume|drank|drink|done|used)\b/.test(lower)) {
      action = "consume";
    }

    if (!action) continue;
    const match = matchClauseToPurchase(clause, pantry);
    if (match && !actions.some((a) => a.purchaseId === match.purchase.id)) {
      actions.push({ action, purchaseId: match.purchase.id });
    }
  }

  return { source: "local", parsed: actions };
}

// =======================================
// 3. AI "RESCUE MY FRIDGE" CHEF
// =======================================
const recipesResponseSchema = z.object({
  recipes: z.array(
    z.object({
      id: z.string(),
      title: z.string(),
      prepMinutes: z.number(),
      appliance: z.string(),
      usedPantryItems: z.array(z.string()),
      extraIngredients: z.array(z.string()),
      calories: z.number(),
      proteinG: z.number(),
      dietNote: z.string(),
      steps: z.array(
        z.object({
          instruction: z.string(),
          timerSeconds: z.number().optional(),
        })
      ),
    })
  ),
});

function getDietarySummary(profiles: HouseholdProfile[]): string[] {
  const tags = new Set<string>();
  profiles.filter((p) => p.isActive).forEach((p) => p.dietaryTags.forEach((t) => tags.add(t)));
  return Array.from(tags);
}

export async function generateRescueRecipes(
  pantry: PurchaseWithProduct[],
  profiles: HouseholdProfile[],
  appliance: "any" | "tawa" | "microwave" | "air_fryer" | "no_cook",
  purchaseIds?: number[]
): Promise<{
  source: "nvidia" | "local";
  focusItems: string[];
  recipes: RescueRecipe[];
}> {
  const nonExpired = pantry
    .filter((item) => {
      if (purchaseIds && purchaseIds.length > 0) {
        return purchaseIds.includes(item.purchase.id);
      }
      const days = getDaysRemaining(
        getEffectiveExpiryForPurchase(item.purchase, item.product)
      );
      return days >= 0;
    })
    .sort((a, b) => {
      const da = getDaysRemaining(
        getEffectiveExpiryForPurchase(a.purchase, a.product)
      );
      const db = getDaysRemaining(
        getEffectiveExpiryForPurchase(b.purchase, b.product)
      );
      return da - db;
    });

  const targetItems = nonExpired.slice(0, 4);
  const focusItems = targetItems.map((i) => i.product.name);
  const dietTags = getDietarySummary(profiles);

  if (targetItems.length === 0) {
    return {
      source: "local",
      focusItems: [],
      recipes: [],
    };
  }

  const applianceLabelMap: Record<string, string> = {
    any: "Any kitchen appliance",
    tawa: "Tawa / Skillet",
    microwave: "Microwave",
    air_fryer: "Air-Fryer",
    no_cook: "No-Cook / Blender",
  };

  const aiRecipes = await callNvidiaJson(
    `You are a zero-waste quick-meal chef. Return ONLY valid JSON: { "recipes": [{ "id": string, "title": string, "prepMinutes": number, "appliance": string, "usedPantryItems": string[], "extraIngredients": string[], "calories": number, "proteinG": number, "dietNote": string, "steps": [{ "instruction": string, "timerSeconds"?: number }] }] }.
Generate 2 creative ~10–15 minute recipes using the expiring pantry items. Respect dietary rules strictly. Include timerSeconds on active cooking steps.`,
    `Expiring pantry items: ${targetItems
      .map(
        (i) =>
          `${i.product.name} (${getDaysRemaining(
            getEffectiveExpiryForPurchase(i.purchase, i.product)
          )} days left)`
      )
      .join(", ")}
Preferred appliance: ${applianceLabelMap[appliance]}
Household dietary rules to respect: ${dietTags.join(", ") || "None"}`,
    recipesResponseSchema
  );

  if (aiRecipes && aiRecipes.recipes.length > 0) {
    return { source: "nvidia", focusItems, recipes: aiRecipes.recipes };
  }

  // Smart ingredient-aware deterministic recipe generator
  const lowerNames = focusItems.map((n) => n.toLowerCase()).join(" ");
  const hasPaneer = /paneer|cheese|tofu/.test(lowerNames);
  const hasSpinach = /spinach|greens|palak|coriander/.test(lowerNames);
  const hasBread = /bread|bun|loaf/.test(lowerNames);
  const hasMilk = /milk|yogurt|curd|oats/.test(lowerNames);
  const isJain = dietTags.includes("jain");
  const isLactoseFree = dietTags.includes("lactose_free") || dietTags.includes("vegan");
  const isLowSodium = dietTags.includes("low_sodium");

  const dietNote =
    dietTags.length > 0
      ? `Adapted for: ${dietTags.map((t) => t.replace(/_/g, " ")).join(", ")}`
      : "Balanced everyday zero-waste rescue meal";

  const recipes: RescueRecipe[] = [];

  if ((hasPaneer || hasSpinach || hasBread) && appliance !== "no_cook") {
    const used = focusItems.filter((n) => /paneer|spinach|bread/i.test(n));
    const finalUsed = used.length > 0 ? used : focusItems.slice(0, 3);
    const title =
      appliance === "air_fryer"
        ? "Crispy Palak-Paneer Toasties (Air-Fryer)"
        : appliance === "microwave"
        ? "5-Min Mug Spinach Paneer Scramble"
        : "12-Min Palak-Paneer Crispy Toast Melt";

    recipes.push({
      id: "rescue-1",
      title,
      prepMinutes: appliance === "microwave" ? 6 : 12,
      appliance: applianceLabelMap[appliance],
      usedPantryItems: finalUsed,
      extraIngredients: [
        isJain ? "Cumin seeds & black pepper" : "Garlic clove & black pepper",
        isLowSodium ? "Lemon juice & herbs (no extra salt)" : "Pinch of salt & chili flakes",
        "1 tsp olive oil or ghee",
      ],
      calories: 390,
      proteinG: 22,
      dietNote,
      steps: [
        {
          instruction: `Finely chop ${hasSpinach ? "the baby spinach" : "your fresh greens"} and crumble ${hasPaneer ? "the paneer" : "protein base"} into a bowl with spices.`,
          timerSeconds: 120,
        },
        {
          instruction:
            appliance === "microwave"
              ? "Microwave the spiced filling covered for 90 seconds until wilted and hot."
              : appliance === "air_fryer"
              ? "Spoon mixture onto bread slices and air-fry at 180°C until golden and crisp."
              : "Toast on a hot tawa/pan with a drop of oil for 2 minutes per side until crisp.",
          timerSeconds: appliance === "microwave" ? 90 : 240,
        },
        {
          instruction: "Finish with fresh lemon squeeze and serve immediately while crunchy.",
        },
      ],
    });
  }

  if (hasMilk || recipes.length < 2) {
    const used = focusItems.filter((n) => /milk|bread|yogurt|oats|spinach/i.test(n));
    const finalUsed = used.length > 0 ? used : focusItems.slice(0, 2);
    recipes.push({
      id: "rescue-2",
      title:
        appliance === "no_cook"
          ? isLactoseFree
            ? "Green Power Pantry Bowl"
            : "5-Min Spiced Milk & Chia Smoothie Bowl"
          : hasMilk
          ? isLactoseFree
            ? "Green Power Pantry Bowl"
            : hasBread
            ? "10-Min Cinnamon Bread & Warm Milk Pudding Bowl"
            : "10-Min Warm Spiced Milk & Seed Comfort Bowl"
          : "Quick Savory Herb Skillet Hash",
      prepMinutes: 10,
      appliance:
        appliance === "no_cook" ? "No-Cook / Blender" : applianceLabelMap[appliance],
      usedPantryItems: finalUsed,
      extraIngredients: [
        "Cinnamon or mixed Italian herbs",
        "1 tbsp chia/flax seeds or roasted seeds",
      ],
      calories: 340,
      proteinG: 16,
      dietNote,
      steps: [
        {
          instruction: `Prep and cube ${finalUsed.join(" + ")} into bite-sized pieces.`,
          timerSeconds: 90,
        },
        {
          instruction:
            appliance === "no_cook"
              ? "Blend/toss with chilled base and seeds until creamy or evenly coated."
              : "Warm gently for 3 minutes until fragrant and tender—do not overboil.",
          timerSeconds: 180,
        },
        {
          instruction: "Garnish and enjoy while rescuing items before expiry!",
        },
      ],
    });
  }

  return {
    source: "local",
    focusItems,
    recipes: recipes.slice(0, 2),
  };
}

// =======================================
// 4. SMART 3-DAY MACRO & EXPIRY MEAL PLANNER
// =======================================
const mealPlanSchema = z.object({
  days: z.array(
    z.object({
      day: z.number(),
      label: z.string(),
      totalCalories: z.number(),
      totalProteinG: z.number(),
      meals: z.array(
        z.object({
          slot: z.enum(["Breakfast", "Lunch", "Snack", "Dinner"]),
          name: z.string(),
          calories: z.number(),
          proteinG: z.number(),
          usesExpiringItems: z.array(z.string()),
          note: z.string(),
        })
      ),
    })
  ),
});

export async function generateThreeDayMealPlan(
  pantry: PurchaseWithProduct[],
  profiles: HouseholdProfile[],
  dailyCalorieGoal: number,
  dailyProteinGoal: number
): Promise<{
  source: "nvidia" | "local";
  days: MealPlanDay[];
}> {
  const usable = pantry
    .filter(
      (i) =>
        getDaysRemaining(getEffectiveExpiryForPurchase(i.purchase, i.product)) >= 0
    )
    .sort((a, b) => {
      return (
        getDaysRemaining(getEffectiveExpiryForPurchase(a.purchase, a.product)) -
        getDaysRemaining(getEffectiveExpiryForPurchase(b.purchase, b.product))
      );
    });

  const pantrySummary = usable.map((i) => ({
    name: i.product.name,
    daysLeft: getDaysRemaining(
      getEffectiveExpiryForPurchase(i.purchase, i.product)
    ),
    state: i.purchase.storageState,
    shield: evaluateHouseholdShield(i.product, profiles)
      .filter((s) => s.status !== "safe")
      .map((s) => s.summaryBadge),
  }));

  const dietTags = getDietarySummary(profiles);

  const aiPlan = await callNvidiaJson(
    `You are a nutritionist + food-waste optimizer. Return ONLY valid JSON: { "days": [{ "day": 1|2|3, "label": string, "totalCalories": number, "totalProteinG": number, "meals": [{ "slot": "Breakfast"|"Lunch"|"Snack"|"Dinner", "name": string, "calories": number, "proteinG": number, "usesExpiringItems": string[], "note": string }] }] }.
Prioritize items with the lowest daysLeft on Day 1 & Day 2 so nothing spoils. Hit near the target calories and protein. Strictly avoid blocked allergens/dietary tags.`,
    `Daily Calorie Target: ${dailyCalorieGoal} kcal
Daily Protein Target: ${dailyProteinGoal}g
Dietary rules: ${dietTags.join(", ") || "Balanced"}
Active Pantry Items:\n${JSON.stringify(pantrySummary)}`,
    mealPlanSchema
  );

  if (aiPlan && aiPlan.days.length > 0) {
    return { source: "nvidia", days: aiPlan.days };
  }

  // Deterministic macro-calibrated 3-day plan prioritizing expiring pantry items
  const urgentNames = usable.slice(0, 3).map((i) => i.product.name);
  const laterNames = usable.slice(3, 6).map((i) => i.product.name);

  const calSplit = {
    Breakfast: Math.round(dailyCalorieGoal * 0.25),
    Lunch: Math.round(dailyCalorieGoal * 0.33),
    Snack: Math.round(dailyCalorieGoal * 0.14),
    Dinner: Math.round(dailyCalorieGoal * 0.28),
  };

  const protSplit = {
    Breakfast: Math.round(dailyProteinGoal * 0.24),
    Lunch: Math.round(dailyProteinGoal * 0.34),
    Snack: Math.round(dailyProteinGoal * 0.14),
    Dinner: Math.round(dailyProteinGoal * 0.28),
  };

  const safePick = (idx: number, fallback: string) =>
    urgentNames[idx] || laterNames[idx - urgentNames.length] || fallback;

  const isJain = dietTags.includes("jain");
  const isVegan = dietTags.includes("vegan") || dietTags.includes("lactose_free");

  const days: MealPlanDay[] = [
    {
      day: 1,
      label: "Day 1 • Rescue Urgent Fridge Items",
      totalCalories:
        calSplit.Breakfast + calSplit.Lunch + calSplit.Snack + calSplit.Dinner,
      totalProteinG:
        protSplit.Breakfast + protSplit.Lunch + protSplit.Snack + protSplit.Dinner,
      meals: [
        {
          slot: "Breakfast",
          name: `${safePick(1, "Toasted Whole-Wheat Sandwich")} + Protein Scramble`,
          calories: calSplit.Breakfast,
          proteinG: protSplit.Breakfast,
          usesExpiringItems: [safePick(1, "Whole Wheat Bread")].filter((x) =>
            usable.some((u) => u.product.name === x)
          ),
          note: "Clears short-shelf-life bakery/dairy first",
        },
        {
          slot: "Lunch",
          name: isVegan
            ? "Spiced Tofu & Greens Macro Bowl"
            : `High-Protein ${safePick(0, "Paneer")} & ${safePick(2, "Spinach")} Bowl`,
          calories: calSplit.Lunch,
          proteinG: protSplit.Lunch,
          usesExpiringItems: [safePick(0, "Paneer"), safePick(2, "Spinach")].filter((x) =>
            usable.some((u) => u.product.name === x)
          ),
          note: isJain ? "Prepared without onion/garlic" : "Rescues top urgent fridge items",
        },
        {
          slot: "Snack",
          name: isVegan ? "Roasted Chickpeas & Seeds" : "Milk / Yogurt Berry Chia Shake",
          calories: calSplit.Snack,
          proteinG: protSplit.Snack,
          usesExpiringItems: usable
            .filter((u) => /milk|yogurt/i.test(u.product.name))
            .slice(0, 1)
            .map((u) => u.product.name),
          note: "Fast mid-afternoon protein bridge",
        },
        {
          slot: "Dinner",
          name: "Grilled Herb Lentil & Veggie Skillet",
          calories: calSplit.Dinner,
          proteinG: protSplit.Dinner,
          usesExpiringItems: urgentNames.slice(0, 1),
          note: "Light, high-protein evening recovery meal",
        },
      ],
    },
    {
      day: 2,
      label: "Day 2 • Rotate Opened & 48h Items",
      totalCalories:
        calSplit.Breakfast + calSplit.Lunch + calSplit.Snack + calSplit.Dinner,
      totalProteinG:
        protSplit.Breakfast + protSplit.Lunch + protSplit.Snack + protSplit.Dinner,
      meals: [
        {
          slot: "Breakfast",
          name: "Savory Oats / Toast with Herb Spread",
          calories: calSplit.Breakfast,
          proteinG: protSplit.Breakfast,
          usesExpiringItems: laterNames.slice(0, 1),
          note: "Balanced complex carbs + steady morning energy",
        },
        {
          slot: "Lunch",
          name: "Quinoa & Greens Stir-Fry Power Plate",
          calories: calSplit.Lunch,
          proteinG: protSplit.Lunch,
          usesExpiringItems: urgentNames.slice(1, 2),
          note: "Hits 1/3rd daily protein target cleanly",
        },
        {
          slot: "Snack",
          name: "Almonds, Roasted Makhana & Green Tea",
          calories: calSplit.Snack,
          proteinG: protSplit.Snack,
          usesExpiringItems: [],
          note: "Zero ultra-processed additives",
        },
        {
          slot: "Dinner",
          name: "Warm Millet Khichdi & Sautéed Greens",
          calories: calSplit.Dinner,
          proteinG: protSplit.Dinner,
          usesExpiringItems: laterNames.slice(1, 2),
          note: "Easy digestion, macro balanced",
        },
      ],
    },
    {
      day: 3,
      label: "Day 3 • Zero-Waste Freezer & Pantry Sweep",
      totalCalories:
        calSplit.Breakfast + calSplit.Lunch + calSplit.Snack + calSplit.Dinner,
      totalProteinG:
        protSplit.Breakfast + protSplit.Lunch + protSplit.Snack + protSplit.Dinner,
      meals: [
        {
          slot: "Breakfast",
          name: "High-Protein Smoothie Bowl / Toast",
          calories: calSplit.Breakfast,
          proteinG: protSplit.Breakfast,
          usesExpiringItems: laterNames.slice(0, 1),
          note: "Uses remaining open dairy or bread",
        },
        {
          slot: "Lunch",
          name: "Chickpea & Roasted Veg Protein Wrap",
          calories: calSplit.Lunch,
          proteinG: protSplit.Lunch,
          usesExpiringItems: [],
          note: "Fiber-rich plant protein boost",
        },
        {
          slot: "Snack",
          name: "Fresh Fruit + Seed Mix",
          calories: calSplit.Snack,
          proteinG: protSplit.Snack,
          usesExpiringItems: [],
          note: "Clean micronutrient snack",
        },
        {
          slot: "Dinner",
          name: "Clean Pantry Stir-Fry & Clear Broth",
          calories: calSplit.Dinner,
          proteinG: protSplit.Dinner,
          usesExpiringItems: laterNames.slice(0, 2),
          note: "Finishes remaining weekly perishables",
        },
      ],
    },
  ];

  return { source: "local", days };
}
