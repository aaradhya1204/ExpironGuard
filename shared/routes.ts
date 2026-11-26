import { z } from "zod";
import {
  insertUserSchema,
  insertProductSchema,
  insertPurchaseSchema,
  insertHouseholdProfileSchema,
  products,
  purchases,
  users,
  householdProfiles,
} from "./schema";

export {
  insertProductSchema,
  insertUserSchema,
  insertPurchaseSchema,
  insertHouseholdProfileSchema,
};
export type {
  InsertUser,
  InsertPurchase,
  InsertHouseholdProfile,
  Product,
  User,
  Purchase,
  HouseholdProfile,
  LoginRequest,
  StorageState,
} from "./schema";

export type InsertProduct = Omit<
  z.infer<typeof insertProductSchema>,
  "manufacturingDate" | "expiryDate"
> & {
  manufacturingDate: string;
  expiryDate: string;
};

export const errorSchemas = {
  validation: z.object({
    message: z.string(),
    field: z.string().optional(),
  }),
  notFound: z.object({
    message: z.string(),
  }),
  internal: z.object({
    message: z.string(),
  }),
  unauthorized: z.object({
    message: z.string(),
  }),
};

export const recipeSchema = z.object({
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
});

export const mealPlanDaySchema = z.object({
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
});

export type RescueRecipe = z.infer<typeof recipeSchema>;
export type MealPlanDay = z.infer<typeof mealPlanDaySchema>;

