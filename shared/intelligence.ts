import { differenceInCalendarDays, isValid } from "date-fns";
import type { HouseholdProfile, Product, Purchase, StorageState } from "./schema";

export interface ParsedNutrition {
  calories: number;
  proteinG: number;
  carbsG: number;
  sugarG: number;
  fatG: number;
  fiberG: number;
  sodiumMg: number;
}

export interface DecodedAdditive {
  ingredient: string;
  code?: string;
  plainName: string;
  risk: "low" | "moderate" | "high";
  reason: string;
}

export interface BsClaimAlert {
  claim: string;
  reality: string;
  severity: "warning" | "bs";
}

export interface LabelAnalysis {
  novaScore: 1 | 2 | 3 | 4;
  novaLabel: string;
  healthGrade: "A" | "B" | "C" | "D" | "E" | "F";
  healthScore: number; // 0-100
  bsAlerts: BsClaimAlert[];
  decodedAdditives: DecodedAdditive[];
  hiddenSugars: string[];
  hiddenFats: string[];
  nutrition: ParsedNutrition;
  verdict: string;
}

export interface ProfileEvaluation {
  profileId: number;
  profileName: string;
  relation: string;
  status: "safe" | "caution" | "blocked";
  reasons: string[];
  summaryBadge: string;
}

export interface PreservationGuide {
  idealZone: string;
  freezerFriendly: boolean;
  openedDays: number;
  frozenDays: number;
  hacks: string[];
}

export type UrgencyTier = "expired" | "today" | "soon" | "week" | "fresh";

export const DIETARY_TAG_OPTIONS = [
  { id: "balanced", label: "General / Balanced", category: "Diet" },
  { id: "diabetic", label: "Diabetic / Low Sugar", category: "Health" },
  { id: "low_sodium", label: "Hypertensive / Low Sodium", category: "Health" },
  { id: "peanut_allergy", label: "Peanut Allergy", category: "Allergy" },
  { id: "nut_allergy", label: "Tree Nut Allergy", category: "Allergy" },
  { id: "lactose_free", label: "Lactose-Free / Dairy Allergy", category: "Allergy" },
  { id: "gluten_free", label: "Gluten-Free", category: "Allergy" },
  { id: "soy_allergy", label: "Soy Allergy", category: "Allergy" },
  { id: "egg_free", label: "Egg-Free", category: "Allergy" },
  { id: "vegan", label: "Vegan", category: "Diet" },
  { id: "jain", label: "Jain (No Root Veg / Meat)", category: "Diet" },
  { id: "no_palm_oil", label: "Avoid Palm Oil", category: "Ingredient" },
] as const;

