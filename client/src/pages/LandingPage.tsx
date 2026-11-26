import React from "react";
import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { motion } from "framer-motion";
import {
  ShieldCheck,
  ScanLine,
  ArrowRight,
  AlertTriangle,
  Flame,
  ChefHat,
  CalendarDays,
  Mic,
  Clock,
  Lightbulb,
  Users,
  Sparkles,
  PackageCheck,
} from "lucide-react";

const FadeIn = ({
  children,
  delay = 0,
  className = "",
}: {
  children: React.ReactNode;
  delay?: number;
  className?: string;
}) => (
  <motion.div
    initial={{ opacity: 0, y: 20 }}
    whileInView={{ opacity: 1, y: 0 }}
    viewport={{ once: true, margin: "-80px" }}
    transition={{ duration: 0.5, delay }}
    className={className}
  >
    {children}
  </motion.div>
);

const FEATURES = [
  {
    icon: <AlertTriangle className="h-5 w-5 text-red-500" />,
    title: 'Ingredient "BS Detector"',
    desc: 'Exposes deceptive packaging claims ("No Refined Sugar" → Maltodextrin), decodes E-numbers, and computes NOVA 1–4 & Health Grade A–F.',
  },
  {
    icon: <Users className="h-5 w-5 text-emerald-600" />,
    title: "Household Allergy & Diet Shield",
    desc: "Checks You, Dad, Kids & Guests simultaneously for diabetes, sodium, peanuts, lactose, gluten, vegan & Jain diets on every scan.",
  },
  {
    icon: <Clock className="h-5 w-5 text-amber-600" />,
    title: 'Dynamic "Opened" & "Frozen" Timers',
    desc: "One tap adjusts live countdowns when milk is opened (3d) or bread moves to the freezer (+90d).",
  },
  {
    icon: <Flame className="h-5 w-5 text-orange-500" />,
    title: '"Eat Me First" Heatmap + Swipe Delete',
    desc: "Visual Red → Amber → Green urgency board. Swipe right or tap Ate It to delete consumed items cleanly from purchase history.",
  },
  {
    icon: <Mic className="h-5 w-5 text-indigo-600" />,
    title: "Voice-First Kitchen Mode",
    desc: 'Hands messy? Speak naturally: "I finished the bread and just opened the milk" to update timers & history instantly.',
  },
  {
    icon: <ChefHat className="h-5 w-5 text-amber-500" />,
    title: 'AI "Rescue My Fridge" Chef',
    desc: "Turns your 2–4 soonest-expiring items into 15-minute recipes filtered by appliance with built-in step timers.",
  },
  {
    icon: <CalendarDays className="h-5 w-5 text-indigo-500" />,
    title: "3-Day Macro & Expiry Meal Planner",
    desc: "Generates a 3-day Breakfast/Lunch/Snack/Dinner plan aligned with your calorie & protein goals while clearing expiring food.",
  },
  {
    icon: <PackageCheck className="h-5 w-5 text-teal-600" />,
    title: "Smart Duplicate-Buy Blocker",
    desc: "Alerts you in-store before buying an item you already have sitting in your fridge at home.",
  },
  {
    icon: <Lightbulb className="h-5 w-5 text-emerald-500" />,
    title: "Preservation Coach",
    desc: "Actionable science-backed storage hacks per food category to double freshness and stop preventable spoilage.",
  },
];

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-white text-slate-900 selection:bg-emerald-200">
      {/* Navbar */}
      <nav
        className="fixed top-0 left-0 right-0 z-50 bg-white/85 backdrop-blur-md border-b border-slate-200/70"
        style={{ paddingTop: "env(safe-area-inset-top)" }}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex justify-between items-center">
          <div className="flex items-center gap-2">
            <div className="bg-emerald-600 p-1.5 rounded-lg shadow-sm">
              <ShieldCheck className="h-6 w-6 text-white" />
            </div>
            <span className="font-display text-2xl font-bold text-slate-900 tracking-tight">
              ExpironGuard
            </span>
            <Badge className="bg-emerald-600 text-white">v2.0</Badge>
          </div>
          <div className="flex items-center gap-4">
            <a
              href="#features"
              className="hidden sm:inline text-sm font-medium text-slate-600 hover:text-emerald-600"
            >
              Features
            </a>
            <a
              href="#about"
              className="hidden sm:inline text-sm font-medium text-slate-600 hover:text-emerald-600"
            >
              About
            </a>
            <Link href="/auth">
              <Button className="bg-emerald-600 hover:bg-emerald-700 text-white rounded-full px-5 shadow-sm">
                Launch v2.0 App
              </Button>
            </Link>
          </div>
        </div>
      </nav>

      {/* Hero */}
      <section className="relative pt-32 pb-20 lg:pt-40 lg:pb-24 overflow-hidden">
        <div className="absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-emerald-50 via-white to-white" />
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid lg:grid-cols-2 gap-12 items-center">
          <FadeIn>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-100 text-emerald-800 text-xs font-semibold mb-5 border border-emerald-200">
              <Sparkles className="w-3.5 h-3.5" />
              Pure Software • NVIDIA AI + Smart Kitchen OS
            </div>
            <h1 className="text-4xl sm:text-6xl font-display font-bold text-slate-900 leading-tight mb-6">
              Decode food labels.{" "}
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-emerald-600 to-teal-500">
                Rescue every fridge.
              </span>
            </h1>
            <p className="text-lg text-slate-600 mb-8 max-w-xl leading-relaxed">
              ExpironGuard v2.0 combines an Ingredient BS Detector, Multi-Profile Household Allergy Shield, dynamic Opened/Frozen expiry timers, Voice Kitchen Mode, and an AI Rescue Chef in one clean app.
            </p>
            <div className="flex flex-wrap gap-4">
              <Link href="/auth">
                <Button
                  size="lg"
                  className="bg-emerald-600 hover:bg-emerald-700 text-white h-13 px-8 rounded-full shadow-lg text-base font-bold gap-2"
                >
                  Try Demo Dashboard <ArrowRight className="w-5 h-5" />
                </Button>
              </Link>
              <a href="#features">
                <Button
                  size="lg"
                  variant="outline"
                  className="h-13 px-8 rounded-full text-base"
                >
                  Explore 9 v2.0 Upgrades
                </Button>
              </a>
            </div>
          </FadeIn>

          <FadeIn delay={0.15}>
            <div className="bg-white border border-slate-200 rounded-3xl shadow-2xl p-6 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Live Label Audit Preview
                  </span>
                  <h3 className="font-bold text-xl text-slate-900">
                    ChocoCrunch Energy Bar
                  </h3>
                </div>
                <div className="bg-orange-500 text-white font-display font-bold w-11 h-11 rounded-xl flex items-center justify-center text-xl">
                  D
                </div>
              </div>

              <div className="rounded-xl bg-red-50 border border-red-200 p-3 text-xs text-red-900">
                <strong>BS Detector:</strong> Claims “No Refined Sugar” — contains{" "}
                <strong>Maltodextrin + Palm Oil + E150d</strong> (NOVA 4/4).
              </div>

              <div className="flex flex-wrap gap-1.5">
                <span className="text-xs px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-medium">
                  Safe for You
                </span>
                <span className="text-xs px-2.5 py-1 rounded-full bg-amber-50 text-amber-800 border border-amber-200 font-medium">
                  Hidden glycemic sugar for Dad
                </span>
                <span className="text-xs px-2.5 py-1 rounded-full bg-red-50 text-red-700 border border-red-200 font-medium">
                  Contains Peanuts for Aarav
                </span>
              </div>

              <div className="flex items-center justify-between pt-2 border-t text-xs text-slate-500">
                <span className="flex items-center gap-1.5">
                  <ScanLine className="w-4 h-4 text-emerald-600" />
                  Instant Scan + Duplicate Check
                </span>
                <span className="font-semibold text-emerald-700">
                  ExpironGuard v2.0
                </span>
              </div>
            </div>
          </FadeIn>
        </div>
      </section>

      {/* 9 Feature Grid */}
      <section id="features" className="py-20 bg-slate-50 border-t border-slate-200/70">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto mb-14">
            <h2 className="text-3xl lg:text-4xl font-display font-bold text-slate-900 mb-3">
              Everything new in ExpironGuard v2.0
            </h2>
            <p className="text-slate-600">
              Built as a pure-software kitchen intelligence and label safety ecosystem.
            </p>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {FEATURES.map((f, idx) => (
              <FadeIn key={f.title} delay={idx * 0.04}>
                <div className="bg-white border border-slate-200/80 rounded-2xl p-6 h-full shadow-sm hover:shadow-md transition-shadow">
                  <div className="w-11 h-11 rounded-xl bg-slate-100 flex items-center justify-center mb-4">
                    {f.icon}
                  </div>
                  <h3 className="font-display font-bold text-lg text-slate-900 mb-2">
                    {f.title}
                  </h3>
                  <p className="text-sm text-slate-600 leading-relaxed">{f.desc}</p>
                </div>
              </FadeIn>
            ))}
          </div>
        </div>
      </section>

      {/* Creator / About */}
      <section id="about" className="py-20 bg-white border-t border-slate-100">
        <div className="max-w-4xl mx-auto px-4 text-center space-y-4">
          <Badge variant="outline" className="border-emerald-300 text-emerald-700">
            Built by Aaradhya Vanakhade
          </Badge>
          <h2 className="text-3xl font-display font-bold text-slate-900">
            Technology that solves everyday kitchen & retail problems
          </h2>
          <p className="text-slate-600 leading-relaxed">
            Created as a practical, zero-waste food intelligence platform for families, students, and smart grocery stores—helping protect health and cut avoidable food waste.
          </p>
          <div className="pt-4">
            <Link href="/auth">
              <Button
                size="lg"
                className="bg-slate-900 hover:bg-slate-800 text-white rounded-full px-8"
              >
                Open ExpironGuard v2.0
              </Button>
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