export const api = {
  auth: {
    login: {
      method: "POST" as const,
      path: "/api/auth/login",
      input: z.object({
        username: z.string().optional(),
        password: z.string().optional(),
        customId: z.string().optional(),
        role: z.enum(["admin", "user"]),
      }),
      responses: {
        200: z.custom<typeof users.$inferSelect>(),
        401: errorSchemas.unauthorized,
      },
    },
    logout: {
      method: "POST" as const,
      path: "/api/auth/logout",
      responses: {
        200: z.object({ message: z.string() }),
      },
    },
    me: {
      method: "GET" as const,
      path: "/api/auth/me",
      responses: {
        200: z.custom<typeof users.$inferSelect>(),
        401: errorSchemas.unauthorized,
      },
    },
    updateGoals: {
      method: "PATCH" as const,
      path: "/api/auth/goals",
      input: z.object({
        dailyCalorieGoal: z.coerce.number().int().min(800).max(6000),
        dailyProteinGoal: z.coerce.number().int().min(20).max(350),
      }),
      responses: {
        200: z.custom<typeof users.$inferSelect>(),
      },
    },
  },
  products: {
    list: {
      method: "GET" as const,
      path: "/api/products",
      responses: {
        200: z.array(z.custom<typeof products.$inferSelect>()),
      },
    },
    get: {
      method: "GET" as const,
      path: "/api/products/:id",
      responses: {
        200: z.custom<typeof products.$inferSelect>(),
        404: errorSchemas.notFound,
      },
    },
    getByQr: {
      method: "GET" as const,
      path: "/api/products/qr/:qrCodeId",
      responses: {
        200: z.custom<typeof products.$inferSelect>(),
        404: errorSchemas.notFound,
      },
    },
    create: {
      method: "POST" as const,
      path: "/api/products",
      input: insertProductSchema,
      responses: {
        201: z.custom<typeof products.$inferSelect>(),
        400: errorSchemas.validation,
      },
    },
    update: {
      method: "PUT" as const,
      path: "/api/products/:id",
      input: insertProductSchema.partial(),
      responses: {
        200: z.custom<typeof products.$inferSelect>(),
        400: errorSchemas.validation,
        404: errorSchemas.notFound,
      },
    },
    delete: {
      method: "DELETE" as const,
      path: "/api/products/:id",
      responses: {
        204: z.void(),
        404: errorSchemas.notFound,
      },
    },
  },
  purchases: {
    list: {
      method: "GET" as const,
      path: "/api/purchases",
      responses: {
        200: z.array(
          z.object({
            purchase: z.custom<typeof purchases.$inferSelect>(),
            product: z.custom<typeof products.$inferSelect>(),
          })
        ),
      },
    },
    create: {
      method: "POST" as const,
      path: "/api/purchases",
      input: z.object({
        productIds: z.array(z.number()),
      }),
      responses: {
        201: z.object({ message: z.string(), count: z.number().optional() }),
        400: errorSchemas.validation,
      },
    },
    updateStorage: {
      method: "PATCH" as const,
      path: "/api/purchases/:id/storage",
      input: z.object({
        storageState: z.enum(["sealed", "opened", "frozen"]),
      }),
      responses: {
        200: z.object({
          purchase: z.custom<typeof purchases.$inferSelect>(),
          product: z.custom<typeof products.$inferSelect>(),
        }),
        404: errorSchemas.notFound,
      },
    },
    remove: {
      method: "DELETE" as const,
      path: "/api/purchases/:id",
      responses: {
        200: z.object({
          deletedId: z.number(),
          outcome: z.enum(["ate", "wasted", "delete"]),
          itemsRescued: z.number(),
          itemsWasted: z.number(),
        }),
        404: errorSchemas.notFound,
      },
    },
    seedDemo: {
      method: "POST" as const,
      path: "/api/purchases/seed-demo",
      responses: {
        201: z.object({ message: z.string(), added: z.number() }),
      },
    },
  },
  household: {
    list: {
      method: "GET" as const,
      path: "/api/household",
      responses: {
        200: z.array(z.custom<typeof householdProfiles.$inferSelect>()),
      },
    },
    create: {
      method: "POST" as const,
      path: "/api/household",
      input: insertHouseholdProfileSchema,
      responses: {
        201: z.custom<typeof householdProfiles.$inferSelect>(),
      },
    },
    update: {
      method: "PATCH" as const,
      path: "/api/household/:id",
      input: insertHouseholdProfileSchema.partial(),
      responses: {
        200: z.custom<typeof householdProfiles.$inferSelect>(),
      },
    },
    remove: {
      method: "DELETE" as const,
      path: "/api/household/:id",
      responses: {
        204: z.void(),
      },
    },
  },
  ai: {
    status: {
      method: "GET" as const,
      path: "/api/ai/status",
      responses: {
        200: z.object({
          nvidiaConfigured: z.boolean(),
          model: z.string(),
          storageMode: z.enum(["postgres", "memory"]),
        }),
      },
    },
    analyzeLabel: {
      method: "POST" as const,
      path: "/api/ai/analyze-label",
      input: z.object({
        productId: z.number(),
      }),
      responses: {
        200: z.object({
          source: z.enum(["nvidia", "local"]),
          aiDeepDive: z.string(),
          hiddenRedFlags: z.array(z.string()),
          cleanerSwap: z.string(),
        }),
      },
    },
    voiceCommand: {
      method: "POST" as const,
      path: "/api/ai/voice-command",
      input: z.object({
        transcript: z.string().min(2).max(500),
      }),
      responses: {
        200: z.object({
          source: z.enum(["nvidia", "local"]),
          summary: z.string(),
          actionsApplied: z.array(
            z.object({
              action: z.enum(["consume", "open", "freeze", "waste", "unmatched"]),
              purchaseId: z.number().optional(),
              productName: z.string(),
              detail: z.string(),
            })
          ),
        }),
      },
    },
    rescueRecipes: {
      method: "POST" as const,
      path: "/api/ai/rescue-recipes",
      input: z.object({
        appliance: z.enum(["any", "tawa", "microwave", "air_fryer", "no_cook"]).default("any"),
        purchaseIds: z.array(z.number()).optional(),
      }),
      responses: {
        200: z.object({
          source: z.enum(["nvidia", "local"]),
          focusItems: z.array(z.string()),
          recipes: z.array(recipeSchema),
        }),
      },
    },
    mealPlan: {
      method: "POST" as const,
      path: "/api/ai/meal-plan",
      input: z.object({
        dailyCalorieGoal: z.coerce.number().int().min(800).max(6000).optional(),
        dailyProteinGoal: z.coerce.number().int().min(20).max(350).optional(),
      }),
      responses: {
        200: z.object({
          source: z.enum(["nvidia", "local"]),
          days: z.array(mealPlanDaySchema),
        }),
      },
    },
  },
};

export function buildUrl(
  path: string,
  params?: Record<string, string | number>
): string {
  let url = path;
  if (params) {
    Object.entries(params).forEach(([key, value]) => {
      if (url.includes(`:${key}`)) {
        url = url.replace(`:${key}`, String(value));
      }
    });
  }
  return url;
}