const ADDITIVE_RULES: Array<{
  patterns: string[];
  code?: string;
  plainName: string;
  risk: "low" | "moderate" | "high";
  reason: string;
  isHiddenSugar?: boolean;
  isHiddenFat?: boolean;
  ultraProcessed?: boolean;
}> = [
  {
    patterns: ["maltodextrin"],
    plainName: "Maltodextrin (High-GI Starch Sugar)",
    risk: "high",
    reason: "Spikes blood glucose faster than table sugar even on 'No Refined Sugar' labels.",
    isHiddenSugar: true,
    ultraProcessed: true,
  },
  {
    patterns: ["dextrose", "glucose syrup", "high fructose", "hfcs", "corn syrup", "invert sugar", "invert syrup", "liquid glucose"],
    plainName: "Industrial Glucose / Invert Sugar",
    risk: "high",
    reason: "Cheap refined syrup disguised under technical names to hide added sugar.",
    isHiddenSugar: true,
    ultraProcessed: true,
  },
  {
    patterns: ["sucralose", "aspartame", "acesulfame", "e950", "e951", "e955", "saccharin"],
    code: "E950–E955",
    plainName: "Artificial Non-Nutritive Sweetener",
    risk: "moderate",
    reason: "Intense synthetic sweetener used to claim 'Zero Sugar' while keeping ultra-sweet taste.",
    ultraProcessed: true,
  },
  {
    patterns: ["palm oil", "palmolein", "palm kernel", "hydrogenated vegetable", "vanaspati"],
    plainName: "Palm Oil / Refined Vegetable Fat",
    risk: "high",
    reason: "High saturated fat & industrial oil often used to cut manufacturing costs.",
    isHiddenFat: true,
    ultraProcessed: true,
  },
  {
    patterns: ["e102", "tartrazine"],
    code: "E102",
    plainName: "Tartrazine (Synthetic Yellow Dye)",
    risk: "high",
    reason: "Petroleum-derived yellow food dye linked to sensitivity and hyperactivity in children.",
    ultraProcessed: true,
  },
  {
    patterns: ["e110", "sunset yellow"],
    code: "E110",
    plainName: "Sunset Yellow (Synthetic Dye)",
    risk: "high",
    reason: "Synthetic azo dye used purely for cosmetic coloring.",
    ultraProcessed: true,
  },
  {
    patterns: ["e129", "allura red"],
    code: "E129",
    plainName: "Allura Red (Synthetic Red Dye)",
    risk: "high",
    reason: "Artificial red coloring added to mimic real fruit/spice color.",
    ultraProcessed: true,
  },
  {
    patterns: ["e150d", "e150", "caramel color", "caramel colour"],
    code: "E150d",
    plainName: "Industrial Caramel Color",
    risk: "moderate",
    reason: "Ammonia-sulfite processed coloring that makes ultra-processed snacks look richer.",
    ultraProcessed: true,
  },
  {
    patterns: ["e211", "sodium benzoate"],
    code: "E211",
    plainName: "Sodium Benzoate (Synthetic Preservative)",
    risk: "moderate",
    reason: "Chemical preservative extending shelf life; best minimized in daily diets.",
    ultraProcessed: true,
  },
  {
    patterns: ["e250", "sodium nitrite"],
    code: "E250",
    plainName: "Sodium Nitrite (Curing Preservative)",
    risk: "high",
    reason: "Processed meat preservative linked with nitrosamine formation at high heat.",
    ultraProcessed: true,
  },
  {
    patterns: ["e320", "bha", "e321", "bht", "tbhq", "e319"],
    code: "E319–E321",
    plainName: "Synthetic Antioxidant (TBHQ/BHA/BHT)",
    risk: "high",
    reason: "Industrial oil stabilizer used to stop deep-fried snacks from going rancid.",
    ultraProcessed: true,
  },
  {
    patterns: ["e451", "triphosphate", "polyphosphate"],
    code: "E451",
    plainName: "Sodium Triphosphate (Texture Stabilizer)",
    risk: "moderate",
    reason: "Industrial phosphate additive used for moisture retention and noodle/meat texture.",
    ultraProcessed: true,
  },
  {
    patterns: ["e471", "ins 471", "mono and diglycerides", "soy lecithin", "e322", "emulsifier", "xanthan", "carrageenan", "e407"],
    code: "E322 / E471",
    plainName: "Industrial Emulsifier / Thickener",
    risk: "moderate",
    reason: "Keeps industrial fats and water artificially blended; marker of ultra-processed food.",
    ultraProcessed: true,
  },
  {
    patterns: ["e621", "msg", "monosodium glutamate", "e627", "e631", "ins 627", "ins 631", "flavor enhancer", "flavour enhancer"],
    code: "E621 / E627",
    plainName: "Flavor Enhancer (MSG / Disodium Guanylate)",
    risk: "moderate",
    reason: "Artificially amplifies savory umami punch and drives overconsumption + sodium intake.",
    ultraProcessed: true,
  },
  {
    patterns: ["artificial flavor", "artificial flavour", "nature identical"],
    plainName: "Synthetic / Nature-Identical Flavoring",
    risk: "moderate",
    reason: "Lab-synthesized aroma compounds replacing real whole ingredients.",
    ultraProcessed: true,
  },
  {
    patterns: ["maida", "refined wheat flour", "refined flour"],
    plainName: "Refined Flour (Maida)",
    risk: "moderate",
    reason: "Stripped of bran and fiber; digests rapidly like sugar.",
    ultraProcessed: false,
  },
];

function extractNumber(raw: string, keys: string[]): number {
  for (const key of keys) {
    const regex = new RegExp(`(?:${key})\\s*[:=]?\\s*(\\d+(?:\\.\\d+)?)`, "i");
    const match = raw.match(regex);
    if (match) return parseFloat(match[1]);
  }
  return 0;
}

