import { useState } from "react";
import { useHousehold } from "@/hooks/use-household";
import { DIETARY_TAG_OPTIONS } from "@shared/intelligence";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Plus, Shield, Trash2, Users } from "lucide-react";

const PRESETS = [
  {
    label: "+ Dad (Diabetic & Low Sodium)",
    name: "Dad",
    relation: "Parent",
    dietaryTags: ["diabetic", "low_sodium"],
  },
  {
    label: "+ Aarav (Peanut Allergy)",
    name: "Aarav",
    relation: "Kid",
    dietaryTags: ["peanut_allergy"],
  },
  {
    label: "+ Mom (Lactose-Free & Jain)",
    name: "Mom",
    relation: "Parent",
    dietaryTags: ["lactose_free", "jain"],
  },
  {
    label: "+ Guest (Vegan & Gluten-Free)",
    name: "Guest",
    relation: "Guest",
    dietaryTags: ["vegan", "gluten_free"],
  },
];

export function HouseholdShieldPanel() {
  const { profiles, create, update, remove } = useHousehold();
  const [name, setName] = useState("");
  const [relation, setRelation] = useState("Family");
  const [selectedTags, setSelectedTags] = useState<string[]>(["diabetic"]);
  const [showForm, setShowForm] = useState(false);

  const toggleTag = (tagId: string) => {
    setSelectedTags((prev) =>
      prev.includes(tagId) ? prev.filter((t) => t !== tagId) : [...prev, tagId]
    );
  };

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || selectedTags.length === 0) return;
    create.mutate(
      {
        name: name.trim(),
        relation: relation.trim() || "Member",
        dietaryTags: selectedTags,
        isActive: true,
      },
      {
        onSuccess: () => {
          setName("");
          setRelation("Family");
          setSelectedTags(["diabetic"]);
          setShowForm(false);
        },
      }
    );
  };

  return (
    <Card className="p-5 bg-white border border-slate-200/80 shadow-sm space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
            <Shield className="w-5 h-5" />
          </div>
          <div>
            <h3 className="font-display font-bold text-lg text-slate-900">
              Multi-Profile Household Allergy & Diet Shield
            </h3>
            <p className="text-xs text-slate-500">
              Every scan & recipe checks all active family profiles simultaneously.
            </p>
          </div>
        </div>
        <Button
          size="sm"
          variant={showForm ? "outline" : "default"}
          onClick={() => setShowForm((s) => !s)}
        >
          <Plus className="w-4 h-4 mr-1" />
          {showForm ? "Cancel" : "Add Member"}
        </Button>
      </div>

      {/* Existing Profiles */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {profiles.map((profile) => (
          <div
            key={profile.id}
            className={`rounded-xl border p-3.5 transition-all ${
              profile.isActive
                ? "bg-white border-emerald-200 shadow-sm"
                : "bg-slate-50 border-slate-200 opacity-65"
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="font-bold text-slate-900 flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5 text-emerald-600" />
                  {profile.name}
                </div>
                <span className="text-xs text-slate-500">{profile.relation}</span>
              </div>
              <div className="flex items-center gap-2">
                <Switch
                  checked={profile.isActive}
                  onCheckedChange={(checked) =>
                    update.mutate({ id: profile.id, data: { isActive: checked } })
                  }
                  aria-label={`Toggle ${profile.name}`}
                />
                <button
                  type="button"
                  onClick={() => remove.mutate(profile.id)}
                  className="text-slate-400 hover:text-red-600 transition-colors p-1"
                  title="Remove profile"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="flex flex-wrap gap-1 mt-2.5">
              {(profile.dietaryTags || []).map((tag) => {
                const meta = DIETARY_TAG_OPTIONS.find((o) => o.id === tag);
                return (
                  <span
                    key={tag}
                    className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200"
                  >
                    {meta ? meta.label : tag}
                  </span>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      {/* Quick Presets */}
      <div className="flex flex-wrap items-center gap-1.5 pt-1">
        <span className="text-xs font-medium text-slate-500 mr-1">Quick add preset:</span>
        {PRESETS.map((preset) => (
          <button
            key={preset.label}
            type="button"
            onClick={() =>
              create.mutate({
                name: preset.name,
                relation: preset.relation,
                dietaryTags: preset.dietaryTags,
                isActive: true,
              })
            }
            className="text-xs bg-slate-100 hover:bg-emerald-50 hover:text-emerald-700 border border-slate-200 px-2.5 py-1 rounded-full transition-colors"
          >
            {preset.label}
          </button>
        ))}
      </div>

      {/* Add Member Form */}
      {showForm && (
        <form
          onSubmit={handleCreate}
          className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-4 space-y-3"
        >
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold text-slate-700 block mb-1">
                Member Name
              </label>
              <Input
                placeholder="e.g. Grandma, Riya"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-700 block mb-1">
                Relation
              </label>
              <Input
                placeholder="e.g. Parent, Kid, Roommate"
                value={relation}
                onChange={(e) => setRelation(e.target.value)}
              />
            </div>
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-700 block mb-1.5">
              Allergies & Dietary Rules
            </label>
            <div className="flex flex-wrap gap-1.5">
              {DIETARY_TAG_OPTIONS.map((opt) => {
                const active = selectedTags.includes(opt.id);
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => toggleTag(opt.id)}
                    className={`text-xs px-2.5 py-1 rounded-full border transition-all ${
                      active
                        ? "bg-emerald-600 text-white border-emerald-600 font-semibold"
                        : "bg-white text-slate-700 border-slate-200 hover:border-emerald-300"
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          <Button type="submit" size="sm" disabled={create.isPending}>
            {create.isPending ? "Saving..." : "Save Household Profile"}
          </Button>
        </form>
      )}
    </Card>
  );
}
