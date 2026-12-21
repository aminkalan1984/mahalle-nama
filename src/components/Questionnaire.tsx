import { useEffect, useState } from 'react'
import { ClipboardList, Plus, Trash2 } from 'lucide-react'
import { checklist } from '../lib/checklist'
import { surveyCodes, type Area, type Finding, type Findings } from '../lib/indicators'

type AnswerMap = Record<string, number>
type CustomQuestion = { id: string; text: string; code: string }

const BUILDER_KEY = 'mahalle-nama:builder-questions'

function loadBuilder(): CustomQuestion[] {
  try { const v = localStorage.getItem(BUILDER_KEY); return v ? JSON.parse(v) : [] } catch { return [] }
}
function saveBuilder(qs: CustomQuestion[]) {
  try { localStorage.setItem(BUILDER_KEY, JSON.stringify(qs)) } catch {}
}

const surveyIndicators = (checklist as any[]).filter((item: any) => surveyCodes.has(item.code))

export function Questionnaire({ area, onApply }: { area: Area; onApply: (findings: Findings) => void }) {
  const storageKey = 'mahalle-nama:answers:' + (area.id || area.context?.id || 'city')
  const [answers, setAnswers] = useState<AnswerMap>(() => {
    try { const v = localStorage.getItem(storageKey); return v ? JSON.parse(v) : {} } catch { return {} }
  })
  const [custom, setCustom] = useState<CustomQuestion[]>(loadBuilder)
  const [newText, setNewText] = useState('')
  const [newCode, setNewCode] = useState(surveyIndicators[0]?.code || '')
  const [message, setMessage] = useState('')

  useEffect(() => {
    try { const v = localStorage.getItem(storageKey); setAnswers(v ? JSON.parse(v) : {}) } catch { setAnswers({}) }
  }, [storageKey])

  function setAnswer(key: string, value: number) {
    setAnswers(prev => ({ ...prev, [key]: value }))
  }

  function addCustom() {
    if (!newText.trim()) return
    const q: CustomQuestion = { id: 'cq-' + Date.now(), text: newText.trim(), code: newCode }
    const next = [...custom, q]
    setCustom(next); saveBuilder(next); setNewText('')
  }
  function removeCustom(id: string) {
    const next = custom.filter(q => q.id !== id)
    setCustom(next); saveBuilder(next)
  }

  const total = surveyIndicators.length + custom.length
  const answered = surveyIndicators.filter(i => answers['ind:' + i.code] != null).length + custom.filter(q => answers['cq:' + q.id] != null).length
  const progress = total ? Math.round(answered / total * 100) : 0

  function apply() {
    const byCode: Record<string, number[]> = {}
    for (const ind of surveyIndicators) {
      const v = answers['ind:' + ind.code]
      if (v != null) byCode[ind.code] = (byCode[ind.code] || []).concat(v)
    }
    for (const q of custom) {
      const v = answers['cq:' + q.id]
      if (v != null) byCode[q.code] = (byCode[q.code] || []).concat(v)
    }
    const findings: Findings = {}
    const year = new Date().toISOString().slice(0, 10)
    for (const code of Object.keys(byCode)) {
      const vals = byCode[code]
      const avg = vals.reduce((a, b) => a + b, 0) / vals.length
      const value = (avg - 1) * 25
      const finding: Finding = {
        code, year, url: '', title: 'پرسشنامه محلی',
        evidence: 'میانگین ' + vals.length + ' پاسخ پرسشنامه',
        inputs: vals, value, confirmed: true,
      }
      findings[code] = finding
    }
    try { localStorage.setItem(storageKey, JSON.stringify(answers)) } catch {}
    onApply(findings)
    setMessage(Object.keys(findings).length ? 'پاسخ‌ها به گزارش شاخص‌ها افزوده شد.' : 'هیچ پاسخی ثبت نشد.')
  }

  const likertLabels = ['کاملاً مخالفم', 'مخالفم', 'بی‌نظر', 'موافقم', 'کاملاً موافقم']

  return (
    <div className="subsection">
      <h3><ClipboardList size={18} /> پرسشنامه محلی برای {area.name}</h3>
      <p>با پاسخ ۱ تا ۵ به هر گویه، شاخص‌های پیمایشی محاسبه می‌شوند. نبود پاسخ به معنی نبود داده است (صفر نیست).</p>
      <div style={{ margin: '0.5rem 0' }}>
        <div style={{ height: 6, background: '#e5e7eb', borderRadius: 4, overflow: 'hidden' }}>
          <div style={{ width: progress + '%', height: '100%', background: '#2563eb' }} />
        </div>
        <small>{progress}٪ تکمیل ({answered} از {total})</small>
      </div>

      {surveyIndicators.map((ind: any) => (
        <div key={ind.code} className="question" style={{ marginBottom: '1rem' }}>
          <div style={{ fontWeight: 600, marginBottom: '0.5rem' }}><bdi>{ind.code}</bdi> {ind.title} <small style={{ color: '#6b7280' }}>{ind.group}</small></div>
          <div className="likert-scale" style={{ display: 'flex', gap: 6, direction: 'rtl' }}>
            {likertLabels.map((_, idx) => {
              const val = idx + 1
              const sel = answers['ind:' + ind.code] === val
              return (
                <button key={val} type="button" onClick={() => setAnswer('ind:' + ind.code, val)}
                  style={{ flex: 1, padding: '8px 4px', border: '2px solid ' + (sel ? '#2563eb' : '#d1d5db'), borderRadius: 8, background: sel ? '#2563eb' : '#fff', color: sel ? '#fff' : '#374151', cursor: 'pointer' }}>
                  <div style={{ fontWeight: 700 }}>{val}</div>
                  <div style={{ fontSize: '0.6rem' }}>{likertLabels[idx]}</div>
                </button>
              )
            })}
          </div>
        </div>
      ))}

      <h4 style={{ marginTop: '1rem' }}>پرسشنامه‌ساز (گویهٔ سفارشی)</h4>
      <p style={{ fontSize: '0.8rem', color: '#6b7280' }}>گویهٔ جدید بسازید و به یک شاخص پیمایشی پیوند دهید.</p>
      <div style={{ display: 'flex', gap: 8, marginBottom: 8, flexWrap: 'wrap' }}>
        <input value={newText} onChange={e => setNewText(e.target.value)} placeholder="متن گویه" style={{ flex: 2, minWidth: 180, padding: '8px', border: '1px solid #d1d5db', borderRadius: 8 }} />
        <select value={newCode} onChange={e => setNewCode(e.target.value)} style={{ padding: '8px', border: '1px solid #d1d5db', borderRadius: 8 }}>
          {surveyIndicators.map((i: any) => <option key={i.code} value={i.code}>{i.code} {i.title}</option>)}
        </select>
        <button type="button" onClick={addCustom} style={{ padding: '8px 12px', background: '#2563eb', color: '#fff', border: 0, borderRadius: 8, cursor: 'pointer' }}><Plus size={16} /> افزودن</button>
      </div>
      {custom.map(q => (
        <div key={q.id} className="question" style={{ marginBottom: '1rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
            <span>{q.text} <small style={{ color: '#6b7280' }}>({q.code})</small></span>
            <button type="button" onClick={() => removeCustom(q.id)} style={{ background: 'none', border: 0, cursor: 'pointer', color: '#dc2626' }}><Trash2 size={16} /></button>
          </div>
          <div className="likert-scale" style={{ display: 'flex', gap: 6, direction: 'rtl' }}>
            {likertLabels.map((_, idx) => {
              const val = idx + 1
              const sel = answers['cq:' + q.id] === val
              return (
                <button key={val} type="button" onClick={() => setAnswer('cq:' + q.id, val)}
                  style={{ flex: 1, padding: '8px 4px', border: '2px solid ' + (sel ? '#2563eb' : '#d1d5db'), borderRadius: 8, background: sel ? '#2563eb' : '#fff', color: sel ? '#fff' : '#374151', cursor: 'pointer' }}>
                  <div style={{ fontWeight: 700 }}>{val}</div>
                </button>
              )
            })}
          </div>
        </div>
      ))}

      <div style={{ marginTop: '1rem', display: 'flex', gap: 8, alignItems: 'center' }}>
        <button type="button" onClick={apply} style={{ padding: '10px 16px', background: '#10b981', color: '#fff', border: 0, borderRadius: 8, cursor: 'pointer', fontWeight: 600 }}>ثبت و اعمال در گزارش</button>
        {message && <span style={{ color: '#059669' }}>{message}</span>}
      </div>
    </div>
  )
}