export function parseNutrition(nutritionalInfo: unknown): ParsedNutrition {
  if (nutritionalInfo && typeof nutritionalInfo === "object" && !Array.isArray(nutritionalInfo)) {
    const obj = nutritionalInfo as Record<string, unknown>;
    const num = (val: unknown): number => {
      if (typeof val === "number" && Number.isFinite(val)) return val;
      if (typeof val === "string") {
        const m = val.match(/(\d+(?:\.\d+)?)/);
        return m ? parseFloat(m[1]) : 0;
      }
      return 0;
    };
    return {
      calories: num(obj.calories ?? obj.cal ?? obj.energy),
      proteinG: num(obj.protein ?? obj.prot),
      carbsG: num(obj.carbs ?? obj.carbohydrates),
      sugarG: num(obj.sugar ?? obj.sugars ?? obj.addedSugar),
      fatG: num(obj.fat ?? obj.totalFat),
      fiberG: num(obj.fiber ?? obj.fibre),
      sodiumMg: num(obj.sodium ?? obj.salt),
    };
  }

  const raw = String(nutritionalInfo ?? "");
  return {
    calories: extractNumber(raw, ["calories", "cal", "kcal", "energy"]),
    proteinG: extractNumber(raw, ["protein", "prot"]),
    carbsG: extractNumber(raw, ["carbohydrates", "carbs", "carb"]),
    sugarG: extractNumber(raw, ["sugar", "sugars"]),
    fatG: extractNumber(raw, ["fat"]),
    fiberG: extractNumber(raw, ["fiber", "fibre"]),
    sodiumMg: extractNumber(raw, ["sodium", "na"]),
  };
}

