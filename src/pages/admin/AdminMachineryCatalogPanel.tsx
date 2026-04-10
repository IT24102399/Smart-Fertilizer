import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'

import { apiUrl } from '../../apiBase'

const DISTRICTS = [
  'Colombo',
  'Gampaha',
  'Kalutara',
  'Kandy',
  'Matale',
  'Nuwara Eliya',
  'Galle',
  'Matara',
  'Hambantota',
  'Jaffna',
  'Kilinochchi',
  'Mannar',
  'Vavuniya',
  'Mullaitivu',
  'Batticaloa',
  'Ampara',
  'Trincomalee',
  'Kurunegala',
  'Puttalam',
  'Anuradhapura',
  'Polonnaruwa',
  'Badulla',
  'Monaragala',
  'Ratnapura',
  'Kegalle',
] as const

type DistrictRow = { district: string; available: boolean; units: number | null }

type EquipmentRow = {
  id: string
  equipmentId: string
  groupId: string
  groupTitle: string
  groupOrder: number
  itemSortOrder: number
  label: string
  description: string
  imageSrc: string
  dailyRate?: number
  active: boolean
  districts: DistrictRow[]
}

function defaultDistricts(): DistrictRow[] {
  return DISTRICTS.map((district) => ({ district, available: true, units: 1 }))
}

