let cache: { layers: any; district: any } | null = null

async function load() {
  if (cache) return cache
  const [layersRes, districtRes] = await Promise.all([
    fetch('/ara-data/official/tehran/neighborhood_layers_v1.json'),
    fetch('/ara-data/official/tehran/district_reference.json'),
  ])
  if (!layersRes.ok || !districtRes.ok) throw new Error('Ara data unavailable')
  cache = { layers: await layersRes.json(), district: await districtRes.json() }
  return cache
}

export async function enrichAreaWithAra(area: any) {
  if (!area?.id || area?.city !== 'تهران' || !area?.geography) return area
  try {
    const { layers } = await load()
    const id = area.id
    const key = 'tehran:m' + id
    const lighting = layers.layers.lighting.byId?.[key]
    const housing = layers.layers.housing.byId?.[key]
    const employment = layers.layers.employment.byId?.[key]
    const education = layers.layers.education.byId?.[key]
    if (!lighting && !housing && !employment && !education) return area

    const values: Record<string, number> = {}
    const dates: Record<string, string> = {}
    if (typeof employment?.sustainableRatePct === 'number') {
      values.H3 = employment.sustainableRatePct
      dates.H3 = layers.layers.employment.observedAt
    }
    if (typeof housing?.pirResidents === 'number') {
      values.E4 = housing.pirResidents
      dates.E4 = layers.layers.housing.observedAt
    }

    const ara = {
      level: housing?.level || employment?.level || education?.level || 'neighborhood',
      source: 'دادهٔ رسمی آرا (تهران)',
      values,
      dates,
      raw: { lighting, housing, employment, education },
      observedAt: layers.layers.housing.observedAt,
    }
    return { ...area, geography: { ...area.geography, ara } }
  } catch {
    return area
  }
}

export function araSummary(area: any): string[] {
  const ara = area?.geography?.ara
  if (!ara) return []
  const out: string[] = []
  const h = ara.raw?.housing
  const e = ara.raw?.employment
  const ed = ara.raw?.education
  const l = ara.raw?.lighting
  if (h) out.push(`مسکن: شاخص ترکیبی ${h.compositeIndex}، نسبت قیمت به درآمد ${h.pirResidents}، کیفیت ${h.quality}`)
  if (e) out.push(`اشتغال: نرخ پایدار ${e.sustainableRatePct}٪، بیکاری ${e.unemploymentPct}٪، کیفیت ${e.quality}`)
  if (ed) out.push(`تحصیلات: سهم دانشگاهی ${ed.universitySharePct}٪، باسوادی ۳۰–۵۹ ${ed.literacy30to59Pct}٪، کیفیت ${ed.quality}`)
  if (l) out.push(`روشنایی: شاخص ${l.street_light_index}، نمره ${l.score_0_100}، کلاس ${l.lighting_class}، کیفیت ${l.quality_grade}`)
  return out
}
