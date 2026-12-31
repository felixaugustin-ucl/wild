// Receipt amounts are net, after discounts; VAT is applied to the total.
window.wildCalculationConfig = {
  foodBill: {
    vatRate: 0.07,
    items: [
      { name: "Oliven (580 g)", netAmount: 4.49 },
      { name: "Weizentortillas (3 × 18 Stück)", netAmount: 10.77 },
      { name: "Tortilla-Chips (2 × 750 g)", netAmount: 6.78 },
      { name: "Crème fraîche (2 × 1 kg)", netAmount: 12.78 },
      { name: "Butter (250 g)", netAmount: 0.93 },
      { name: "Geriebener Cheddar (1 kg)", netAmount: 10.99 },
      { name: "Bacon (200 g)", netAmount: 2.49 },
      { name: "Mais-Hähnchen (4,724 kg)", netAmount: 28.30 },
      { name: "Avocados (6 Stück)", netAmount: 7.74 },
      { name: "Kartoffeln (10 kg)", netAmount: 8.99 },
      { name: "Rotkohl (1 Stück)", netAmount: 1.79 }
    ]
  },
  beverages: [
    { name: "Bier", quantityPerGuest: 3, unitPrice: 0.80, unit: "Flaschen", label: "3 Flaschen à 0,80 €" },
    { name: "Cola", quantityPerGuest: 2, unitPrice: 1.42, unit: "Liter", label: "2 Liter à 1,42 €/l" }
  ]
};