export function analyzeLabel(product: Pick<Product, "name" | "ingredients" | "nutritionalInfo" | "category" | "marketingClaims">): LabelAnalysis {
  const ingredientsList = (product.ingredients || []).filter(Boolean);
  const normalizedIngredients = ingredientsList.map((i) => i.toLowerCase());
  const joinedIngredients = normalizedIngredients.join(" | ");
  const nutrition = parseNutrition(product.nutritionalInfo);
  const claims = (product.marketingClaims || []).filter(Boolean);
  const joinedClaims = `${product.name} ${claims.join(" ")}`.toLowerCase();

  const decodedAdditives: DecodedAdditive[] = [];
  const hiddenSugars: string[] = [];
  const hiddenFats: string[] = [];
  let ultraMarkers = 0;

  for (const ing of ingredientsList) {
    const lower = ing.toLowerCase();
    for (const rule of ADDITIVE_RULES) {
      if (rule.patterns.some((p) => lower.includes(p))) {
        decodedAdditives.push({
          ingredient: ing,
          code: rule.code,
          plainName: rule.plainName,
          risk: rule.risk,
          reason: rule.reason,
        });
        if (rule.isHiddenSugar) hiddenSugars.push(ing);
        if (rule.isHiddenFat) hiddenFats.push(ing);
        if (rule.ultraProcessed) ultraMarkers += 1;
        break;
      }
    }
  }

  const bsAlerts: BsClaimAlert[] = [];

  if (
    (joinedClaims.includes("no refined sugar") ||
      joinedClaims.includes("sugar free") ||
      joinedClaims.includes("no added sugar") ||
      joinedClaims.includes("zero sugar")) &&
    (hiddenSugars.length > 0 || nutrition.sugarG >= 10 || joinedIngredients.includes("sucralose") || joinedIngredients.includes("aspartame"))
  ) {
    bsAlerts.push({
      claim: claims.find((c) => /sugar/i.test(c)) || "Sugar-Friendly Claim",
      reality:
        hiddenSugars.length > 0
          ? `Contains hidden high-glycemic sweeteners (${hiddenSugars.join(", ")}) that spike blood sugar just like table sugar.`
          : nutrition.sugarG >= 10
          ? `Still packs ${nutrition.sugarG}g sugar per serving—check serving size carefully.`
          : `Replaces sugar with synthetic sweeteners instead of real whole ingredients.`,
      severity: "bs",
    });
  }

  if (
    (joinedClaims.includes("natural") || joinedClaims.includes("home style") || joinedClaims.includes("pure")) &&
    (ultraMarkers >= 2 || decodedAdditives.some((a) => a.risk === "high"))
  ) {
    bsAlerts.push({
      claim: claims.find((c) => /natural|home|pure/i.test(c)) || "Natural / Home-Style Claim",
      reality: `Contains ${ultraMarkers} industrial additives (${decodedAdditives
        .slice(0, 3)
        .map((d) => d.plainName.split(" (")[0])
        .join(", ")}). Not minimally processed.`,
      severity: "bs",
    });
  }

  if (
    (joinedClaims.includes("baked") || joinedClaims.includes("healthy") || joinedClaims.includes("diet") || joinedClaims.includes("fitness") || joinedClaims.includes("protein")) &&
    (hiddenFats.length > 0 || joinedIngredients.includes("maida") || joinedIngredients.includes("refined wheat flour"))
  ) {
    bsAlerts.push({
      claim: claims.find((c) => /baked|healthy|diet|protein|fit/i.test(c)) || "Health Halo Marketing",
      reality: `Health-halo label hides ${[
        ...hiddenFats,
        joinedIngredients.includes("maida") || joinedIngredients.includes("refined wheat flour") ? "Refined Flour (Maida)" : "",
      ]
        .filter(Boolean)
        .join(" + ")}.`,
      severity: "bs",
    });
  }

  if (
    (joinedClaims.includes("whole wheat") || joinedClaims.includes("multigrain")) &&
    (joinedIngredients.includes("maida") || joinedIngredients.includes("refined wheat flour"))
  ) {
    bsAlerts.push({
      claim: "Whole-Grain Positioning",
      reality: "Includes refined flour (Maida) alongside whole grain—check ingredient order.",
      severity: "warning",
    });
  }

  if (nutrition.sodiumMg >= 600 && bsAlerts.length === 0) {
    bsAlerts.push({
      claim: "Everyday Savory Packaging",
      reality: `Very high sodium (${nutrition.sodiumMg}mg)—nearly a third of an adult's daily safe limit in one serving.`,
      severity: "warning",
    });
  }

  // Determine NOVA score 1-4
  let novaScore: 1 | 2 | 3 | 4 = 1;
  if (ultraMarkers > 0 || bsAlerts.some((b) => b.severity === "bs")) {
    novaScore = 4;
  } else if (
    ingredientsList.length >= 4 ||
    joinedIngredients.includes("yeast") ||
    joinedIngredients.includes("salt") ||
    joinedIngredients.includes("sugar") ||
    ["bakery", "snacks", "beverages"].includes((product.category || "").toLowerCase())
  ) {
    novaScore = 3;
  } else if (ingredientsList.length === 2 || ingredientsList.length === 3) {
    novaScore = product.category === "pantry" ? 2 : 1;
  }

  const novaLabelMap: Record<1 | 2 | 3 | 4, string> = {
    1: "NOVA 1 • Unprocessed / Minimally Processed",
    2: "NOVA 2 • Processed Culinary Ingredient",
    3: "NOVA 3 • Processed Food",
    4: "NOVA 4 • Ultra-Processed Industrial Food",
  };

  // Compute health score 0-100
  let score = 92;
  if (novaScore === 4) score -= 28;
  else if (novaScore === 3) score -= 10;

  for (const add of decodedAdditives) {
    score -= add.risk === "high" ? 12 : add.risk === "moderate" ? 6 : 2;
  }
  score -= bsAlerts.filter((b) => b.severity === "bs").length * 8;
  if (nutrition.sugarG > 15) score -= 15;
  else if (nutrition.sugarG > 8) score -= 7;
  if (nutrition.sodiumMg > 600) score -= 14;
  else if (nutrition.sodiumMg > 350) score -= 6;
  if (nutrition.proteinG >= 8) score += 5;
  if (nutrition.fiberG >= 4) score += 5;

  const healthScore = Math.max(5, Math.min(99, Math.round(score)));

  let healthGrade: LabelAnalysis["healthGrade"] = "A";
  if (healthScore >= 85) healthGrade = "A";
  else if (healthScore >= 72) healthGrade = "B";
  else if (healthScore >= 58) healthGrade = "C";
  else if (healthScore >= 42) healthGrade = "D";
  else if (healthScore >= 25) healthGrade = "E";
  else healthGrade = "F";

  const verdict =
    bsAlerts.length > 0
      ? `${bsAlerts.length} label BS flag${bsAlerts.length > 1 ? "s" : ""} caught • ${novaLabelMap[novaScore]}`
      : decodedAdditives.length > 0
      ? `${decodedAdditives.length} additive${decodedAdditives.length > 1 ? "s" : ""} decoded • Clean packaging claims`
      : "Clean label — minimally processed whole ingredients";

  return {
    novaScore,
    novaLabel: novaLabelMap[novaScore],
    healthGrade,
    healthScore,
    bsAlerts,
    decodedAdditives,
    hiddenSugars,
    hiddenFats,
    nutrition,
    verdict,
  };
}