export default function AdminMachineryCatalogPanel() {
  const [list, setList] = useState<EquipmentRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [modal, setModal] = useState<'create' | 'edit' | null>(null)
  const [editTarget, setEditTarget] = useState<EquipmentRow | null>(null)
  const [saving, setSaving] = useState(false)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [formError, setFormError] = useState<string | null>(null)

  const [equipmentId, setEquipmentId] = useState('')
  const [groupId, setGroupId] = useState('other-equipment')
  const [groupTitle, setGroupTitle] = useState('Other Equipment')
  const [label, setLabel] = useState('')
  const [description, setDescription] = useState('')
  const [imageSrc, setImageSrc] = useState('')
  const [dailyRate, setDailyRate] = useState(0)
  const [active, setActive] = useState(true)
  const [districtRows, setDistrictRows] = useState<DistrictRow[]>(defaultDistricts)

  const groupOptions = useMemo(() => {
    const seed = [
      { id: 'tractors-land-prep', title: 'Tractors & Land Preparation' },
      { id: 'harvesting-processing', title: 'Harvesting & Processing' },
      { id: 'planting-cultivation', title: 'Planting & Cultivation' },
      { id: 'irrigation-spraying', title: 'Irrigation & Spraying' },
      { id: 'other-equipment', title: 'Other Equipment' },
    ]
    const map = new Map<string, string>(seed.map((x) => [x.id, x.title]))
    for (const row of list) {
      if (row.groupId?.trim()) {
        map.set(row.groupId.trim(), (row.groupTitle || row.groupId).trim())
      }
    }
    return [...map.entries()].map(([id, title]) => ({ id, title }))
  }, [list])

  const load = useCallback(async () => {
    setError(null)
    setLoading(true)
    try {
      const res = await fetch(apiUrl('/api/admin/machinery-equipment'), { credentials: 'include' })
      const data = (await res.json().catch(() => null)) as
        | { equipment?: EquipmentRow[]; message?: string }
        | null
      if (!res.ok) {
        setError(data?.message || 'Could not load catalog.')
        setList([])
        return
      }
      setList(data?.equipment ?? [])
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  function openCreate() {
    setFormError(null)
    setEditTarget(null)
    setEquipmentId('')
    setGroupId('other-equipment')
    setGroupTitle('Other Equipment')
    setLabel('')
    setDescription('')
    setImageSrc('/machinery/two-wheel-tractor.png')
    setDailyRate(0)
    setActive(true)
    setDistrictRows(defaultDistricts())
    setModal('create')
  }

  function openEdit(row: EquipmentRow) {
    setFormError(null)
    setEditTarget(row)
    setEquipmentId(row.equipmentId)
    setGroupId(row.groupId)
    setGroupTitle(row.groupTitle)
    setLabel(row.label)
    setDescription(row.description)
    setImageSrc(row.imageSrc)
    setDailyRate(typeof row.dailyRate === 'number' && Number.isFinite(row.dailyRate) ? row.dailyRate : 0)
    setActive(row.active)
    const byD = new Map(row.districts.map((d) => [d.district, d]))
    setDistrictRows(DISTRICTS.map((d) => byD.get(d) ?? { district: d, available: true, units: 1 }))
    setModal('edit')
  }

  function closeModal() {
    if (saving) return
    setModal(null)
    setEditTarget(null)
  }

  function setDistrictField(district: string, patch: Partial<DistrictRow>) {
    setDistrictRows((prev) =>
      prev.map((r) => (r.district === district ? { ...r, ...patch } : r)),
    )
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setFormError(null)
    if (!label.trim()) {
      setFormError('Label is required.')
      return
    }
    if (!Number.isFinite(dailyRate) || dailyRate < 0) {
      setFormError('Per day price must be zero or a positive number.')
      return
    }
    setSaving(true)
    try {
      if (modal === 'create') {
        const body: Record<string, unknown> = {
          label: label.trim(),
          groupId: groupId.trim(),
          groupTitle: groupTitle.trim(),
          groupOrder: 99,
          itemSortOrder: 0,
          description: description.trim(),
          imageSrc: imageSrc.trim() || '/machinery/two-wheel-tractor.png',
          dailyRate: Math.floor(dailyRate),
          active,
          districts: districtRows,
        }
        if (equipmentId.trim()) body.equipmentId = equipmentId.trim().toLowerCase()
        const res = await fetch(apiUrl('/api/admin/machinery-equipment'), {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        })
        const data = (await res.json().catch(() => null)) as { message?: string } | null
        if (!res.ok) {
          setFormError(data?.message || 'Could not create equipment.')
          return
        }
      } else if (modal === 'edit' && editTarget) {
        const res = await fetch(apiUrl(`/api/admin/machinery-equipment/${encodeURIComponent(editTarget.equipmentId)}`), {
          method: 'PUT',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            groupId: groupId.trim(),
            groupTitle: groupTitle.trim(),
            label: label.trim(),
            description: description.trim(),
            imageSrc: imageSrc.trim(),
            dailyRate: Math.floor(dailyRate),
            active,
            districts: districtRows,
          }),
        })
        const data = (await res.json().catch(() => null)) as { message?: string } | null
        if (!res.ok) {
          setFormError(data?.message || 'Could not save equipment.')
          return
        }
      }
      setModal(null)
      setEditTarget(null)
      await load()
    } finally {
      setSaving(false)
    }
  }

  async function toggleActive(row: EquipmentRow) {
    const res = await fetch(
      apiUrl(`/api/admin/machinery-equipment/${encodeURIComponent(row.equipmentId)}/active`),
      {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ active: !row.active }),
      },
    )
    if (res.ok) await load()
  }

  async function deleteEquipment(row: EquipmentRow) {
    if (deletingId) return
    const ok = window.confirm(`Delete "${row.label}" permanently from machinery catalog?`)
    if (!ok) return
    setError(null)
    setDeletingId(row.id)
    try {
      const res = await fetch(apiUrl(`/api/admin/machinery-equipment/${encodeURIComponent(row.equipmentId)}`), {
        method: 'DELETE',
        credentials: 'include',
      })
      const data = (await res.json().catch(() => null)) as { message?: string } | null
      if (!res.ok) {
        setError(data?.message || 'Could not delete equipment.')
        return
      }
      await load()
    } finally {
      setDeletingId(null)
    }
  }

  return (
    <div className="admin-machinery-catalog">
      <div className="admin-consultations__queueHead">
        <h2 className="admin-consultations__sectionTitle">Catalog &amp; district coverage</h2>
        <button type="button" className="admin-consultations__addOfficer" onClick={openCreate}>
          + Add equipment
        </button>
      </div>

      {error ? <div className="admin-users__banner admin-users__banner--error">{error}</div> : null}

      {loading ? (
        <p className="admin-users__muted">Loading catalog…</p>
      ) : (
        <div className="admin-users__tableWrap admin-consultations__tableWrap">
          <table className="admin-users__table">
            <thead>
              <tr>
                <th>Equipment ID</th>
                <th>Label</th>
                <th>Group</th>
                <th>Active</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {list.length === 0 ? (
                <tr>
                  <td colSpan={5} className="admin-users__muted">
                    No catalog items.
                  </td>
                </tr>
              ) : (
                list.map((row) => (
                  <tr key={row.id}>
                    <td className="admin-consultations__mono">{row.equipmentId}</td>
                    <td className="admin-consultations__clamp">{row.label}</td>
                    <td>
                      {row.groupTitle}
                      <div className="admin-consultations__sub">{row.groupId}</div>
                    </td>
                    <td>{row.active ? 'Yes' : 'No'}</td>
                    <td>
                      <div className="admin-machinery-catalog__actions">
                        <button type="button" className="admin-consultations__linkbtn" onClick={() => openEdit(row)}>
                          Edit
                        </button>
                        <button type="button" className="admin-consultations__linkbtn" onClick={() => void toggleActive(row)}>
                          {row.active ? 'Deactivate' : 'Activate'}
                        </button>
                        <button
                          type="button"
                          className="admin-consultations__linkbtn services-request__tableActionLink--danger"
                          disabled={deletingId === row.id}
                          onClick={() => void deleteEquipment(row)}
                        >
                          {deletingId === row.id ? 'Deleting…' : 'Delete'}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {modal ? (
        <div
          className="admin-consultations__overlay"
          role="dialog"
          aria-modal="true"
          aria-labelledby="machinery-catalog-modal-title"
          onClick={closeModal}
        >
          <div
            className="admin-consultations__modal admin-machinery-catalog__modal"
            onClick={(ev) => ev.stopPropagation()}
          >
            <h3 id="machinery-catalog-modal-title">
              {modal === 'create' ? 'Add machinery / equipment' : 'Edit equipment'}
            </h3>
            {formError ? <div className="admin-users__banner admin-users__banner--error">{formError}</div> : null}
            <form onSubmit={(e) => void onSubmit(e)}>
              {modal === 'create' ? (
                <label className="admin-consultations__filter">
                  <span>Equipment ID (slug, optional)</span>
                  <input
                    value={equipmentId}
                    onChange={(e) => setEquipmentId(e.target.value)}
                    placeholder="e.g. heavy-roller"
                  />
                </label>
              ) : (
                <p className="admin-users__muted">
                  <strong>ID:</strong> <code className="admin-consultations__mono">{equipmentId}</code>
                </p>
              )}
              <label className="admin-consultations__filter">
                <span>Label *</span>
                <input value={label} onChange={(e) => setLabel(e.target.value)} required />
              </label>
              <label className="admin-consultations__filter">
                <span>Description</span>
                <textarea
                  className="admin-machinery-catalog__textarea"
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                />
              </label>
              <label className="admin-consultations__filter">
                <span>Image URL path</span>
                <input
                  value={imageSrc}
                  onChange={(e) => setImageSrc(e.target.value)}
                  placeholder="/machinery/photo.png"
                />
              </label>
              <label className="admin-consultations__filter">
                <span>Per day price (LKR)</span>
                <input
                  type="number"
                  min={0}
                  step={1}
                  value={dailyRate}
                  onChange={(e) => setDailyRate(Number(e.target.value) || 0)}
                />
              </label>
              <label className="admin-consultations__filter">
                <span>Group ID</span>
                <select
                  value={groupId}
                  onChange={(e) => {
                    const nextId = e.target.value
                    setGroupId(nextId)
                    const picked = groupOptions.find((g) => g.id === nextId)
                    if (picked) setGroupTitle(picked.title)
                  }}
                >
                  {groupOptions.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.id}
                    </option>
                  ))}
                </select>
              </label>
              <label className="admin-consultations__filter">
                <span>Group title</span>
                <select
                  value={groupTitle}
                  onChange={(e) => {
                    const nextTitle = e.target.value
                    setGroupTitle(nextTitle)
                    const picked = groupOptions.find((g) => g.title === nextTitle)
                    if (picked) setGroupId(picked.id)
                  }}
                >
                  {groupOptions.map((g) => (
                    <option key={`${g.id}-title`} value={g.title}>
                      {g.title}
                    </option>
                  ))}
                </select>
              </label>
              <label className="admin-consultations__filter admin-consultations__checks">
                <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} />
                <span>Active (shown to farmers)</span>
              </label>

              <fieldset className="admin-consultations__fieldset">
                <legend>Districts (25)</legend>
                <div className="admin-machinery-catalog__districtScroll">
                  <table className="admin-machinery-catalog__districtTable">
                    <thead>
                      <tr>
                        <th>District</th>
                        <th>Available</th>
                        <th>Units cap</th>
                      </tr>
                    </thead>
                    <tbody>
                      {districtRows.map((dr) => (
                        <tr key={dr.district}>
                          <td>{dr.district}</td>
                          <td>
                            <input
                              type="checkbox"
                              checked={dr.available}
                              onChange={(e) => setDistrictField(dr.district, { available: e.target.checked })}
                            />
                          </td>
                          <td>
                            <input
                              type="number"
                              min={0}
                              className="admin-machinery-catalog__unitsInput"
                              disabled={!dr.available}
                              placeholder="—"
                              value={dr.units === null || dr.units === undefined ? '' : dr.units}
                              onChange={(e) => {
                                const v = e.target.value
                                if (v === '') setDistrictField(dr.district, { units: null })
                                else {
                                  const n = parseInt(v, 10)
                                  if (Number.isFinite(n) && n >= 0) setDistrictField(dr.district, { units: n })
                                }
                              }}
                            />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </fieldset>

              <div className="admin-consultations__modalActions">
                <button type="button" onClick={closeModal} disabled={saving}>
                  Cancel
                </button>
                <button type="submit" disabled={saving}>
                  {saving ? 'Saving…' : 'Save'}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  )
}
