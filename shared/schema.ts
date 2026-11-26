import {
  pgTable,
  text,
  serial,
  integer,
  boolean,
  timestamp,
  jsonb,
} from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

// === TABLE DEFINITIONS ===

export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  username: text("username").notNull().unique(),
  password: text("password").notNull(),
  role: text("role").notNull().default("user"), // 'admin' or 'user'
  customId: text("custom_id"),
  dailyCalorieGoal: integer("daily_calorie_goal").notNull().default(2000),
  dailyProteinGoal: integer("daily_protein_goal").notNull().default(90),
  itemsRescued: integer("items_rescued").notNull().default(0),
  itemsWasted: integer("items_wasted").notNull().default(0),
});

export const products = pgTable("products", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  price: integer("price").notNull(), // In paise / smallest currency unit
  manufacturingDate: timestamp("manufacturing_date", { mode: "string" }).notNull(),
  expiryDate: timestamp("expiry_date", { mode: "string" }).notNull(),
  nutritionalInfo: jsonb("nutritional_info").notNull(),
  ingredients: text("ingredients").array(),
  qrCodeId: text("qr_code_id").notNull().unique(),
  category: text("category").notNull().default("general"),
  marketingClaims: text("marketing_claims").array(),
  openedShelfLifeDays: integer("opened_shelf_life_days"),
  frozenShelfLifeDays: integer("frozen_shelf_life_days"),
  preservationTip: text("preservation_tip"),
});

export const purchases = pgTable("purchases", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").notNull(), // References users.id
  productId: integer("product_id").notNull(), // References products.id
  purchasedAt: timestamp("purchased_at", { mode: "string" }).defaultNow(),
  storageState: text("storage_state").notNull().default("sealed"), // 'sealed' | 'opened' | 'frozen'
  openedAt: timestamp("opened_at", { mode: "string" }),
  frozenAt: timestamp("frozen_at", { mode: "string" }),
  effectiveExpiryDate: timestamp("effective_expiry_date", { mode: "string" }),
  quantity: integer("quantity").notNull().default(1),
});

export const householdProfiles = pgTable("household_profiles", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").notNull(), // References users.id
  name: text("name").notNull(),
  relation: text("relation").notNull().default("Member"),
  dietaryTags: text("dietary_tags").array().notNull(),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at", { mode: "string" }).defaultNow(),
});

// === SCHEMAS ===

export const insertUserSchema = createInsertSchema(users).omit({ id: true });

const baseInsertProductSchema = createInsertSchema(products).omit({ id: true });
export const insertProductSchema = baseInsertProductSchema.extend({
  manufacturingDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Invalid manufacturingDate (YYYY-MM-DD)"),
  expiryDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Invalid expiryDate (YYYY-MM-DD)"),
  category: z.string().optional().default("general"),
  marketingClaims: z.array(z.string()).optional().default([]),
  openedShelfLifeDays: z.number().int().positive().nullable().optional(),
  frozenShelfLifeDays: z.number().int().positive().nullable().optional(),
  preservationTip: z.string().nullable().optional(),
});

export const insertPurchaseSchema = createInsertSchema(purchases).omit({
  id: true,
  purchasedAt: true,
});

export const insertHouseholdProfileSchema = createInsertSchema(householdProfiles)
  .omit({ id: true, createdAt: true, userId: true })
  .extend({
    name: z.string().trim().min(1, "Profile name is required").max(40),
    relation: z.string().trim().min(1).max(30).default("Member"),
    dietaryTags: z.array(z.string()).min(1, "Select at least one dietary rule or preference"),
    isActive: z.boolean().optional().default(true),
  });

// === EXPLICIT TYPES ===

export type User = typeof users.$inferSelect;
export type InsertUser = z.infer<typeof insertUserSchema>;

export type Product = typeof products.$inferSelect;
export type InsertProduct = z.infer<typeof insertProductSchema>;

export type Purchase = typeof purchases.$inferSelect;
export type InsertPurchase = z.infer<typeof insertPurchaseSchema>;

export type HouseholdProfile = typeof householdProfiles.$inferSelect;
export type InsertHouseholdProfile = z.infer<typeof insertHouseholdProfileSchema>;

export type StorageState = "sealed" | "opened" | "frozen";

export type LoginRequest = {
  username?: string;
  customId?: string;
  password?: string;
};

export type ProductResponse = Product & {
  isExpired: boolean;
  expiresInDays: number;
};