export function evaluateHouseholdShield(
  product: Pick<Product, "name" | "ingredients" | "nutritionalInfo" | "category" | "marketingClaims">,
  profiles: HouseholdProfile[]
): ProfileEvaluation[] {
  const activeProfiles = profiles.filter((p) => p.isActive);
  if (activeProfiles.length === 0) return [];

  const analysis = analyzeLabel(product);
  const ingText = (product.ingredients || []).join(" ").toLowerCase();
  const prodText = `${product.name} ${ingText}`.toLowerCase();

  return activeProfiles.map((profile) => {
    const findings: Array<{ level: "caution" | "blocked"; reason: string }> = [];

    const elevate = (next: "caution" | "blocked", reason: string) => {
      findings.push({ level: next, reason });
    };

    for (const tag of profile.dietaryTags || []) {
      switch (tag) {
        case "peanut_allergy":
          if (/peanut|groundnut|arachis/.test(prodText)) {
            elevate("blocked", "Contains Peanuts");
          }
          break;
        case "nut_allergy":
          if (/almond|cashew|walnut|pistachio|hazelnut|pecan|tree nut/.test(prodText)) {
            elevate("blocked", "Contains Tree Nuts");
          }
          break;
        case "lactose_free":
          if (/milk|dairy|lactose|whey|casein|butter|cream|cheese|paneer|yogurt|curd|ghee/.test(prodText)) {
            elevate("blocked", "Contains Dairy / Lactose");
          }
          break;
        case "gluten_free":
          if (/wheat|maida|barley|rye|semolina|suji|bread|gluten/.test(prodText)) {
            elevate("blocked", "Contains Gluten / Wheat");
          }
          break;
        case "soy_allergy":
          if (/\bsoy\b|soya|soybean|tofu|edamame/.test(prodText)) {
            elevate("blocked", "Contains Soy");
          }
          break;
        case "egg_free":
          if (/\begg\b|eggs|albumin|mayonnaise/.test(prodText)) {
            elevate("blocked", "Contains Egg");
          }
          break;
        case "vegan":
          if (/milk|dairy|whey|casein|butter|cream|cheese|paneer|yogurt|curd|ghee|honey|egg|meat|chicken|fish|gelatin/.test(prodText)) {
            elevate("blocked", "Non-Vegan Ingredient");
          }
          break;
        case "jain":
          if (/onion|garlic|potato|carrot|beetroot|radish|ginger|egg|meat|chicken|fish|gelatin/.test(prodText)) {
            elevate("blocked", "Not Jain-Friendly (Root Veg / Restricted)");
          }
          break;
        case "diabetic":
          if (analysis.nutrition.sugarG > 14 || analysis.hiddenSugars.length > 0) {
            elevate(
              analysis.nutrition.sugarG > 18 ? "blocked" : "caution",
              analysis.hiddenSugars.length > 0
                ? `Hidden glycemic sugar (${analysis.hiddenSugars[0]})`
                : `High sugar (${analysis.nutrition.sugarG}g)`
            );
          } else if (analysis.nutrition.sugarG >= 7) {
            elevate("caution", `Moderate sugar (${analysis.nutrition.sugarG}g)`);
          }
          break;
        case "low_sodium":
          if (analysis.nutrition.sodiumMg >= 500 || /msg|e621|triphosphate|sodium benzoate/.test(prodText)) {
            elevate(
              analysis.nutrition.sodiumMg >= 750 ? "blocked" : "caution",
              analysis.nutrition.sodiumMg > 0
                ? `High Sodium (${analysis.nutrition.sodiumMg}mg)`
                : "Sodium-Heavy Additives"
            );
          }
          break;
        case "no_palm_oil":
          if (/palm oil|palmolein|palm kernel/.test(prodText)) {
            elevate("caution", "Contains Palm Oil");
          }
          break;
      }
    }

    const status: ProfileEvaluation["status"] = findings.some((f) => f.level === "blocked")
      ? "blocked"
      : findings.length > 0
      ? "caution"
      : "safe";
    const reasons = findings.map((f) => f.reason);
    const prefix = status === "blocked" ? "❌" : status === "caution" ? "⚠️" : "✅";
    const summaryBadge =
      reasons.length > 0
        ? `${prefix} ${reasons[0]} for ${profile.name}`
        : `${prefix} Safe for ${profile.name}`;

    return {
      profileId: profile.id,
      profileName: profile.name,
      relation: profile.relation,
      status,
      reasons,
      summaryBadge,
    };
  });
}

