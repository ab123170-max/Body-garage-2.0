import { FoodItem } from '../types/fitness';

export const FOOD_DATABASE: FoodItem[] = [
  // PROTEINS
  { id: 'chicken_breast', name: 'Chicken Breast (cooked)', servingLabel: '100 g', gramsPerServing: 100, calories: 165, proteinG: 31, carbsG: 0, fatG: 3.6, fiberG: 0, tags: ['high_protein', 'whole_food', 'budget'] },
  { id: 'chicken_thigh', name: 'Chicken Thigh (skinless, cooked)', servingLabel: '100 g', gramsPerServing: 100, calories: 179, proteinG: 25, carbsG: 0, fatG: 8.2, fiberG: 0, tags: ['high_protein', 'whole_food', 'budget'] },
  { id: 'egg_whole', name: 'Whole Egg (large)', servingLabel: '1 egg (50 g)', gramsPerServing: 50, calories: 72, proteinG: 6.3, carbsG: 0.4, fatG: 4.8, fiberG: 0, tags: ['vegetarian', 'high_protein', 'whole_food', 'budget'] },
  { id: 'egg_white', name: 'Liquid Egg Whites', servingLabel: '100 g', gramsPerServing: 100, calories: 52, proteinG: 11, carbsG: 0.7, fatG: 0.2, fiberG: 0, tags: ['vegetarian', 'high_protein', 'budget'] },
  { id: 'salmon', name: 'Atlantic Salmon (cooked)', servingLabel: '100 g', gramsPerServing: 100, calories: 206, proteinG: 22, carbsG: 0, fatG: 12.4, fiberG: 0, tags: ['high_protein', 'whole_food'] },
  { id: 'tuna_canned', name: 'Canned Tuna in Water', servingLabel: '1 can (115 g)', gramsPerServing: 115, calories: 120, proteinG: 27, carbsG: 0, fatG: 1.0, fiberG: 0, tags: ['high_protein', 'budget'] },
  { id: 'lean_beef', name: 'Lean Ground Beef (93/7)', servingLabel: '100 g', gramsPerServing: 100, calories: 176, proteinG: 26, carbsG: 0, fatG: 7.5, fiberG: 0, tags: ['high_protein', 'whole_food'] },
  { id: 'whey_protein', name: 'Whey Protein Isolate', servingLabel: '1 scoop (30 g)', gramsPerServing: 30, calories: 115, proteinG: 25, carbsG: 1.5, fatG: 0.5, fiberG: 0, tags: ['vegetarian', 'high_protein', 'supplement'] },
  { id: 'pea_protein', name: 'Plant / Pea Protein Blend', servingLabel: '1 scoop (32 g)', gramsPerServing: 32, calories: 120, proteinG: 24, carbsG: 2, fatG: 1.5, fiberG: 1, tags: ['vegan', 'vegetarian', 'high_protein', 'supplement'] },
  { id: 'greek_yogurt', name: 'Greek Yogurt (0% plain)', servingLabel: '170 g', gramsPerServing: 170, calories: 100, proteinG: 17, carbsG: 6, fatG: 0.7, fiberG: 0, tags: ['vegetarian', 'high_protein', 'budget'] },
  { id: 'cottage_cheese', name: 'Low-Fat Cottage Cheese', servingLabel: '150 g', gramsPerServing: 150, calories: 120, proteinG: 18, carbsG: 5, fatG: 2.5, fiberG: 0, tags: ['vegetarian', 'high_protein', 'budget'] },
  { id: 'paneer', name: 'Paneer (Indian cottage cheese)', servingLabel: '100 g', gramsPerServing: 100, calories: 265, proteinG: 18, carbsG: 3.4, fatG: 20, fiberG: 0, tags: ['vegetarian', 'high_protein', 'whole_food'] },
  { id: 'tofu_firm', name: 'Extra-Firm Tofu', servingLabel: '100 g', gramsPerServing: 100, calories: 94, proteinG: 10, carbsG: 2, fatG: 5, fiberG: 1.2, tags: ['vegan', 'vegetarian', 'high_protein', 'budget', 'whole_food'] },
  { id: 'tempeh', name: 'Tempeh (cooked)', servingLabel: '100 g', gramsPerServing: 100, calories: 193, proteinG: 19, carbsG: 9, fatG: 11, fiberG: 5, tags: ['vegan', 'vegetarian', 'high_protein', 'whole_food'] },
  { id: 'edamame', name: 'Shelled Edamame (steamed)', servingLabel: '100 g', gramsPerServing: 100, calories: 121, proteinG: 12, carbsG: 9, fatG: 5, fiberG: 5, tags: ['vegan', 'vegetarian', 'high_protein', 'whole_food'] },
  { id: 'turkey_breast', name: 'Roast Turkey Breast', servingLabel: '100 g', gramsPerServing: 100, calories: 135, proteinG: 29, carbsG: 0, fatG: 1.5, fiberG: 0, tags: ['high_protein', 'whole_food'] },
  { id: 'shrimp', name: 'Shrimp / Prawns (cooked)', servingLabel: '100 g', gramsPerServing: 100, calories: 99, proteinG: 24, carbsG: 0.2, fatG: 0.3, fiberG: 0, tags: ['high_protein', 'whole_food'] },

  // CARBS & LEGUMES
  { id: 'oats', name: 'Rolled Oats (dry)', servingLabel: '50 g', gramsPerServing: 50, calories: 190, proteinG: 6.5, carbsG: 34, fatG: 3.4, fiberG: 5, tags: ['vegan', 'vegetarian', 'whole_food', 'budget'] },
  { id: 'jasmine_rice', name: 'Jasmine Rice (cooked)', servingLabel: '150 g', gramsPerServing: 150, calories: 195, proteinG: 4, carbsG: 43, fatG: 0.4, fiberG: 0.6, tags: ['vegan', 'vegetarian', 'budget'] },
  { id: 'white_rice', name: 'White Rice (cooked)', servingLabel: '150 g', gramsPerServing: 150, calories: 195, proteinG: 4, carbsG: 42, fatG: 0.4, fiberG: 0.6, tags: ['vegan', 'vegetarian', 'budget'] },
  { id: 'brown_rice', name: 'Brown Rice (cooked)', servingLabel: '150 g', gramsPerServing: 150, calories: 168, proteinG: 3.8, carbsG: 35, fatG: 1.4, fiberG: 2.7, tags: ['vegan', 'vegetarian', 'whole_food', 'budget'] },
  { id: 'quinoa', name: 'Quinoa (cooked)', servingLabel: '150 g', gramsPerServing: 150, calories: 180, proteinG: 6.6, carbsG: 32, fatG: 2.9, fiberG: 4.2, tags: ['vegan', 'vegetarian', 'whole_food'] },
  { id: 'sweet_potato', name: 'Sweet Potato (baked)', servingLabel: '150 g', gramsPerServing: 150, calories: 135, proteinG: 3, carbsG: 31, fatG: 0.2, fiberG: 4.9, tags: ['vegan', 'vegetarian', 'whole_food', 'budget'] },
  { id: 'potato_baked', name: 'Russet Potato (baked)', servingLabel: '180 g', gramsPerServing: 180, calories: 168, proteinG: 4.5, carbsG: 38, fatG: 0.2, fiberG: 3.8, tags: ['vegan', 'vegetarian', 'whole_food', 'budget'] },
  { id: 'lentils', name: 'Cooked Lentils (dal)', servingLabel: '150 g', gramsPerServing: 150, calories: 174, proteinG: 13.5, carbsG: 30, fatG: 0.6, fiberG: 11.8, tags: ['vegan', 'vegetarian', 'high_protein', 'budget', 'whole_food'] },
  { id: 'chickpeas', name: 'Chickpeas (cooked)', servingLabel: '120 g', gramsPerServing: 120, calories: 196, proteinG: 10.6, carbsG: 33, fatG: 3.1, fiberG: 9.1, tags: ['vegan', 'vegetarian', 'budget', 'whole_food'] },
  { id: 'black_beans', name: 'Black Beans (cooked)', servingLabel: '120 g', gramsPerServing: 120, calories: 158, proteinG: 10.6, carbsG: 28, fatG: 0.6, fiberG: 10.4, tags: ['vegan', 'vegetarian', 'budget', 'whole_food'] },
  { id: 'sourdough_bread', name: 'Sourdough Bread', servingLabel: '2 slices (70 g)', gramsPerServing: 70, calories: 185, proteinG: 7, carbsG: 36, fatG: 1.2, fiberG: 2, tags: ['vegan', 'vegetarian', 'budget'] },
  { id: 'pasta_whole', name: 'Whole-Wheat Pasta (cooked)', servingLabel: '150 g', gramsPerServing: 150, calories: 186, proteinG: 8, carbsG: 39, fatG: 0.8, fiberG: 5.5, tags: ['vegan', 'vegetarian', 'budget', 'whole_food'] },

  // FRUITS & VEGETABLES
  { id: 'banana', name: 'Banana (medium)', servingLabel: '1 banana (118 g)', gramsPerServing: 118, calories: 105, proteinG: 1.3, carbsG: 27, fatG: 0.4, fiberG: 3.1, tags: ['vegan', 'vegetarian', 'whole_food', 'budget'] },
  { id: 'apple', name: 'Apple (medium)', servingLabel: '1 apple (180 g)', gramsPerServing: 180, calories: 95, proteinG: 0.5, carbsG: 25, fatG: 0.3, fiberG: 4.4, tags: ['vegan', 'vegetarian', 'whole_food', 'budget'] },
  { id: 'blueberries', name: 'Blueberries', servingLabel: '100 g', gramsPerServing: 100, calories: 57, proteinG: 0.7, carbsG: 14, fatG: 0.3, fiberG: 2.4, tags: ['vegan', 'vegetarian', 'whole_food'] },
  { id: 'broccoli', name: 'Steamed Broccoli', servingLabel: '100 g', gramsPerServing: 100, calories: 35, proteinG: 2.4, carbsG: 7.2, fatG: 0.4, fiberG: 3.3, tags: ['vegan', 'vegetarian', 'whole_food', 'budget'] },
  { id: 'spinach', name: 'Spinach (cooked)', servingLabel: '100 g', gramsPerServing: 100, calories: 23, proteinG: 3, carbsG: 3.7, fatG: 0.3, fiberG: 2.4, tags: ['vegan', 'vegetarian', 'whole_food', 'budget'] },
  { id: 'bell_pepper', name: 'Red Bell Pepper', servingLabel: '100 g', gramsPerServing: 100, calories: 31, proteinG: 1, carbsG: 6, fatG: 0.3, fiberG: 2.1, tags: ['vegan', 'vegetarian', 'whole_food'] },

  // FATS & DAIRY
  { id: 'avocado', name: 'Avocado', servingLabel: '100 g', gramsPerServing: 100, calories: 160, proteinG: 2, carbsG: 8.5, fatG: 14.7, fiberG: 6.7, tags: ['vegan', 'vegetarian', 'whole_food'] },
  { id: 'peanut_butter', name: 'Natural Peanut Butter', servingLabel: '1 tbsp (16 g)', gramsPerServing: 16, calories: 95, proteinG: 4, carbsG: 3.5, fatG: 8, fiberG: 1.2, tags: ['vegan', 'vegetarian', 'budget', 'whole_food'] },
  { id: 'almonds', name: 'Roasted Almonds', servingLabel: '28 g', gramsPerServing: 28, calories: 164, proteinG: 6, carbsG: 6, fatG: 14, fiberG: 3.5, tags: ['vegan', 'vegetarian', 'whole_food'] },
  { id: 'olive_oil', name: 'Extra-Virgin Olive Oil', servingLabel: '1 tbsp (14 g)', gramsPerServing: 14, calories: 119, proteinG: 0, carbsG: 0, fatG: 13.5, fiberG: 0, tags: ['vegan', 'vegetarian', 'whole_food'] },
  { id: 'whole_milk', name: 'Whole Milk', servingLabel: '250 ml', gramsPerServing: 250, calories: 150, proteinG: 8, carbsG: 12, fatG: 8, fiberG: 0, tags: ['vegetarian', 'budget', 'whole_food'] },
  { id: 'soy_milk', name: 'Unsweetened Soy Milk', servingLabel: '250 ml', gramsPerServing: 250, calories: 85, proteinG: 7, carbsG: 4, fatG: 4, fiberG: 1, tags: ['vegan', 'vegetarian', 'budget'] },
  { id: 'chia_seeds', name: 'Chia Seeds', servingLabel: '2 tbsp (28 g)', gramsPerServing: 28, calories: 138, proteinG: 4.7, carbsG: 12, fatG: 8.7, fiberG: 9.8, tags: ['vegan', 'vegetarian', 'whole_food'] },

  // NEPALI & SOUTH ASIAN BUDGET STAPLES
  { id: 'bhat_steamed_rice', name: 'Bhat (Steamed Nepali Rice)', servingLabel: '1 bowl (180 g)', gramsPerServing: 180, calories: 234, proteinG: 4.5, carbsG: 51, fatG: 0.5, fiberG: 0.8, tags: ['vegan', 'vegetarian', 'budget', 'whole_food'] },
  { id: 'roti_chapati', name: 'Whole-Wheat Roti / Chapati', servingLabel: '2 rotis (80 g)', gramsPerServing: 80, calories: 210, proteinG: 7.2, carbsG: 38, fatG: 3.0, fiberG: 5.2, tags: ['vegan', 'vegetarian', 'budget', 'whole_food'] },
  { id: 'tarkari_mixed_veg', name: 'Tarkari (Mixed Seasonal Veg)', servingLabel: '1 bowl (150 g)', gramsPerServing: 150, calories: 95, proteinG: 3.2, carbsG: 13, fatG: 3.4, fiberG: 4.5, tags: ['vegan', 'vegetarian', 'budget', 'whole_food'] },
  { id: 'chana_chickpeas_nepal', name: 'Chana (Boiled Spiced Chickpeas)', servingLabel: '1 bowl (150 g)', gramsPerServing: 150, calories: 220, proteinG: 12.2, carbsG: 35, fatG: 3.5, fiberG: 9.8, tags: ['vegan', 'vegetarian', 'budget', 'whole_food'] },
  { id: 'rajma_kidney_beans', name: 'Rajma (Red Kidney Beans)', servingLabel: '1 bowl (150 g)', gramsPerServing: 150, calories: 190, proteinG: 12.8, carbsG: 34, fatG: 0.8, fiberG: 10.6, tags: ['vegan', 'vegetarian', 'budget', 'whole_food'] },
  { id: 'soya_chunks_bhatmas', name: 'Soya Chunks / Bhatmas (cooked)', servingLabel: '1 bowl (50 g dry eq.)', gramsPerServing: 150, calories: 173, proteinG: 26, carbsG: 16, fatG: 0.5, fiberG: 6.5, tags: ['vegan', 'vegetarian', 'high_protein', 'budget', 'whole_food'] },
  { id: 'gundruk_saag', name: 'Gundruk / Leafy Saag (cooked)', servingLabel: '1 bowl (120 g)', gramsPerServing: 120, calories: 42, proteinG: 3.8, carbsG: 5.5, fatG: 0.6, fiberG: 3.9, tags: ['vegan', 'vegetarian', 'budget', 'whole_food'] },
];
