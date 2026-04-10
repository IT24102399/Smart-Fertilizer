const MACHINERY_DAILY_RATE_BY_ID: Record<string, number> = {
  'two-wheel-tractor': 9500,
  'four-wheel-tractor': 18000,
  'rotavator-rotary-tiller': 12000,
  'combine-harvester': 32000,
  'paddy-reaper': 14000,
  'maize-sheller': 11000,
  'paddy-transplanter': 16500,
  'seed-drill-planter': 10500,
  'inter-cultivator': 9000,
  'water-pump': 6000,
  sprayer: 4500,
  'drone-sprayer': 38000,
  sprinkler: 5500,
  'brush-cutter-trimmer': 5000,
  'multi-chopper': 9500,
}

export function getMachineryDailyRate(equipmentId: string): number {
  const rate = MACHINERY_DAILY_RATE_BY_ID[equipmentId]
  return Number.isFinite(rate) ? rate : 0
}
