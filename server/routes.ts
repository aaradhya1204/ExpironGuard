import type { Express, Request, Response, NextFunction } from "express";
import type { Server } from "http";
import session from "express-session";
import MemoryStore from "memorystore";
import connectPgSimple from "connect-pg-simple";
import { z } from "zod";

import { storage } from "./storage";
import { pgPool } from "./db";
import { api } from "@shared/routes";
import {
  getDaysRemaining,
  getEffectiveExpiryForPurchase,
} from "@shared/intelligence";
import {
  getNvidiaModel,
  isNvidiaConfigured,
  parseVoiceCommands,
  runAiLabelAudit,
  generateRescueRecipes,
  generateThreeDayMealPlan,
  type VoiceActionResult,
} from "./ai";

const MemSessionStore = MemoryStore(session);
const PgSessionStore = connectPgSimple(session);

export async function registerRoutes(
  httpServer: Server,
  app: Express
): Promise<Server> {
  // =====================
  // SESSION SETUP
  // =====================
  const sessionStore = pgPool
    ? new PgSessionStore({
        pool: pgPool,
        createTableIfMissing: true,
      })
    : new MemSessionStore({
        checkPeriod: 24 * 60 * 60 * 1000,
      });

  app.use(
    session({
      secret: process.env.SESSION_SECRET || "expironguard-v2-secret",
      resave: false,
      saveUninitialized: false,
      cookie: { maxAge: 7 * 24 * 60 * 60 * 1000 },
      store: sessionStore,
    })
  );

  // =====================
  // MIDDLEWARE
  // =====================
  const isAuthenticated = (req: Request, res: Response, next: NextFunction) => {
    if (req.session.userId) return next();
    res.status(401).json({ message: "Unauthorized" });
  };

  const isAdmin = (req: Request, res: Response, next: NextFunction) => {
    if (req.session.role === "admin") return next();
    res.status(403).json({ message: "Admin access required" });
  };

  // =====================
  // AUTH ROUTES
  // =====================
  app.post(api.auth.login.path, async (req, res) => {
    try {
      const { username, password, customId, role } =
        api.auth.login.input.parse(req.body);

      if (role === "admin") {
        if (username !== "admin@gmail.com" || password !== "admin") {
          return res.status(401).json({ message: "Invalid admin credentials" });
        }

        let admin = await storage.getUserByUsername(username);
        if (!admin) {
          admin = await storage.createUser({
            username,
            password,
            role: "admin",
            customId: null,
          });
        }

        req.session.userId = admin.id;
        req.session.role = "admin";
        return res.json(admin);
      }

      if (!customId?.trim()) {
        return res.status(400).json({ message: "customId required" });
      }

      const trimmedId = customId.trim();
      let user = await storage.getUserByCustomId(trimmedId);
      if (!user) {
        user = await storage.createUser({
          username: `user_${trimmedId}`,
          password: "user",
          role: "user",
          customId: trimmedId,
        });

        // Give new users a default active profile so Household Shield works immediately
        await storage.createHouseholdProfile(user.id, {
          name: "You",
          relation: "Self",
          dietaryTags: ["balanced"],
          isActive: true,
        });
      }

      req.session.userId = user.id;
      req.session.role = "user";
      return res.json(user);
    } catch {
      res.status(400).json({ message: "Invalid request" });
    }
  });

  app.post(api.auth.logout.path, (req, res) => {
    req.session.destroy(() => res.json({ message: "Logged out" }));
  });

  app.get(api.auth.me.path, async (req, res) => {
    if (!req.session.userId) return res.status(401).send();
    const user = await storage.getUser(req.session.userId);
    if (!user) return res.status(401).send();
    res.json(user);
  });

  app.patch(api.auth.updateGoals.path, isAuthenticated, async (req, res) => {
    try {
      const goals = api.auth.updateGoals.input.parse(req.body);
      const updated = await storage.updateUserGoals(
        req.session.userId as number,
        goals
      );
      if (!updated) return res.status(404).json({ message: "User not found" });
      res.json(updated);
    } catch (err) {
      if (err instanceof z.ZodError) {
        return res.status(400).json({ message: err.errors[0].message });
      }
      res.status(500).json({ message: "Failed to update goals" });
    }
  });

  // =====================
  // PRODUCT ROUTES
  // =====================
  app.get(api.products.list.path, async (_, res) => {
    res.json(await storage.getProducts());
  });

  app.get(api.products.get.path, async (req, res) => {
    const product = await storage.getProduct(Number(req.params.id));
    if (!product) return res.status(404).json({ message: "Not found" });
    res.json(product);
  });

  app.get(api.products.getByQr.path, async (req, res) => {
    const qrCodeId = String(req.params.qrCodeId);
    const product = await storage.getProductByQr(qrCodeId);
    if (!product) return res.status(404).json({ message: "Not found" });
    res.json(product);
  });

  app.post(api.products.create.path, isAdmin, async (req, res) => {
    try {
      const input = api.products.create.input.parse(req.body);
      const product = await storage.createProduct(input);
      res.status(201).json(product);
    } catch (err) {
      if (err instanceof z.ZodError) {
        res.status(400).json({ message: err.errors[0].message });
      } else {
        res.status(500).json({ message: "Server error" });
      }
    }
  });

  app.put(api.products.update.path, isAdmin, async (req, res) => {
    try {
      const input = api.products.update.input.parse(req.body);
      const product = await storage.updateProduct(Number(req.params.id), input);
      if (!product) return res.status(404).json({ message: "Product not found" });
      res.json(product);
    } catch (err) {
      if (err instanceof z.ZodError) {
        res.status(400).json({ message: err.errors[0].message });
      } else {
        res.status(500).json({ message: "Server error" });
      }
    }
  });

  app.delete(api.products.delete.path, isAdmin, async (req, res) => {
    await storage.deleteProduct(Number(req.params.id));
    res.status(204).send();
  });

  // =====================
  // PANTRY / PURCHASE ROUTES
  // =====================
  app.get(api.purchases.list.path, isAuthenticated, async (req, res) => {
    res.json(await storage.getPurchases(req.session.userId as number));
  });

  app.post(api.purchases.create.path, isAuthenticated, async (req, res) => {
    try {
      const { productIds } = api.purchases.create.input.parse(req.body);
      const userId = req.session.userId as number;

      for (const productId of productIds) {
        await storage.createPurchase({
          userId,
          productId,
          storageState: "sealed",
          quantity: 1,
        });
      }

      res
        .status(201)
        .json({ message: "Saved to pantry & purchase history", count: productIds.length });
    } catch (err) {
      if (err instanceof z.ZodError) {
        return res.status(400).json({ message: err.errors[0].message });
      }
      res.status(500).json({ message: "Failed to save items" });
    }
  });

  app.patch(
    api.purchases.updateStorage.path,
    isAuthenticated,
    async (req, res) => {
      try {
        const { storageState } = api.purchases.updateStorage.input.parse(req.body);
        const updated = await storage.updatePurchaseStorage(
          Number(req.params.id),
          req.session.userId as number,
          storageState
        );
        if (!updated) {
          return res.status(404).json({ message: "Purchase item not found" });
        }
        res.json(updated);
      } catch (err) {
        if (err instanceof z.ZodError) {
          return res.status(400).json({ message: err.errors[0].message });
        }
        res.status(500).json({ message: "Failed to update storage state" });
      }
    }
  );

  app.delete(api.purchases.remove.path, isAuthenticated, async (req, res) => {
    const id = Number(req.params.id);
    const userId = req.session.userId as number;
    const rawOutcome = String(req.query.outcome || "ate");
    const outcome: "ate" | "wasted" | "delete" =
      rawOutcome === "wasted" || rawOutcome === "delete" ? rawOutcome : "ate";

    const deleted = await storage.deletePurchase(id, userId);
    if (!deleted) {
      return res.status(404).json({ message: "Purchase not found" });
    }

    const updatedUser = await storage.recordPurchaseOutcome(userId, outcome);
    res.json({
      deletedId: id,
      outcome,
      itemsRescued: updatedUser?.itemsRescued ?? 0,
      itemsWasted: updatedUser?.itemsWasted ?? 0,
    });
  });

  app.post(api.purchases.seedDemo.path, isAuthenticated, async (req, res) => {
    const userId = req.session.userId as number;
    const allProducts = await storage.getProducts();
    const demoCodes = [
      "prod_paneer_005",
      "prod_spinach_006",
      "prod_bread_002",
      "prod_milk_001",
      "prod_yogurt_003",
    ];

    let added = 0;
    for (const code of demoCodes) {
      const prod = allProducts.find((p) => p.qrCodeId === code);
      if (prod) {
        await storage.createPurchase({
          userId,
          productId: prod.id,
          storageState: "sealed",
          quantity: 1,
        });
        added += 1;
      }
    }

    res.status(201).json({ message: "Demo fridge populated", added });
  });

  // =====================
  // HOUSEHOLD SHIELD PROFILES
  // =====================
  app.get(api.household.list.path, isAuthenticated, async (req, res) => {
    res.json(await storage.getHouseholdProfiles(req.session.userId as number));
  });

  app.post(api.household.create.path, isAuthenticated, async (req, res) => {
    try {
      const parsed = api.household.create.input.parse(req.body);
      const created = await storage.createHouseholdProfile(
        req.session.userId as number,
        parsed
      );
      res.status(201).json(created);
    } catch (err) {
      if (err instanceof z.ZodError) {
        return res.status(400).json({ message: err.errors[0].message });
      }
      res.status(500).json({ message: "Failed to create profile" });
    }
  });

  app.patch(api.household.update.path, isAuthenticated, async (req, res) => {
    try {
      const parsed = api.household.update.input.parse(req.body);
      const updated = await storage.updateHouseholdProfile(
        Number(req.params.id),
        req.session.userId as number,
        parsed
      );
      if (!updated) return res.status(404).json({ message: "Profile not found" });
      res.json(updated);
    } catch (err) {
      if (err instanceof z.ZodError) {
        return res.status(400).json({ message: err.errors[0].message });
      }
      res.status(500).json({ message: "Failed to update profile" });
    }
  });

  app.delete(api.household.remove.path, isAuthenticated, async (req, res) => {
    await storage.deleteHouseholdProfile(
      Number(req.params.id),
      req.session.userId as number
    );
    res.status(204).send();
  });

  // =====================
  // HEALTH CHECK (Render)
  // =====================
  app.get("/api/health", (_req, res) => {
    res.json({ ok: true, version: "2.0.0", storageMode: storage.mode });
  });

  // =====================
  // NVIDIA AI & INTELLIGENCE ROUTES
  // =====================
  app.get(api.ai.status.path, (_req, res) => {
    res.json({
      nvidiaConfigured: isNvidiaConfigured(),
      model: getNvidiaModel(),
      storageMode: storage.mode,
    });
  });

  app.post(api.ai.analyzeLabel.path, async (req, res) => {
    try {
      const { productId } = api.ai.analyzeLabel.input.parse(req.body);
      const product = await storage.getProduct(productId);
      if (!product) return res.status(404).json({ message: "Product not found" });
      const result = await runAiLabelAudit(product);
      res.json(result);
    } catch (err) {
      if (err instanceof z.ZodError) {
        return res.status(400).json({ message: err.errors[0].message });
      }
      res.status(500).json({ message: "Label audit failed" });
    }
  });

  app.post(api.ai.voiceCommand.path, isAuthenticated, async (req, res) => {
    try {
      const { transcript } = api.ai.voiceCommand.input.parse(req.body);
      const userId = req.session.userId as number;
      const pantry = await storage.getPurchases(userId);
      const { source, parsed } = await parseVoiceCommands(transcript, pantry);

      const actionsApplied: VoiceActionResult[] = [];

      for (const cmd of parsed) {
        const match = pantry.find((p) => p.purchase.id === cmd.purchaseId);
        if (!match) continue;

        if (cmd.action === "consume" || cmd.action === "waste") {
          const outcome = cmd.action === "consume" ? "ate" : "wasted";
          await storage.deletePurchase(match.purchase.id, userId);
          await storage.recordPurchaseOutcome(userId, outcome);
          actionsApplied.push({
            action: cmd.action,
            purchaseId: match.purchase.id,
            productName: match.product.name,
            detail:
              cmd.action === "consume"
                ? "Marked eaten & removed from purchase history"
                : "Marked wasted & removed from purchase history",
          });
        } else if (cmd.action === "open" || cmd.action === "freeze") {
          const nextState = cmd.action === "open" ? "opened" : "frozen";
          const updated = await storage.updatePurchaseStorage(
            match.purchase.id,
            userId,
            nextState
          );
          if (updated) {
            const daysLeft = getDaysRemaining(
              getEffectiveExpiryForPurchase(updated.purchase, updated.product)
            );
            actionsApplied.push({
              action: cmd.action,
              purchaseId: match.purchase.id,
              productName: match.product.name,
              detail:
                nextState === "opened"
                  ? `Started Opened timer (${Math.max(0, daysLeft)}d left)`
                  : `Moved to Freezer (${Math.max(0, daysLeft)}d left)`,
            });
          }
        }
      }

      if (actionsApplied.length === 0) {
        actionsApplied.push({
          action: "unmatched",
          productName: "No pantry item matched",
          detail:
            'Try saying e.g. "I finished the bread and just opened the milk"',
        });
      }

      const summary =
        actionsApplied[0].action === "unmatched"
          ? "Could not match a pantry item from that phrase."
          : actionsApplied
              .map((a) => `${a.productName}: ${a.detail}`)
              .join(" • ");

      res.json({ source, summary, actionsApplied });
    } catch (err) {
      if (err instanceof z.ZodError) {
        return res.status(400).json({ message: err.errors[0].message });
      }
      res.status(500).json({ message: "Voice command failed" });
    }
  });

  app.post(api.ai.rescueRecipes.path, isAuthenticated, async (req, res) => {
    try {
      const { appliance, purchaseIds } = api.ai.rescueRecipes.input.parse(
        req.body
      );
      const userId = req.session.userId as number;
      const [pantry, profiles] = await Promise.all([
        storage.getPurchases(userId),
        storage.getHouseholdProfiles(userId),
      ]);
      const result = await generateRescueRecipes(
        pantry,
        profiles,
        appliance,
        purchaseIds
      );
      res.json(result);
    } catch (err) {
      if (err instanceof z.ZodError) {
        return res.status(400).json({ message: err.errors[0].message });
      }
      res.status(500).json({ message: "Failed to generate rescue recipes" });
    }
  });

  app.post(api.ai.mealPlan.path, isAuthenticated, async (req, res) => {
    try {
      const input = api.ai.mealPlan.input.parse(req.body);
      const userId = req.session.userId as number;
      const [user, pantry, profiles] = await Promise.all([
        storage.getUser(userId),
        storage.getPurchases(userId),
        storage.getHouseholdProfiles(userId),
      ]);

      const calGoal = input.dailyCalorieGoal ?? user?.dailyCalorieGoal ?? 2000;
      const protGoal = input.dailyProteinGoal ?? user?.dailyProteinGoal ?? 90;

      const result = await generateThreeDayMealPlan(
        pantry,
        profiles,
        calGoal,
        protGoal
      );
      res.json(result);
    } catch (err) {
      if (err instanceof z.ZodError) {
        return res.status(400).json({ message: err.errors[0].message });
      }
      res.status(500).json({ message: "Failed to generate meal plan" });
    }
  });

  // =====================
  // SEED DATABASE
  // =====================
  await seedDatabase();

  return httpServer;
}