const CATEGORY_SHELF_LIFE: Record<string, { openedDays: number; frozenDays: number; idealZone: string; freezerFriendly: boolean; hacks: string[] }> = {
  dairy: {
    openedDays: 3,
    frozenDays: 60,
    idealZone: "Middle / Back Fridge Shelf (2–4°C)",
    freezerFriendly: true,
    hacks: [
      "Store milk & yogurt on the middle/back shelf—never in the fridge door where temperatures swing every time it opens.",
      "Keep paneer submerged in fresh cold water inside an airtight box and swap the water every 2 days to keep it soft.",
      "Freeze leftover cubes of paneer or milk in ice-cube trays for curries and smoothies.",
    ],
  },
  bakery: {
    openedDays: 4,
    frozenDays: 90,
    idealZone: "Cool Dry Breadbox (or Freezer for +90d)",
    freezerFriendly: true,
    hacks: [
      "Never store everyday sliced bread in the refrigerator—cold starch crystallizes faster and makes bread stale 3x quicker.",
      "Slice and freeze extra bread with parchment between slices; toast straight from frozen for 90-day shelf life.",
      "Squeeze excess air out of the wrapper and clip tightly after every slice.",
    ],
  },
  produce: {
    openedDays: 3,
    frozenDays: 120,
    idealZone: "Crisper Drawer (High Humidity)",
    freezerFriendly: true,
    hacks: [
      "Wrap leafy greens (spinach, coriander) in a slightly damp paper towel inside an airtight box to double crispness.",
      "Do not wash berries or greens until right before eating—surface moisture accelerates mold.",
      "Blanch extra spinach for 60 seconds, chill in ice water, and freeze in portions for instant smoothies or palak paneer.",
    ],
  },
  snacks: {
    openedDays: 14,
    frozenDays: 60,
    idealZone: "Airtight Pantry Jar (Cool & Dark)",
    freezerFriendly: false,
    hacks: [
      "Transfer opened snacks into an airtight glass jar or clip tightly to prevent humidity sogginess.",
      "Store nut/protein bars away from stove heat so healthy oils don't turn rancid.",
      "Check serving size—reseal immediately to lock in crunch.",
    ],
  },
  beverages: {
    openedDays: 5,
    frozenDays: 90,
    idealZone: "Refrigerated Upright (3–4°C)",
    freezerFriendly: true,
    hacks: [
      "Always refrigerate immediately after breaking the aseptic TetraPak seal.",
      "Pour into ice trays to freeze leftover juice or almond milk for cold coffee & smoothies.",
      "Keep cap rim wiped clean to avoid microbial growth around the spout.",
    ],
  },
  pantry: {
    openedDays: 30,
    frozenDays: 180,
    idealZone: "Cool Dark Dry Pantry",
    freezerFriendly: false,
    hacks: [
      "Keep dry grains, noodles, and flours in moisture-proof containers away from direct sunlight.",
      "Once spice pouches are opened, clip tightly or transfer to glass jars to retain aroma.",
      "Use oldest opened packets first (FIFO) to avoid forgotten back-of-shelf packets.",
    ],
  },
  general: {
    openedDays: 5,
    frozenDays: 60,
    idealZone: "Cool, Clean Storage",
    freezerFriendly: true,
    hacks: [
      "Once opened, oxygen and moisture speed up spoilage—reseal in an airtight container.",
      "Keep high-moisture foods chilled below 4°C.",
      "Use ExpironGuard's 'Opened Today' toggle the moment you break the seal so your countdown stays accurate.",
    ],
  },
};

