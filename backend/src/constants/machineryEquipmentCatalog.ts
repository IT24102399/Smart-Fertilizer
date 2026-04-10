/**
 * Single source of truth for machinery rental line items (15) in 5 groups.
 * Photos: add JPG/WebP/PNG under public/machinery/ using each item's image filename.
 */

export type MachineryGroupId =
  | 'tractors-land-prep'
  | 'harvesting-processing'
  | 'planting-cultivation'
  | 'irrigation-spraying'
  | 'other-equipment'

export type MachineryCatalogItem = {
  id: string
  groupId: MachineryGroupId
  label: string
  description: string
  imageSrc: string
}

export type MachineryCatalogGroup = {
  id: MachineryGroupId
  title: string
  items: MachineryCatalogItem[]
}

export const MACHINERY_CATALOG_GROUPS: MachineryCatalogGroup[] = [
  {
    id: 'tractors-land-prep',
    title: 'Tractors & Land Preparation',
    items: [
      {
        id: 'two-wheel-tractor',
        groupId: 'tractors-land-prep',
        label: 'Two-wheel tractors (power tillers)',
        description:
          'Kubota RK series and various imported brands — ideal for small-scale farming.',
        imageSrc: '/machinery/two-wheel-tractor.png',
      },
      {
        id: 'four-wheel-tractor',
        groupId: 'tractors-land-prep',
        label: 'Four-wheel tractors',
        description: 'Massey Ferguson (1552, 4708), TAFE, Sonalika and similar models.',
        imageSrc: '/machinery/four-wheel-tractor.png',
      },
      {
        id: 'rotavator-rotary-tiller',
        groupId: 'tractors-land-prep',
        label: 'Rotavator / rotary tiller',
        description: 'Shaktiman rotavators, often paired with Kubota tractors.',
        imageSrc: '/machinery/rotavator-rotary-tiller.png',
      },
    ],
  },
  {
    id: 'harvesting-processing',
    title: 'Harvesting & Processing',
    items: [
      {
        id: 'combine-harvester',
        groupId: 'harvesting-processing',
        label: 'Combine harvesters',
        description: 'Kubota and Kartar (e.g. Kartar 3500) for cutting and threshing paddy and maize.',
        imageSrc: '/machinery/combine-harvester.png',
      },
      {
        id: 'paddy-reaper',
        groupId: 'harvesting-processing',
        label: 'Paddy reaper',
        description: 'For cutting rice crops efficiently.',
        imageSrc: '/machinery/paddy-reaper.png',
      },
      {
        id: 'maize-sheller',
        groupId: 'harvesting-processing',
        label: 'Maize sheller',
        description: 'Separates maize kernels after harvest.',
        imageSrc: '/machinery/maize-sheller.png',
      },
    ],
  },
  {
    id: 'planting-cultivation',
    title: 'Planting & Cultivation',
    items: [
      {
        id: 'paddy-transplanter',
        groupId: 'planting-cultivation',
        label: 'Paddy transplanter',
        description: 'Walk-behind or riding-type machines for rice cultivation.',
        imageSrc: '/machinery/paddy-transplanter.png',
      },
      {
        id: 'seed-drill-planter',
        groupId: 'planting-cultivation',
        label: 'Seed drills / planters',
        description: 'Manual or tractor-coupled for accurate planting.',
        imageSrc: '/machinery/seed-drill-planter.png',
      },
      {
        id: 'inter-cultivator',
        groupId: 'planting-cultivation',
        label: 'Inter-cultivator',
        description: 'GINHUA and similar — weeding and between-row crop management.',
        imageSrc: '/machinery/inter-cultivator.png',
      },
    ],
  },
  {
    id: 'irrigation-spraying',
    title: 'Irrigation & Spraying',
    items: [
      {
        id: 'water-pump',
        groupId: 'irrigation-spraying',
        label: 'Water pumps',
        description: 'Irrigation from wells, canals, or other water sources.',
        imageSrc: '/machinery/water-pump.png',
      },
      {
        id: 'sprayer',
        groupId: 'irrigation-spraying',
        label: 'Sprayers',
        description: 'High-pressure and backpack sprayers for crop protection.',
        imageSrc: '/machinery/sprayer.png',
      },
      {
        id: 'drone-sprayer',
        groupId: 'irrigation-spraying',
        label: 'Drone sprayer',
        description: 'Aerial application of pesticide and fertilizer.',
        imageSrc: '/machinery/drone-sprayer.png',
      },
      {
        id: 'sprinkler',
        groupId: 'irrigation-spraying',
        label: 'Sprinklers',
        description: 'Suitable for tea and plantation agriculture.',
        imageSrc: '/machinery/sprinkler.png',
      },
    ],
  },
  {
    id: 'other-equipment',
    title: 'Other Equipment',
    items: [
      {
        id: 'brush-cutter-trimmer',
        groupId: 'other-equipment',
        label: 'Brush cutters / trimmers',
        description: 'Clearing weeds and maintaining field edges.',
        imageSrc: '/machinery/brush-cutter-trimmer.png',
      },
      {
        id: 'multi-chopper',
        groupId: 'other-equipment',
        label: 'Multi-chopper',
        description: 'Chopping crop residue and producing compost material.',
        imageSrc: '/machinery/multi-chopper.png',
      },
    ],
  },
]

const flatItems = MACHINERY_CATALOG_GROUPS.flatMap((g) => g.items)

export const MACHINERY_EQUIPMENT_IDS = flatItems.map((i) => i.id) as readonly string[]

const labelById = new Map<string, string>(flatItems.map((i) => [i.id, i.label]))

export function isValidMachineryEquipmentId(id: string): boolean {
  return labelById.has(id)
}

export function getMachineryLabelForId(id: string): string | undefined {
  return labelById.get(id)
}

/** Legacy enum values from MVP before catalog expansion */
export const LEGACY_EQUIPMENT_TYPE_TO_ID: Record<string, string> = {
  Tractor: 'four-wheel-tractor',
  Harvester: 'combine-harvester',
  'Irrigation system': 'water-pump',
  Sprayer: 'sprayer',
  Seeder: 'seed-drill-planter',
}

/** Resolve stored id from a document (supports pre-migration `equipmentType` only). */
export function resolveEquipmentIdFromDoc(doc: {
  equipmentId?: string
  equipmentType?: string
}): string {
  if (typeof doc.equipmentId === 'string' && doc.equipmentId.trim()) {
    return doc.equipmentId.trim()
  }
  if (typeof doc.equipmentType === 'string') {
    const et = doc.equipmentType
    return LEGACY_EQUIPMENT_TYPE_TO_ID[et] ?? et
  }
  return ''
}

export function resolveEquipmentLabelForDoc(doc: {
  equipmentId?: string
  equipmentType?: string
}): string {
  const id = resolveEquipmentIdFromDoc(doc)
  const label = id ? getMachineryLabelForId(id) : undefined
  if (label) return label
  if (typeof doc.equipmentType === 'string') return doc.equipmentType
  return id || '—'
}
