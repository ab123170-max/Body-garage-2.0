import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AlarmClock, Droplets, MessageSquareText, Plus, Search, Trash2 } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { FoodItem, MealSlot } from '../types/fitness';
import { getWeeklyNutritionReport, MEAL_PLAN_TEMPLATES, sumMacros } from '../engines/nutrition';
import { shortDateLabel, todayISO } from '../engines/science';
import { APP_IMAGES } from '../assets/images';
import { EmptyState, MetaRow, ModalSheet, ProgressRing, SafeImage } from '../components/ui/Primitives';
import { DailyRoutineAlarmHub } from '../components/bodygarage/DailyRoutineAlarmHub';

const MEAL_SLOTS: MealSlot[] = ['Breakfast', 'Lunch', 'Dinner', 'Snacks'];

export function NutritionView() {
  const {
    db,
    nutritionTargets,
    allFoods,
    addFoodLog,
    deleteFoodLog,
    addCustomFood,
    applyMealTemplateEntries,
    setWaterForDate,
    openMentor,
  } = useApp();

  const [selectedDate, setSelectedDate] = useState(todayISO());
  const [subTab, setSubTab] = useState<'log' | 'planner' | 'report' | 'alarms'>('log');
  const [addModalMeal, setAddModalMeal] = useState<MealSlot | null>(null);
  const [foodSearch, setFoodSearch] = useState('');
  const [dietFilter, setDietFilter] = useState<'all' | 'vegetarian' | 'vegan' | 'budget' | 'high_protein'>('all');
  const [servingsMap, setServingsMap] = useState<Record<string, number>>({});
  const [showCustomModal, setShowCustomModal] = useState(false);

  // Custom food form
  const [cfName, setCfName] = useState('');
  const [cfServing, setCfServing] = useState('100 g');
  const [cfCal, setCfCal] = useState(200);
  const [cfP, setCfP] = useState(20);
  const [cfC, setCfC] = useState(15);
  const [cfF, setCfF] = useState(6);
  const [cfFiber, setCfFiber] = useState(2);

  const dayEntries = useMemo(() => db.foodLogs.filter((e) => e.date === selectedDate), [db.foodLogs, selectedDate]);
  const totals = useMemo(() => sumMacros(dayEntries), [dayEntries]);
  const waterLiters = db.waterLogs.find((w) => w.date === selectedDate)?.liters || 0;
  const weeklyReport = useMemo(() => getWeeklyNutritionReport(db.foodLogs), [db.foodLogs]);

  const filteredFoods = useMemo(() => {
    const q = foodSearch.trim().toLowerCase();
    return allFoods.filter((f) => {
      if (dietFilter !== 'all' && !f.tags.includes(dietFilter)) return false;
      if (q && !f.name.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [allFoods, foodSearch, dietFilter]);

  const handleLogFood = (food: FoodItem) => {
    if (!addModalMeal) return;
    const servings = Math.max(0.25, servingsMap[food.id] || 1);
    addFoodLog({
      date: selectedDate,
      meal: addModalMeal,
      foodId: food.id,
      foodName: food.name,
      servings,
      calories: Math.round(food.calories * servings),
      proteinG: Math.round(food.proteinG * servings * 10) / 10,
      carbsG: Math.round(food.carbsG * servings * 10) / 10,
      fatG: Math.round(food.fatG * servings * 10) / 10,
      fiberG: Math.round(food.fiberG * servings * 10) / 10,
    });
  };

  const handleCreateCustomFood = (e: React.FormEvent) => {
    e.preventDefault();
    if (!cfName.trim()) return;
    addCustomFood({
      name: cfName.trim(),
      servingLabel: cfServing.trim() || '1 serving',
      gramsPerServing: 100,
      calories: Number(cfCal) || 0,
      proteinG: Number(cfP) || 0,
      carbsG: Number(cfC) || 0,
      fatG: Number(cfF) || 0,
      fiberG: Number(cfFiber) || 0,
      tags: ['high_protein'],
    });
    setCfName('');
    setShowCustomModal(false);
  };

  const applyTemplate = (templateId: string) => {
    const tpl = MEAL_PLAN_TEMPLATES.find((t) => t.id === templateId);
    if (!tpl) return;
    const entries = tpl.meals.flatMap((m) =>
      m.items
        .map((it) => {
          const food = allFoods.find((f) => f.id === it.foodId);
          if (!food) return null;
          return {
            date: selectedDate,
            meal: m.slot,
            foodId: food.id,
            foodName: food.name,
            servings: it.servings,
            calories: Math.round(food.calories * it.servings),
            proteinG: Math.round(food.proteinG * it.servings * 10) / 10,
            carbsG: Math.round(food.carbsG * it.servings * 10) / 10,
            fatG: Math.round(food.fatG * it.servings * 10) / 10,
            fiberG: Math.round(food.fiberG * it.servings * 10) / 10,
          };
        })
        .filter((x): x is NonNullable<typeof x> => x !== null)
    );
    applyMealTemplateEntries(entries);
    setSubTab('log');
  };

  const remainingCal = nutritionTargets.calories - totals.calories;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-[#111318] dark:text-white">
            Smart Nutrition Engine
          </h1>
          <MetaRow
            className="mt-1"
            items={[
              `${nutritionTargets.formulaLabel}`,
              `BMR ${nutritionTargets.bmr} kcal`,
              `TDEE ${nutritionTargets.tdee} kcal`,
            ]}
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() =>
              openMentor({
                mode: 'nutrition_advice',
                prompt: 'Check my calories, protein, carbs, fat, and hydration logged today and suggest practical meal adjustments for my goal.',
              })
            }
            className="min-h-[40px] px-3.5 rounded-xl bg-orange-600/12 border border-orange-500/30 text-orange-700 dark:text-orange-300 text-xs font-semibold flex items-center gap-1.5 hover:bg-orange-600/20 whitespace-nowrap"
          >
            <MessageSquareText className="w-3.5 h-3.5" /> Review Today
          </button>
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            aria-label="Selected date"
            className="min-h-[40px] px-3 rounded-xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] text-xs font-mono-num"
          />
          <div className="inline-flex items-center p-1 rounded-xl bg-[#EBECEF] dark:bg-[#161A21] border border-[#E2E5EA] dark:border-[#222730]">
            {(['log', 'planner', 'report', 'alarms'] as const).map((t) => (
              <button
                key={t}
                onClick={() => setSubTab(t)}
                className={`min-h-[34px] px-3.5 rounded-lg text-xs font-semibold capitalize transition-colors inline-flex items-center gap-1.5 ${
                  subTab === t
                    ? 'bg-white dark:bg-[#232832] text-[#111318] dark:text-white shadow-sm'
                    : 'text-[#5A6270] dark:text-[#949BA6]'
                }`}
              >
                {t === 'alarms' && <AlarmClock className="w-3.5 h-3.5 text-orange-500" />}
                {t === 'alarms' ? 'Meal & Water Alarms' : t}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* MACRO TARGET SUMMARY BAR */}
      <section className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-5 grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
        <div className="lg:col-span-4 flex items-center gap-4">
          <ProgressRing
            value={totals.calories}
            max={nutritionTargets.calories}
            size={84}
            strokeWidth={7}
            label={`${totals.calories}`}
            sublabel="kcal"
          />
          <div>
            <p className="text-xs text-[#5A6270] dark:text-[#949BA6]">Daily Calorie Target</p>
            <p className="font-mono-num text-2xl font-bold text-[#111318] dark:text-white">
              {nutritionTargets.calories} <span className="text-xs font-medium text-[#5A6270]">kcal</span>
            </p>
            <p
              className={`text-xs font-semibold mt-0.5 ${
                remainingCal >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'
              }`}
            >
              {remainingCal >= 0 ? `${remainingCal} kcal remaining` : `${Math.abs(remainingCal)} kcal over target`}
            </p>
          </div>
        </div>

        <div className="lg:col-span-6 grid grid-cols-2 sm:grid-cols-4 gap-4">
          {[
            { label: 'Protein', val: totals.proteinG, target: nutritionTargets.proteinG, color: 'bg-emerald-500' },
            { label: 'Carbs', val: totals.carbsG, target: nutritionTargets.carbsG, color: 'bg-orange-500' },
            { label: 'Fat', val: totals.fatG, target: nutritionTargets.fatG, color: 'bg-amber-500' },
            { label: 'Fiber', val: totals.fiberG, target: nutritionTargets.fiberG, color: 'bg-sky-500' },
          ].map((m) => (
            <div key={m.label} className="space-y-1.5">
              <div className="flex items-baseline justify-between text-xs">
                <span className="font-semibold text-[#111318] dark:text-white">{m.label}</span>
                <span className="font-mono-num text-[11px] text-[#5A6270] dark:text-[#949BA6]">
                  {Math.round(m.val)}/{m.target}g
                </span>
              </div>
              <div className="h-2 rounded-full bg-slate-200 dark:bg-[#222730] overflow-hidden">
                <div
                  className={`h-full ${m.color} rounded-full transition-all duration-300`}
                  style={{ width: `${Math.min(100, (m.val / Math.max(1, m.target)) * 100)}%` }}
                />
              </div>
            </div>
          ))}
        </div>

        <div className="lg:col-span-2 flex lg:flex-col items-center justify-between lg:justify-center gap-2 border-t lg:border-t-0 lg:border-l border-[#E2E5EA] dark:border-[#222730] pt-3 lg:pt-0 lg:pl-4">
          <div className="text-center">
            <p className="text-[11px] text-[#5A6270] dark:text-[#949BA6]">Water</p>
            <p className="font-mono-num text-base font-bold text-[#111318] dark:text-white">
              {waterLiters.toFixed(2)} / {db.settings.waterTargetLiters} L
            </p>
          </div>
          <div className="flex gap-1.5">
            <button
              onClick={() => setWaterForDate(selectedDate, waterLiters - 0.25)}
              className="min-h-[34px] px-2.5 rounded-lg border border-[#E2E5EA] dark:border-[#262C36] text-xs font-semibold"
            >
              -
            </button>
            <button
              onClick={() => setWaterForDate(selectedDate, waterLiters + 0.25)}
              className="min-h-[34px] px-3 rounded-lg bg-sky-600 text-white text-xs font-semibold flex items-center gap-1 hover:bg-sky-500"
            >
              <Droplets className="w-3.5 h-3.5" /> +250
            </button>
          </div>
        </div>
      </section>

      {subTab === 'log' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs text-[#5A6270] dark:text-[#949BA6]">
              Log meals using {allFoods.length} verified whole-food, vegetarian, vegan, and custom entries.
            </p>
            <button
              onClick={() => setShowCustomModal(true)}
              className="min-h-[38px] px-3.5 rounded-xl border border-[#E2E5EA] dark:border-[#262C36] text-xs font-semibold hover:bg-slate-100 dark:hover:bg-[#1C2027] whitespace-nowrap"
            >
              + Create Custom Food
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {MEAL_SLOTS.map((slot) => {
              const items = dayEntries.filter((e) => e.meal === slot);
              const slotCal = items.reduce((s, e) => s + e.calories, 0);
              return (
                <div
                  key={slot}
                  className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] overflow-hidden flex flex-col"
                >
                  <div className="px-5 py-3.5 border-b border-[#E2E5EA] dark:border-[#222730] flex items-center justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-bold text-[#111318] dark:text-white">{slot}</h3>
                      <p className="text-[11px] font-mono-num text-[#5A6270] dark:text-[#949BA6]">{slotCal} kcal</p>
                    </div>
                    <button
                      onClick={() => setAddModalMeal(slot)}
                      className="min-h-[36px] px-3 rounded-lg bg-orange-600/12 text-orange-600 dark:text-orange-400 text-xs font-semibold flex items-center gap-1 hover:bg-orange-600/20"
                    >
                      <Plus className="w-3.5 h-3.5" /> Add Food
                    </button>
                  </div>

                  {items.length === 0 ? (
                    <div className="p-5 text-xs text-[#5A6270] dark:text-[#949BA6]">No entries logged for {slot.toLowerCase()}.</div>
                  ) : (
                    <div className="divide-y divide-[#E2E5EA] dark:divide-[#1E232B]">
                      {items.map((item) => (
                        <div key={item.id} className="px-5 py-3 flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-[#111318] dark:text-white truncate">{item.foodName}</p>
                            <MetaRow
                              items={[
                                `${item.servings} srv`,
                                `P ${item.proteinG}g`,
                                `C ${item.carbsG}g`,
                                `F ${item.fatG}g`,
                              ]}
                            />
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <span className="font-mono-num text-xs font-bold text-[#111318] dark:text-white">
                              {item.calories}
                            </span>
                            <button
                              onClick={() => deleteFoodLog(item.id)}
                              aria-label="Remove entry"
                              className="min-h-[32px] min-w-[32px] flex items-center justify-center rounded-lg text-[#5A6270] hover:text-red-500 hover:bg-red-500/10"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {subTab === 'planner' && (
        <div className="space-y-5">
          <div className="relative rounded-2xl overflow-hidden border border-[#E2E5EA] dark:border-[#222730] h-44">
            <SafeImage src={APP_IMAGES.mealPrep} alt="Bodybuilding meal prep bowl" className="w-full h-full object-cover" />
            <div className="absolute inset-0 bg-gradient-to-r from-black/85 via-black/55 to-transparent flex items-center p-6">
              <div className="max-w-lg text-white">
                <h2 className="font-display text-2xl sm:text-3xl font-extrabold">One-Tap Meal Plan Templates</h2>
                <p className="text-xs text-slate-200 mt-1">
                  Apply a full day tailored to standard hypertrophy, vegetarian, vegan, or budget-conscious food availability.
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {MEAL_PLAN_TEMPLATES.map((tpl) => (
              <div
                key={tpl.id}
                className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-5 flex flex-col justify-between gap-4"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <h3 className="text-base font-bold text-[#111318] dark:text-white">{tpl.name}</h3>
                    <span className="text-xs capitalize text-orange-600 dark:text-orange-400 font-semibold">
                      {tpl.preference.replace('_', ' ')}
                    </span>
                  </div>
                  <p className="text-xs text-[#5A6270] dark:text-[#949BA6] mt-1.5 leading-relaxed">{tpl.description}</p>
                  <div className="mt-3 space-y-1 text-xs text-[#5A6270] dark:text-[#949BA6]">
                    {tpl.meals.map((m) => (
                      <p key={m.slot}>
                        <strong className="text-[#111318] dark:text-white">{m.slot}:</strong>{' '}
                        {m.items.map((it) => allFoods.find((f) => f.id === it.foodId)?.name).filter(Boolean).join(', ')}
                      </p>
                    ))}
                  </div>
                </div>
                <button
                  onClick={() => applyTemplate(tpl.id)}
                  className="min-h-[42px] px-4 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-semibold transition-colors"
                >
                  Apply to {selectedDate}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {subTab === 'report' && (
        <div className="space-y-5">
          <div className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-5">
            <h2 className="text-base font-bold text-[#111318] dark:text-white">7-Day Calorie Intake</h2>
            <p className="text-xs text-[#5A6270] dark:text-[#949BA6] mt-0.5">
              Target line: {nutritionTargets.calories} kcal/day · Logged entries only
            </p>
            {weeklyReport.every((d) => d.entriesCount === 0) ? (
              <div className="mt-4">
                <EmptyState
                  title="No nutrition data logged this week"
                  description="Start adding meals or apply a meal plan template to populate your 7-day calorie and protein consistency chart."
                  actionLabel="Log First Meal"
                  onAction={() => {
                    setSubTab('log');
                    setAddModalMeal('Breakfast');
                  }}
                />
              </div>
            ) : (
              <div className="h-64 mt-4">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={weeklyReport.map((d) => ({ ...d, label: shortDateLabel(d.date) }))}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,155,166,0.2)" vertical={false} />
                    <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#949BA6' }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fontSize: 11, fill: '#949BA6' }} axisLine={false} tickLine={false} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#13161B',
                        borderColor: '#262C36',
                        borderRadius: '12px',
                        fontSize: '12px',
                        color: '#F2F4F7',
                      }}
                    />
                    <Bar dataKey="calories" name="Calories (kcal)" fill="#F97316" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>
        </div>
      )}

      {subTab === 'alarms' && (
        <DailyRoutineAlarmHub
          initialView="nutrition_water"
          onOpenNutrition={() => setSubTab('log')}
        />
      )}

      {/* ADD FOOD MODAL */}
      <ModalSheet
        open={!!addModalMeal}
        onClose={() => setAddModalMeal(null)}
        title={`Add Food to ${addModalMeal || ''}`}
        subtitle={selectedDate}
      >
        <div className="space-y-4">
          <div className="relative">
            <Search className="w-4 h-4 text-[#5A6270] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={foodSearch}
              onChange={(e) => setFoodSearch(e.target.value)}
              placeholder="Search chicken, oats, tofu, rice, lentils..."
              className="w-full min-h-[42px] pl-10 pr-4 rounded-xl bg-[#F5F6F8] dark:bg-[#1A1E26] border border-[#E2E5EA] dark:border-[#262C36] text-sm"
            />
          </div>

          <div className="flex flex-wrap gap-1.5">
            {(['all', 'high_protein', 'vegetarian', 'vegan', 'budget'] as const).map((tag) => (
              <button
                key={tag}
                onClick={() => setDietFilter(tag)}
                className={`min-h-[32px] px-3 rounded-lg text-xs font-semibold capitalize border ${
                  dietFilter === tag
                    ? 'bg-orange-600 text-white border-orange-600'
                    : 'border-[#E2E5EA] dark:border-[#262C36] text-[#5A6270] dark:text-[#949BA6]'
                }`}
              >
                {tag.replace('_', ' ')}
              </button>
            ))}
          </div>

          <div className="divide-y divide-[#E2E5EA] dark:divide-[#222730] max-h-[50vh] overflow-y-auto">
            {filteredFoods.map((food) => (
              <div key={food.id} className="py-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#111318] dark:text-white truncate">{food.name}</p>
                  <MetaRow
                    items={[
                      food.servingLabel,
                      `${food.calories} kcal`,
                      `P ${food.proteinG}g`,
                      `C ${food.carbsG}g`,
                      `F ${food.fatG}g`,
                    ]}
                  />
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <input
                    type="number"
                    min="0.25"
                    step="0.25"
                    value={servingsMap[food.id] ?? 1}
                    onChange={(e) => setServingsMap((p) => ({ ...p, [food.id]: Number(e.target.value) || 1 }))}
                    aria-label={`${food.name} servings`}
                    className="w-16 min-h-[36px] px-2 rounded-lg bg-[#F5F6F8] dark:bg-[#1A1E26] border border-[#E2E5EA] dark:border-[#262C36] font-mono-num text-xs text-center"
                  />
                  <button
                    onClick={() => handleLogFood(food)}
                    className="min-h-[36px] px-3 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-xs font-semibold"
                  >
                    Add
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </ModalSheet>

      {/* CUSTOM FOOD MODAL */}
      <ModalSheet open={showCustomModal} onClose={() => setShowCustomModal(false)} title="Create Custom Food">
        <form onSubmit={handleCreateCustomFood} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="text-xs space-y-1">
              <span className="font-semibold">Food Name</span>
              <input
                required
                value={cfName}
                onChange={(e) => setCfName(e.target.value)}
                placeholder="e.g., Homemade Protein Shake"
                className="w-full min-h-[40px] px-3 rounded-xl bg-[#F5F6F8] dark:bg-[#1A1E26] border border-[#E2E5EA] dark:border-[#262C36]"
              />
            </label>
            <label className="text-xs space-y-1">
              <span className="font-semibold">Serving Label</span>
              <input
                value={cfServing}
                onChange={(e) => setCfServing(e.target.value)}
                className="w-full min-h-[40px] px-3 rounded-xl bg-[#F5F6F8] dark:bg-[#1A1E26] border border-[#E2E5EA] dark:border-[#262C36]"
              />
            </label>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            <label className="text-xs space-y-1">
              <span className="font-semibold">Calories</span>
              <input type="number" value={cfCal} onChange={(e) => setCfCal(Number(e.target.value))} className="w-full min-h-[40px] px-3 rounded-xl bg-[#F5F6F8] dark:bg-[#1A1E26] border border-[#E2E5EA] dark:border-[#262C36] font-mono-num" />
            </label>
            <label className="text-xs space-y-1">
              <span className="font-semibold">Protein (g)</span>
              <input type="number" value={cfP} onChange={(e) => setCfP(Number(e.target.value))} className="w-full min-h-[40px] px-3 rounded-xl bg-[#F5F6F8] dark:bg-[#1A1E26] border border-[#E2E5EA] dark:border-[#262C36] font-mono-num" />
            </label>
            <label className="text-xs space-y-1">
              <span className="font-semibold">Carbs (g)</span>
              <input type="number" value={cfC} onChange={(e) => setCfC(Number(e.target.value))} className="w-full min-h-[40px] px-3 rounded-xl bg-[#F5F6F8] dark:bg-[#1A1E26] border border-[#E2E5EA] dark:border-[#262C36] font-mono-num" />
            </label>
            <label className="text-xs space-y-1">
              <span className="font-semibold">Fat (g)</span>
              <input type="number" value={cfF} onChange={(e) => setCfF(Number(e.target.value))} className="w-full min-h-[40px] px-3 rounded-xl bg-[#F5F6F8] dark:bg-[#1A1E26] border border-[#E2E5EA] dark:border-[#262C36] font-mono-num" />
            </label>
            <label className="text-xs space-y-1">
              <span className="font-semibold">Fiber (g)</span>
              <input type="number" value={cfFiber} onChange={(e) => setCfFiber(Number(e.target.value))} className="w-full min-h-[40px] px-3 rounded-xl bg-[#F5F6F8] dark:bg-[#1A1E26] border border-[#E2E5EA] dark:border-[#262C36] font-mono-num" />
            </label>
          </div>
          <button type="submit" className="w-full min-h-[44px] rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-sm font-semibold">
            Save Custom Food
          </button>
        </form>
      </ModalSheet>
    </div>
  );
}