export function getPreservationGuide(
  product: Pick<Product, "name" | "category" | "openedShelfLifeDays" | "frozenShelfLifeDays" | "preservationTip">,
  _storageState?: StorageState
): PreservationGuide {
  const lowerName = product.name.toLowerCase();
  let cat = (product.category || "general").toLowerCase();
  if (cat === "general") {
    if (/milk|yogurt|curd|paneer|cheese|butter|cream/.test(lowerName)) cat = "dairy";
    else if (/bread|bun|loaf|croissant|roti/.test(lowerName)) cat = "bakery";
    else if (/spinach|tomato|coriander|apple|banana|berry|veg|fruit/.test(lowerName)) cat = "produce";
    else if (/juice|soda|drink|tea|coffee/.test(lowerName)) cat = "beverages";
    else if (/chips|bar|cookie|biscuit|cracker|snack/.test(lowerName)) cat = "snacks";
    else if (/noodle|pasta|rice|oats|flour|sauce/.test(lowerName)) cat = "pantry";
  }

  const base = CATEGORY_SHELF_LIFE[cat] || CATEGORY_SHELF_LIFE.general;
  const hacks = product.preservationTip
    ? [product.preservationTip, ...base.hacks.slice(0, 2)]
    : base.hacks;

  return {
    idealZone: base.idealZone,
    freezerFriendly: base.freezerFriendly,
    openedDays: product.openedShelfLifeDays ?? base.openedDays,
    frozenDays: product.frozenShelfLifeDays ?? base.frozenDays,
    hacks,
  };
}

export function computeEffectiveExpiryDate(
  product: Pick<Product, "name" | "category" | "expiryDate" | "openedShelfLifeDays" | "frozenShelfLifeDays" | "preservationTip">,
  nextState: StorageState,
  now = new Date()
): string {
  const original = new Date(product.expiryDate as string);
  const baseValid = isValid(original) ? original : new Date(now.getTime() + 7 * 86400000);
  if (nextState === "sealed") {
    return baseValid.toISOString();
  }

  const guide = getPreservationGuide(product, nextState);
  if (nextState === "opened") {
    const openedDeadline = new Date(now.getTime() + guide.openedDays * 86400000);
    // Opening never extends past original expiry; it caps shelf life to openedDays
    return (openedDeadline < baseValid ? openedDeadline : baseValid).toISOString();
  }

  // frozen
  const frozenDeadline = new Date(now.getTime() + guide.frozenDays * 86400000);
  return (frozenDeadline > baseValid ? frozenDeadline : baseValid).toISOString();
}

export function getEffectiveExpiryForPurchase(
  purchase: Pick<Purchase, "effectiveExpiryDate" | "storageState">,
  product: Pick<Product, "expiryDate">
): string {
  return (purchase.effectiveExpiryDate || product.expiryDate) as string;
}

export function getDaysRemaining(expiryDate: string | Date): number {
  const d = new Date(expiryDate);
  if (!isValid(d)) return 999;
  return differenceInCalendarDays(d, new Date());
}

export function getUrgencyTier(daysLeft: number): UrgencyTier {
  if (daysLeft < 0) return "expired";
  if (daysLeft <= 1) return "today";
  if (daysLeft <= 3) return "soon";
  if (daysLeft <= 7) return "week";
  return "fresh";
}

function normalizeFoodTokens(name: string): string[] {
  const stopWords = new Set(["fresh", "organic", "whole", "wheat", "creamy", "baby", "instant", "masala", "toned", "pure", "pack", "100%", "1l", "500g", "400g"]);
  return name
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !stopWords.has(w));
}

export function findPantryDuplicates(
  candidate: Product,
  pantryItems: Array<{ purchase: Purchase; product: Product }>
): Array<{ purchase: Purchase; product: Product; daysLeft: number }> {
  const candidateTokens = normalizeFoodTokens(candidate.name);

  return pantryItems
    .filter(({ product }) => {
      if (product.id === candidate.id) return true;
      const existingTokens = normalizeFoodTokens(product.name);
      return candidateTokens.some((tok) => existingTokens.includes(tok));
    })
    .map((item) => ({
      ...item,
      daysLeft: getDaysRemaining(getEffectiveExpiryForPurchase(item.purchase, item.product)),
    }));
}