async function seedDatabase() {
  const existing = await storage.getProducts();
  if (existing.length > 0) return;

  console.log("Seeding ExpironGuard v2.0 database...");

  const daysFromNowYmd = (days: number) =>
    new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

  const milk = await storage.createProduct({
    name: "Fresh Toned Milk (1L)",
    price: 6800,
    manufacturingDate: daysFromNowYmd(-2),
    expiryDate: daysFromNowYmd(5),
    category: "dairy",
    marketingClaims: ["Farm Fresh", "Pasteurized"],
    openedShelfLifeDays: 3,
    frozenShelfLifeDays: 60,
    preservationTip:
      "Store on the middle/back fridge shelf (not the door) to keep milk colder and fresh up to 2 days longer.",
    ingredients: ["Toned Cow Milk", "Vitamin A", "Vitamin D3"],
    nutritionalInfo: {
      calories: 120,
      protein: "6g",
      carbs: "10g",
      sugar: "9g",
      fat: "6g",
      sodium: "95mg",
    },
    qrCodeId: "prod_milk_001",
  });

  const bread = await storage.createProduct({
    name: "Organic Whole Wheat Bread",
    price: 5500,
    manufacturingDate: daysFromNowYmd(-3),
    expiryDate: daysFromNowYmd(2),
    category: "bakery",
    marketingClaims: ["100% Whole Wheat", "No Preservatives"],
    openedShelfLifeDays: 4,
    frozenShelfLifeDays: 90,
    preservationTip:
      "Never keep bread in the main fridge (it stales 3x faster). Freeze extra slices to add +90 days!",
    ingredients: ["Whole Wheat Flour", "Water", "Yeast", "Sea Salt", "Cold-Pressed Olive Oil"],
    nutritionalInfo: {
      calories: 110,
      protein: "4g",
      carbs: "21g",
      sugar: "2g",
      fiber: "4g",
      sodium: "190mg",
    },
    qrCodeId: "prod_bread_002",
  });

  await storage.createProduct({
    name: "Expired Strawberry Yogurt",
    price: 4500,
    manufacturingDate: daysFromNowYmd(-14),
    expiryDate: daysFromNowYmd(-1),
    category: "dairy",
    marketingClaims: ["Real Fruit", "Probiotic"],
    openedShelfLifeDays: 3,
    frozenShelfLifeDays: 30,
    preservationTip: "Discard immediately once past expiry or if whey smells sour.",
    ingredients: ["Milk", "Live Cultures", "Strawberry Puree", "Cane Sugar"],
    nutritionalInfo: {
      calories: 95,
      protein: "4g",
      sugar: "14g",
      sodium: "65mg",
    },
    qrCodeId: "prod_yogurt_003",
  });

  await storage.createProduct({
    name: "ChocoCrunch Energy Bar",
    price: 9900,
    manufacturingDate: daysFromNowYmd(-20),
    expiryDate: daysFromNowYmd(45),
    category: "snacks",
    marketingClaims: ["No Refined Sugar", "Natural Protein Boost"],
    openedShelfLifeDays: 7,
    frozenShelfLifeDays: 60,
    preservationTip: "Keep away from stove heat so cocoa butter and nuts do not turn rancid.",
    ingredients: [
      "Roasted Peanuts",
      "Maltodextrin",
      "Palm Oil",
      "Soy Lecithin (E322)",
      "E150d Caramel Color",
      "Cocoa Solids",
      "Artificial Flavor",
    ],
    nutritionalInfo: {
      calories: 240,
      protein: "10g",
      carbs: "28g",
      sugar: "19g",
      fat: "11g",
      sodium: "280mg",
    },
    qrCodeId: "prod_bar_004",
  });

  const paneer = await storage.createProduct({
    name: "Creamy Malai Paneer (200g)",
    price: 9200,
    manufacturingDate: daysFromNowYmd(-4),
    expiryDate: daysFromNowYmd(1),
    category: "dairy",
    marketingClaims: ["High Protein", "Fresh Curd"],
    openedShelfLifeDays: 2,
    frozenShelfLifeDays: 60,
    preservationTip:
      "Submerge leftover paneer cubes in cold water inside a sealed container; replace water daily.",
    ingredients: ["Cow & Buffalo Milk", "Citric Acid"],
    nutritionalInfo: {
      calories: 265,
      protein: "18g",
      carbs: "3g",
      sugar: "2g",
      fat: "20g",
      sodium: "45mg",
    },
    qrCodeId: "prod_paneer_005",
  });

  const spinach = await storage.createProduct({
    name: "Fresh Baby Spinach (250g)",
    price: 4000,
    manufacturingDate: daysFromNowYmd(-2),
    expiryDate: daysFromNowYmd(1),
    category: "produce",
    marketingClaims: ["Farm Picked", "Triple Washed"],
    openedShelfLifeDays: 2,
    frozenShelfLifeDays: 120,
    preservationTip:
      "Line an airtight box with a dry/slightly damp paper towel to absorb condensation and stop wilting.",
    ingredients: ["Fresh Spinach Leaves"],
    nutritionalInfo: {
      calories: 23,
      protein: "3g",
      carbs: "4g",
      fiber: "2.2g",
      sugar: "0g",
      sodium: "79mg",
    },
    qrCodeId: "prod_spinach_006",
  });

  await storage.createProduct({
    name: "Instant Masala Cup Noodles",
    price: 5000,
    manufacturingDate: daysFromNowYmd(-15),
    expiryDate: daysFromNowYmd(90),
    category: "pantry",
    marketingClaims: ["Baked Goodness", "Home Style Masala"],
    openedShelfLifeDays: 14,
    frozenShelfLifeDays: 180,
    preservationTip: "Keep sealed in a dry pantry away from steam.",
    ingredients: [
      "Refined Wheat Flour (Maida)",
      "Palm Oil",
      "Salt",
      "MSG (E621)",
      "Sodium Triphosphate (E451)",
      "Onion Powder",
      "Garlic Powder",
      "E102 Tartrazine",
    ],
    nutritionalInfo: {
      calories: 320,
      protein: "7g",
      carbs: "44g",
      sugar: "3g",
      fat: "13g",
      sodium: "890mg",
    },
    qrCodeId: "prod_noodles_007",
  });

  // Seed default demo shopper 'user123' with household profiles & starter fridge
  let demoUser = await storage.getUserByCustomId("user123");
  if (!demoUser) {
    demoUser = await storage.createUser({
      username: "user_user123",
      password: "user",
      role: "user",
      customId: "user123",
      dailyCalorieGoal: 2000,
      dailyProteinGoal: 95,
      itemsRescued: 4,
      itemsWasted: 0,
    });

    await storage.createHouseholdProfile(demoUser.id, {
      name: "You",
      relation: "Self",
      dietaryTags: ["balanced"],
      isActive: true,
    });
    await storage.createHouseholdProfile(demoUser.id, {
      name: "Dad",
      relation: "Parent",
      dietaryTags: ["diabetic", "low_sodium"],
      isActive: true,
    });
    await storage.createHouseholdProfile(demoUser.id, {
      name: "Aarav",
      relation: "Kid",
      dietaryTags: ["peanut_allergy"],
      isActive: true,
    });

    await storage.createPurchase({
      userId: demoUser.id,
      productId: paneer.id,
      storageState: "sealed",
      quantity: 1,
    });
    await storage.createPurchase({
      userId: demoUser.id,
      productId: spinach.id,
      storageState: "sealed",
      quantity: 1,
    });
    await storage.createPurchase({
      userId: demoUser.id,
      productId: bread.id,
      storageState: "sealed",
      quantity: 1,
    });
    await storage.createPurchase({
      userId: demoUser.id,
      productId: milk.id,
      storageState: "sealed",
      quantity: 1,
    });
  }

  console.log("ExpironGuard v2.0 database seeded successfully");
}
