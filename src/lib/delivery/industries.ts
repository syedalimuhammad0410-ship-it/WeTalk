/**
 * Delivery AI industry library: courier-prospect categories and subcategories (owner's spec, Part 5).
 * `checks` are cargo / regulatory / insurance / size cautions Claude must apply before calling a prospect suitable.
 * Shared by the search form (client) and the task brief (server). Extend by adding entries.
 */
export type Industry = { key: string; name: string; subcategories: string[]; checks?: string };

export const INDUSTRIES: Industry[] = [
  {
    key: "automotive", name: "Automotive",
    subcategories: ["Automotive parts distributors", "Auto parts wholesalers", "Tire distributors", "Battery distributors", "Automotive glass suppliers", "Auto accessory wholesalers", "Automotive electronics suppliers", "Collision repair suppliers", "Vehicle maintenance suppliers", "Commercial vehicle parts suppliers", "Motorcycle parts distributors", "Fleet maintenance suppliers", "Automotive equipment suppliers"],
    checks: "Batteries can be dangerous goods (TDG rules); tires and glass are bulky/fragile — confirm vehicle capacity and handling.",
  },
  {
    key: "industrial", name: "Industrial",
    subcategories: ["Industrial machinery suppliers", "Machine component manufacturers", "Bearings distributors", "Motor and pump suppliers", "Hydraulic equipment suppliers", "Pneumatic equipment suppliers", "Industrial tools wholesalers", "Fastener distributors", "Metal component suppliers", "Electrical component manufacturers", "Industrial automation suppliers", "Factory equipment suppliers", "Industrial safety equipment suppliers", "Manufacturing parts distributors"],
    checks: "Heavy or palletised items may need a tail-lift or larger vehicle; hydraulic fluids may be regulated.",
  },
  {
    key: "construction", name: "Construction",
    subcategories: ["Building material distributors", "Plumbing supply wholesalers", "Electrical supply distributors", "HVAC equipment suppliers", "Roofing suppliers", "Flooring distributors", "Tile wholesalers", "Lumber distributors", "Hardware wholesalers", "Construction equipment parts suppliers", "Commercial lighting suppliers", "Insulation distributors", "Window and door suppliers", "Commercial fixture distributors"],
    checks: "Lumber, roofing, windows and bulk materials are often oversized — confirm package size and job-site delivery rules.",
  },
  {
    key: "wholesale", name: "Wholesale and distribution",
    subcategories: ["General merchandise wholesalers", "Office supply distributors", "Packaging wholesalers", "Commercial product distributors", "Retail inventory distributors", "Hospitality wholesalers", "Restaurant supply wholesalers", "Commercial equipment distributors", "Janitorial supply distributors", "Paper product wholesalers", "Industrial consumable suppliers", "Multi-location product distributors"],
  },
  {
    key: "printing", name: "Printing and packaging",
    subcategories: ["Commercial printing companies", "Packaging manufacturers", "Label manufacturers", "Sign manufacturers", "Promotional product suppliers", "Business card printers", "Commercial document printers", "Carton manufacturers", "Container distributors", "Custom packaging businesses", "Advertising material printers", "Large-format printing companies"],
  },
  {
    key: "medical", name: "Medical and dental",
    subcategories: ["Medical equipment distributors", "Dental equipment suppliers", "Dental laboratory suppliers", "Laboratory equipment suppliers", "Healthcare supply distributors", "Medical furniture suppliers", "Rehabilitation equipment suppliers", "Veterinary equipment suppliers", "Medical consumable distributors", "Non-prescription medical supply wholesalers"],
    checks: "Non-prescription goods only. No prescription drugs, controlled substances or biological specimens unless properly licensed and insured.",
  },
  {
    key: "food_service", name: "Food service",
    subcategories: ["Restaurant equipment distributors", "Commercial kitchen suppliers", "Food-service packaging suppliers", "Bakery equipment suppliers", "Commercial refrigeration suppliers", "Restaurant furniture suppliers", "Hospitality equipment distributors", "Commercial cleaning supply distributors", "Food-service paper product wholesalers"],
    checks: "Equipment and supplies, not perishable food, unless temperature-controlled transport is available. Refrigeration units are heavy/oversized.",
  },
  {
    key: "ecommerce", name: "E-commerce and fulfilment",
    subcategories: ["Online retailers", "E-commerce fulfilment centres", "Local distribution warehouses", "Subscription-box companies", "Direct-to-consumer brands", "Regional online retailers", "Multi-channel retail businesses", "Local order fulfilment providers", "Businesses shipping products to GTA customers"],
  },
  {
    key: "electronics", name: "Electronics",
    subcategories: ["Computer parts wholesalers", "Networking equipment suppliers", "Electronic component distributors", "Telecommunications equipment suppliers", "Audio equipment distributors", "Commercial IT hardware suppliers", "Security equipment distributors", "Electrical accessories wholesalers", "Commercial technology suppliers"],
    checks: "High-value goods: confirm cargo insurance limits. Lithium batteries can be dangerous goods.",
  },
  {
    key: "furniture", name: "Furniture and interiors",
    subcategories: ["Office furniture wholesalers", "Commercial furniture suppliers", "Furniture distributors", "Interior fixture suppliers", "Lighting distributors", "Commercial décor suppliers", "Cabinet component suppliers", "Mattress distributors", "Office furnishing companies"],
    checks: "Bulky items — may need two-person delivery and a larger vehicle.",
  },
  {
    key: "agriculture", name: "Agriculture",
    subcategories: ["Agricultural equipment distributors", "Irrigation suppliers", "Farm machinery parts suppliers", "Agricultural tool wholesalers", "Greenhouse equipment suppliers", "Commercial landscaping supply distributors", "Agricultural packaging suppliers", "Farm maintenance equipment suppliers"],
    checks: "Fertilisers and pesticides are regulated — exclude unless licensed. Rural routes lower route density.",
  },
  {
    key: "textiles", name: "Textiles and apparel",
    subcategories: ["Fabric wholesalers", "Uniform suppliers", "Commercial textile distributors", "Workwear distributors", "Promotional clothing suppliers", "Commercial laundry supply companies", "Textile component suppliers", "Apparel manufacturers"],
  },
  {
    key: "hospitality", name: "Hospitality",
    subcategories: ["Hotel supply distributors", "Commercial linen suppliers", "Housekeeping equipment distributors", "Hospitality furniture suppliers", "Hotel maintenance supply companies", "Commercial amenity distributors"],
  },
  {
    key: "janitorial", name: "Janitorial and cleaning",
    subcategories: ["Commercial cleaning equipment distributors", "Janitorial supply wholesalers", "Paper towel distributors", "Cleaning material suppliers", "Commercial sanitation equipment suppliers", "Facility maintenance supply distributors"],
    checks: "Some cleaning chemicals are regulated (TDG) — confirm what can be carried.",
  },
  {
    key: "aero_marine", name: "Aerospace and marine",
    subcategories: ["Aviation parts suppliers", "Aerospace component distributors", "Aircraft maintenance supply businesses", "Marine equipment distributors", "Boat parts wholesalers", "Marine electronics suppliers", "Commercial vessel equipment suppliers"],
    checks: "Aviation parts may need chain-of-custody paperwork; fuels and some fluids are dangerous goods.",
  },
  {
    key: "education", name: "Education and institutions",
    subcategories: ["School supply distributors", "Educational equipment suppliers", "Laboratory supply distributors", "Office equipment suppliers", "Institutional furniture distributors", "Educational technology wholesalers"],
  },
  {
    key: "additional", name: "Additional industries",
    subcategories: ["Automotive dealerships with parts distribution", "Industrial maintenance companies", "Commercial repair suppliers", "Signage suppliers", "Exhibition and event equipment suppliers", "Trade show material suppliers", "Laboratory consumable suppliers", "Scientific equipment distributors", "Optical equipment distributors", "Photographic equipment suppliers", "Commercial gardening suppliers", "Pool equipment distributors", "Sporting equipment wholesalers", "Fitness equipment distributors", "Commercial security equipment suppliers", "Fire protection equipment suppliers", "Water treatment equipment suppliers", "Commercial waste-management supply companies", "Recycling equipment suppliers", "Commercial property maintenance suppliers", "Office relocation supply companies", "Commercial kitchen maintenance suppliers", "Retail display equipment suppliers", "Packaging machinery suppliers", "Industrial chemical suppliers"],
    checks: "Industrial chemicals, pool chemicals and fire-suppression agents are regulated — only if cargo and licensing allow. Fitness equipment is heavy.",
  },
];

export const REQUIREMENTS = [
  { key: "B2B", label: "Business-to-business deliveries" },
  { key: "B2C", label: "Business-to-customer deliveries" },
  { key: "SAME_DAY", label: "Same-day delivery" },
  { key: "SCHEDULED_ROUTES", label: "Scheduled routes" },
  { key: "RECURRING", label: "Recurring deliveries" },
] as const;

export const CARGO = [
  { key: "DOCUMENTS", label: "Documents and envelopes" },
  { key: "SMALL_PARCELS", label: "Small parcels" },
  { key: "BOXES", label: "Boxes / cartons" },
  { key: "PALLETS", label: "Pallets" },
  { key: "OVERSIZED", label: "Oversized / bulky items" },
  { key: "FRAGILE", label: "Fragile items" },
  { key: "HIGH_VALUE", label: "High-value goods" },
  { key: "TEMPERATURE", label: "Temperature-sensitive" },
] as const;

export const industryByName = (name: string) => INDUSTRIES.find((i) => i.name.toLowerCase() === name.trim().toLowerCase() || i.key === name.trim().toLowerCase());
