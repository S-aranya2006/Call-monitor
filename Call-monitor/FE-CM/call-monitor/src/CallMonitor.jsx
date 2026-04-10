import React, { useState, useMemo, useRef } from 'react'
import { createPortal } from 'react-dom'
import { useAuth } from './AuthContext'
import './CallMonitor.css'
import { API } from './api'
import {
  PARAM_TEMPLATES,
  PARAM_GROUPS,
  SERVICE_TYPE_OPTIONS,
  PROJECT_TYPE_OPTIONS,
  LOCATION_OPTIONS,
  PROCESS_OPTIONS,
  ALL_SCORABLE,
  computeParameterScore,
  defaultRow
} from './constants'

// ─── Week helper ──────────────────────────────────────────
const getWeek = (dateStr) => {
  if (!dateStr) return ''
  let date;
  if (dateStr.includes('-')) {
    const parts = dateStr.split('-')
    if (parts.length === 3) date = parseInt(parts[2], 10)
  }
  if (!date) {
    const d = new Date(dateStr)
    if (isNaN(d.getTime())) return ''
    date = d.getDate()
  }
  const weekNum = Math.ceil(date / 7)
  const suffixes = ['', 'st', 'nd', 'rd', 'th', 'th']
  const suffix = weekNum <= 5 ? suffixes[weekNum] : 'th'
  return `${weekNum}${suffix} week`
}

// Limit text by words and append ellipsis
const truncateWordsText = (text, limit = 10) => {
  if (!text) return ''
  const words = text.trim().split(/\s+/).filter(Boolean)
  if (words.length <= limit) return text
  return words.slice(0, limit).join(' ') + '...'
}

function HoverTooltip({ content, children }) {
  const [open, setOpen] = useState(false)
  const [anchor, setAnchor] = useState({ left: 0, top: 0, bottom: 0 })
  const [box, setBox] = useState({ left: 0, top: 0 })
  const tipRef = useRef(null)
  const hideTimer = useRef(null)
  const anchorRef = useRef(null)
  const [pinned, setPinned] = useState(false)

  const onEnter = (e) => {
    if (hideTimer.current) { clearTimeout(hideTimer.current); hideTimer.current = null }
    const r = e.currentTarget.getBoundingClientRect()
    setAnchor({ left: r.left + r.width / 2, top: r.top, bottom: r.bottom })
    setOpen(true)
  }
  const scheduleHide = () => {
    if (pinned) return
    if (hideTimer.current) clearTimeout(hideTimer.current)
    hideTimer.current = setTimeout(() => setOpen(false), 180)
  }
  const cancelHide = () => {
    if (hideTimer.current) { clearTimeout(hideTimer.current); hideTimer.current = null }
  }
  const togglePin = (e) => {
    e.preventDefault()
    const r = e.currentTarget.getBoundingClientRect()
    setAnchor({ left: r.left + r.width / 2, top: r.top, bottom: r.bottom })
    setPinned(v => !v)
    setOpen(true)
  }

  React.useLayoutEffect(() => {
    if (!open) return
    if (!tipRef.current) return
    const tw = tipRef.current.offsetWidth || 0
    const th = tipRef.current.offsetHeight || 0
    let left = anchor.left - tw / 2
    left = Math.max(8, Math.min(left, window.innerWidth - tw - 8))
    // Position BELOW the cell, clamped to viewport
    let top = anchor.bottom + 12
    top = Math.min(top, window.innerHeight - th - 8)
    setBox({ left, top })
  }, [open, anchor.left, anchor.bottom, content])

  React.useEffect(() => {
    if (!open) return
    const hide = () => { if (!pinned) setOpen(false) }
    window.addEventListener('scroll', hide, true)
    window.addEventListener('resize', hide)
    return () => {
      window.removeEventListener('scroll', hide, true)
      window.removeEventListener('resize', hide)
    }
  }, [open, pinned])

  React.useEffect(() => {
    const onDocClick = (e) => {
      if (!pinned) return
      const t = e.target
      if (tipRef.current && tipRef.current.contains(t)) return
      if (anchorRef.current && anchorRef.current.contains(t)) return
      setPinned(false)
      setOpen(false)
    }
    document.addEventListener('mousedown', onDocClick)
    return () => document.removeEventListener('mousedown', onDocClick)
  }, [pinned])

  return (
    <>
      <span ref={anchorRef} onMouseEnter={onEnter} onMouseLeave={scheduleHide} onClick={togglePin} style={{ display: 'inline-block' }}>
        {children}
      </span>
      {open && content
        ? createPortal(
          <div
            ref={tipRef}
            className="cm-obs-tooltip"
            style={{ left: box.left, top: box.top }}
            onMouseEnter={cancelHide}
            onMouseLeave={scheduleHide}
            onMouseDown={() => setPinned(true)}
          >
            {content}
          </div>,
          document.body
        )
        : null}
    </>
  )
}

// ─────────────────────────────────────────────
//  MULTI-SELECT COMPONENT
// ─────────────────────────────────────────────
function MultiSelect({ label, options, selected, onChange }) {
  const [isOpen, setIsOpen] = useState(false)
  const ref = useRef(null)

  React.useEffect(() => {
    const handleClick = (e) => { if (ref.current && !ref.current.contains(e.target)) setIsOpen(false) }
    document.addEventListener('mousedown', handleClick)
    return () => document.removeEventListener('mousedown', handleClick)
  }, [])

  const toggle = (opt) => {
    if (selected.includes(opt)) onChange(selected.filter(s => s !== opt))
    else onChange([...selected, opt])
  }

  return (
    <div className="ms-container" ref={ref}>
      <div className={`ms-trigger ${selected.length > 0 ? 'ms-has-val' : ''}`} onClick={() => setIsOpen(!isOpen)}>
        <span className="ms-text">
          {selected.length === 0 ? `All ${label}s` : `${selected.length} ${label}s selected`}
        </span>
        <svg className={`ms-chevron ${isOpen ? 'open' : ''}`} width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3"><polyline points="6 9 12 15 18 9" /></svg>
      </div>
      {isOpen && (
        <div className="ms-dropdown">
          <div className="ms-header">
            <span>{label} Options</span>
            <button className="ms-clear" onClick={() => onChange([])}>Clear</button>
          </div>
          <div className="ms-options">
            {options.length === 0 && <div className="ms-empty">No options</div>}
            {options.map(opt => (
              <label key={opt} className="ms-option">
                <input type="checkbox" checked={selected.includes(opt)} onChange={() => toggle(opt)} />
                <span className="ms-opt-text">{opt}</span>
              </label>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

// ─────────────────────────────────────────────
//  SETTINGS MODAL
// ─────────────────────────────────────────────
const EMPTY_CRE = { realName: '', loginId: '', pseudoName: '', supervisor: '', manager: '', location: '', batch: '', process: 'International' }
const EMPTY_USER = { name: '', location: '', email: '' }

const CRE_FIELDS = [
  { key: 'realName', label: 'REAL NAME *' },
  { key: 'loginId', label: 'LOGIN ID' },
  { key: 'pseudoName', label: 'PSEUDO NAME' },
  { key: 'email', label: 'EMAIL ID' },
  { key: 'supervisor', label: 'SUPERVISOR', type: 'select', options: [] }, // Will be filled dynamically
  { key: 'manager', label: 'MANAGER', type: 'select', options: [] },       // Will be filled dynamically
  { key: 'location', label: 'LOCATION', type: 'select', options: LOCATION_OPTIONS },
  { key: 'batch', label: 'BATCH' },
  { key: 'process', label: 'PROCESS', type: 'select', options: PROCESS_OPTIONS },
  { key: 'dateOfJoining', label: 'DATE OF JOINING', type: 'date' },
  { key: 'dateOfLive', label: 'DATE OF LIVE', type: 'date' },
]

const USER_FIELDS = [
  { key: 'name', label: 'NAME *' },
  { key: 'location', label: 'LOCATION', type: 'select', options: LOCATION_OPTIONS },
  { key: 'email', label: 'EMAIL ID' },
]

function SettingsModal({ agents, supervisors, managers, onSave, onClose }) {
  const [activeTab, setActiveTab] = useState('agents')
  const [agentList, setAgentList] = useState(agents.map((a, i) => ({ ...a, _id: a.id ?? ('new_a_' + i) })))
  const [supervisorList, setSupervisorList] = useState(supervisors.map((s, i) => ({ ...s, _id: s.id ?? ('new_s_' + i) })))
  const [managerList, setManagerList] = useState(managers.map((m, i) => ({ ...m, _id: m.id ?? ('new_m_' + i) })))

  const [editing, setEditing] = useState(null)
  const [form, setForm] = useState({})

  const getActiveList = () => {
    if (activeTab === 'agents') return agentList
    if (activeTab === 'supervisors') return supervisorList
    return managerList
  }

  const setActiveList = (newList) => {
    if (activeTab === 'agents') setAgentList(newList)
    else if (activeTab === 'supervisors') setSupervisorList(newList)
    else setManagerList(newList)
  }

  const startEdit = (idx) => {
    setEditing(idx)
    setForm({ ...getActiveList()[idx] })
  }

  const startNew = () => {
    setEditing('new')
    setForm(activeTab === 'agents' ? { ...EMPTY_CRE } : { ...EMPTY_USER })
  }

  const handleChange = (k, v) => setForm(f => ({ ...f, [k]: v }))

  const saveEntry = () => {
    const list = getActiveList()
    const nameKey = activeTab === 'agents' ? 'realName' : 'name'
    if (!form[nameKey]?.trim()) return alert(`${activeTab === 'agents' ? 'Real Name' : 'Name'} is required`)

    let newList
    if (editing === 'new') newList = [...list, { ...form, _id: Date.now() }]
    else newList = list.map((a, i) => i === editing ? { ...form } : a)

    setActiveList(newList)
    setEditing(null)
    setForm({})
  }

  const deleteEntry = (idx) => {
    if (!window.confirm(`Delete this ${activeTab.slice(0, -1)}?`)) return
    const list = getActiveList()
    setActiveList(list.filter((_, i) => i !== idx))
    if (editing === idx) { setEditing(null); setForm({}) }
  }

  const dynamicCreFields = CRE_FIELDS.map(f => {
    if (f.key === 'supervisor') return { ...f, options: supervisorList.map(s => s.name) }
    if (f.key === 'manager') return { ...f, options: managerList.map(m => m.name) }
    return f
  })

  return (
    <div className="modal-backdrop" onClick={e => e.target === e.currentTarget && onClose()}>
      <div className="modal-box settings-v2">
        <div className="modal-header">
          <div className="modal-title-desc">
            <span className="modal-title">System Management</span>
            <span className="modal-subtitle">Configure agents, supervisors, and managers</span>
          </div>
          <button className="modal-close" onClick={onClose}>✕</button>
        </div>
        <div className="settings-layout">
          <div className="settings-sidebar">
            <div className="settings-tabs">
              <button className={`tab-btn ${activeTab === 'agents' ? 'active' : ''}`} onClick={() => { setActiveTab('agents'); setEditing(null) }}>Agents</button>
              <button className={`tab-btn ${activeTab === 'supervisors' ? 'active' : ''}`} onClick={() => { setActiveTab('supervisors'); setEditing(null) }}>Supervisors</button>
              <button className={`tab-btn ${activeTab === 'managers' ? 'active' : ''}`} onClick={() => { setActiveTab('managers'); setEditing(null) }}>Managers</button>
            </div>
            <div className="sidebar-header">
              <span>{activeTab.toUpperCase()} ({getActiveList().length})</span>
              <button className="btn-add-mini" onClick={startNew}>+ Add {activeTab.slice(0, -1)}</button>
            </div>
            <div className="sidebar-list">
              {getActiveList().map((a, i) => (
                <div key={a._id ?? i} className={`sidebar-item ${editing === i ? 'active' : ''}`} onClick={() => startEdit(i)}>
                  <div className="item-name">{(activeTab === 'agents' ? a.realName : a.name) || '(new)'}</div>
                  <div className="item-sub">{activeTab === 'agents' ? a.loginId : a.email}</div>
                  <button className="item-del" onClick={e => { e.stopPropagation(); deleteEntry(i) }}>✕</button>
                </div>
              ))}
            </div>
            <div className="sidebar-footer">
              <button className="btn-discard" onClick={onClose}>Discard</button>
              <button className="btn-apply" onClick={() => onSave(agentList, supervisorList, managerList)}>Apply & Close</button>
            </div>
          </div>
          <div className="settings-main">
            {editing !== null ? (
              <>
                <div className="main-title">{editing === 'new' ? `NEW ${activeTab.toUpperCase().slice(0, -1)}` : `EDIT ${activeTab.toUpperCase().slice(0, -1)}`}</div>
                <div className="profile-grid">
                  {(activeTab === 'agents' ? dynamicCreFields : USER_FIELDS).map(f => (
                    <div className="p-field" key={f.key}>
                      <label>{f.label}</label>
                      {f.type === 'select' ? (
                        <select className="p-input" value={form[f.key] || ''} onChange={e => handleChange(f.key, e.target.value)}>
                          <option value="">-- Select {f.label} --</option>
                          {f.options.map(opt => <option key={opt} value={opt}>{opt}</option>)}
                        </select>
                      ) : (
                        <input
                          type={f.type || 'text'}
                          className="p-input"
                          value={form[f.key] || ''}
                          onChange={e => handleChange(f.key, e.target.value)}
                        />
                      )}
                    </div>
                  ))}
                </div>
                <div className="main-actions">
                  <button className="btn-cancel" onClick={() => setEditing(null)}>Cancel</button>
                  <button className="btn-save-agent" onClick={saveEntry}>{editing === 'new' ? 'Add Entry' : 'Save Changes'}</button>
                </div>
              </>
            ) : (
              <div className="empty-state">Select an entry or click 'Add' to begin</div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

// ─────────────────────────────────────────────
//  SCORING PANEL (STANDALONE MODAL)
// ─────────────────────────────────────────────
function ScoringPanel({ scoringRowId, rows, updateParameterCheckbox, updateParameterChoice, onClose }) {
  const row = rows.find(r => r.id === scoringRowId)
  if (!row) return null
  const sel = (key) => row.parameterSelections?.[key] || { choice: 'NA', must: [], shouldNot: [] }

  return (
    <div className="modal-backdrop" onClick={e => e.target === e.currentTarget && onClose()}>
      <div className="modal-box" style={{ maxWidth: '90%' }}>
        <div className="modal-header">
          <span className="modal-title">Audit Scoring Matrix — Row {row.srNo}</span>
          <button className="modal-close" onClick={onClose}>✕</button>
        </div>
        <div className="modal-body" style={{ display: 'block' }}>
          <div className="form-summary-card">
            <div className="summary-item"><span>Total Scorable:</span> <strong>{ALL_SCORABLE}</strong></div>
            <div className="summary-item"><span>Total Scored:</span> <strong style={{ color: row.totalScored === 0 && (row.fatalErrorCommitted > 0 || row.rude === 'YES') ? '#ef4444' : '#10b981' }}>{row.totalScored}</strong></div>
            <div className="summary-item"><span><span className="tip-target" data-tooltip="Quality Percentage">Quality %:</span></span> <strong className="quality-val">{row.qualityPercent}%</strong></div>
          </div>

          <div className="scoring-layout-grid">
            {PARAM_TEMPLATES.map(p => {
              const s = sel(p.key)
              return (
                <div key={p.key} className="param-scoring-card">
                  <div className="param-card-header">
                    <h4><span className="tip-target" data-tooltip={p.label}>{p.label}</span></h4>
                    <span className="max-pts"><span className="tip-target" data-tooltip="Maximum Points">Max: {p.score}</span></span>
                  </div>
                  <div className="criteria-grid">
                    <div className="must-do-pane">
                      <h5>MUST DO</h5>
                      {p.mustDo.map((m, i) => (
                        <label key={i} className="check-item">
                          <input type="checkbox" checked={!!s.must?.[i]} onChange={e => updateParameterCheckbox(row.id, p.key, 'must', i, e.target.checked)} />
                          <span>{m}</span>
                        </label>
                      ))}
                    </div>
                    <div className="should-not-pane">
                      <h5>SHOULD NOT</h5>
                      {(p.shouldNot || []).map((m, i) => (
                        <label key={i} className="check-item">
                          <input type="checkbox" checked={!!s.shouldNot?.[i]} onChange={e => updateParameterCheckbox(row.id, p.key, 'shouldNot', i, e.target.checked)} />
                          <span>{m}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
        <div className="modal-footer">
          <button className="btn-modal-save" onClick={onClose}>Done</button>
        </div>
      </div>
    </div>
  )
}

// ─────────────────────────────────────────────
//  TOAST NOTIFICATION
// ─────────────────────────────────────────────
function ToastContainer({ toasts }) {
  return (
    <div style={{ position: 'fixed', bottom: '1.5rem', right: '1.5rem', zIndex: 99999, display: 'flex', flexDirection: 'column', gap: '0.6rem', alignItems: 'flex-end' }}>
      {toasts.map(t => (
        <div key={t.id} className={`toast-item toast-${t.type}`}>
          <span className="toast-icon">
            {t.type === 'success' ? '✓' : t.type === 'error' ? '✕' : t.type === 'warn' ? '⚠' : 'ℹ'}
          </span>
          <span className="toast-msg">{t.message}</span>
        </div>
      ))}
    </div>
  )
}

// ─────────────────────────────────────────────
//  CONFIRM DIALOG
// ─────────────────────────────────────────────
function ConfirmDialog({ message, detail, confirmLabel = 'Delete', onConfirm, onCancel }) {
  return (
    <div className="modal-backdrop" onClick={e => e.target === e.currentTarget && onCancel()}>
      <div className="confirm-box">
        <div className="confirm-icon">⚠</div>
        <div className="confirm-title">{message}</div>
        {detail && <div className="confirm-detail">{detail}</div>}
        <div className="confirm-actions">
          <button className="confirm-btn-cancel" onClick={onCancel}>Cancel</button>
          <button className="confirm-btn-delete" onClick={onConfirm}>{confirmLabel}</button>
        </div>
      </div>
    </div>
  )
}

// ─────────────────────────────────────────────
//  MAIN COMPONENT
// ─────────────────────────────────────────────
export default function CallMonitor() {
  const { currentUser, logout } = useAuth()
  const today = new Date().toISOString().split('T')[0]

  // ── State ──────────────────────────────────
  const [agents, setAgents] = useState([])
  const [supervisors, setSupervisors] = useState([])
  const [managers, setManagers] = useState([])
  const [rows, setRows] = useState([])
  const [scoringRowId, setScoringRowId] = useState(null)
  const [showSettings, setShowSettings] = useState(false)
  const [toasts, setToasts] = useState([])
  const [confirm, setConfirm] = useState(null) // { rowId, rowName }
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedMonitors, setSelectedMonitors] = useState([])
  const [selectedAgents, setSelectedAgents] = useState([])
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [showFilters, setShowFilters] = useState(false)
  const [currentPage, setCurrentPage] = useState(1)
  const [exportModal, setExportModal] = useState(null) // { defaultFilename, onExport }
  const [sortConfig, setSortConfig] = useState({ key: 'created', direction: 'desc' })
  const rowsPerPage = 10

  // ── Toast helper ──────────────────────────
  const showToast = (message, type = 'success', duration = 3500) => {
    const id = Date.now() + Math.random()
    setToasts(prev => [...prev, { id, message, type }])
    setTimeout(() => setToasts(prev => prev.filter(t => t.id !== id)), duration)
  }

  // ── Load Settings & Monitorings ───────────
  // ── Load Settings ───────────
  React.useEffect(() => {
    fetch(API.settings, { cache: 'no-store' })
      .then(res => res.json())
      .then(data => {
        if (data.agents) setAgents(data.agents);
        if (data.supervisors) setSupervisors(data.supervisors);
        if (data.managers) setManagers(data.managers);
      })
      .catch(e => console.error("Error loading settings:", e));
  }, []);

  // ── Load Monitorings (Backend Filter) ───────────
  React.useEffect(() => {
    const token = localStorage.getItem('cm_token');
    if (!token) return;

    // Construct Query String
    const params = new URLSearchParams();
    if (startDate) params.append('startDate', startDate);
    if (endDate) params.append('endDate', endDate);
    if (selectedMonitors.length > 0) params.append('monitors', selectedMonitors.join(','));
    if (selectedAgents.length > 0) params.append('agents', selectedAgents.join(','));

    const url = `${API.monitorings}?${params.toString()}`;

    fetch(url, {
      cache: 'no-store',
      headers: { 'Authorization': `Token ${token}` }
    })
      .then(res => res.json())
      .then(data => {
        if (data.monitorings) {
          // Normalise each row: ensure parameterSelections has correct structure
          const normalised = data.monitorings.map((row, idx) => {
            const paramSel = row.parameterSelections || row.parameters || {};
            const normSel = {};
            PARAM_TEMPLATES.forEach(p => {
              const existing = paramSel[p.key] || {};
              normSel[p.key] = {
                choice: existing.choice || 'NA',
                must: existing.must && existing.must.length === p.mustDo.length
                  ? existing.must
                  : (p.mustDo || []).map(() => false),
                shouldNot: existing.shouldNot && existing.shouldNot.length === (p.shouldNot || []).length
                  ? existing.shouldNot
                  : (p.shouldNot || []).map(() => false),
              };
            });
            return {
              ...row,
              srNo: row.id, // Use actual ID for SrNo when dealing with large datasets
              observation: row.observation || '',
              parameterSelections: normSel,
            };
          });
          setRows(normalised);
        }
      })
      .catch(e => console.error("Error loading monitorings:", e));
  }, [startDate, endDate, selectedMonitors, selectedAgents]);

  // ── Communication with popup ───────────────
  const activeRowRef = useRef(null)
  const popupRef = useRef(null)

  React.useEffect(() => {
    const handleMessage = (event) => {
      if (event.origin !== window.location.origin) return

      if (event.data?.type === 'AUDIT_FORM_READY') {
        if (popupRef.current && activeRowRef.current) {
          popupRef.current.postMessage({
            type: 'INIT_AUDIT',
            row: activeRowRef.current,
            agents: currentUser?.location ? agents.filter(a => a.location === currentUser.location) : agents,
            supervisors: currentUser?.location ? supervisors.filter(s => s.location === currentUser.location) : supervisors,
            managers: currentUser?.location ? managers.filter(m => m.location === currentUser.location) : managers
          }, window.location.origin)
        }
      }

      if (event.data?.type === 'SAVE_AUDIT') {
        const updatedRow = event.data.row
        setRows(prev => {
          const exists = prev.find(r => r.id === updatedRow.id)
          if (exists) {
            return prev.map(r => r.id === updatedRow.id ? updatedRow : r)
          } else {
            return [...prev, updatedRow]
          }
        })
        // Ensure we actually call our async save logic so the audit persists to the DB
        handleSaveRow(updatedRow)
      }
    }
    window.addEventListener('message', handleMessage)
    return () => window.removeEventListener('message', handleMessage)
  }) // Removed dependency array so it always bindings to the latest handleSaveRow and state

  // ── Audit form — opens in NEW TAB ─────────
  const openFormWindow = (row) => {
    // Always stamp monitoringPerson with the current logged-in user
    const rowWithAuditor = {
      ...row,
      monitoringPerson: currentUser?.displayName || row.monitoringPerson || ''
    }
    activeRowRef.current = rowWithAuditor
    popupRef.current = window.open('/audit', '_blank')
    if (!popupRef.current) return showToast('Popup blocked. Please allow popups for this site.', 'warn')
  }

  // ── Handlers ───────────────────────────────
  const handleNewAudit = () => {
    const newMaxSrNo = rows.length > 0 ? Math.max(...rows.map(r => parseInt(r.srNo) || 0)) + 1 : 1;
    const newRow = defaultRow(newMaxSrNo, currentUser?.displayName || '');
    openFormWindow(newRow);
  };

  const addRow = () => setRows(r => [...r, defaultRow(r.length + 1, currentUser?.displayName || '')])

  const updateCell = (id, key, value) => {
    let finalValue = value;
    if ((key === 'durationMinute' || key === 'durationSecond') && value !== '') {
      const num = parseInt(value, 10);
      if (!isNaN(num)) finalValue = Math.min(60, Math.max(1, num)).toString();
    }
    setRows(prev => prev.map(row => row.id === id ? { ...row, [key]: finalValue } : row))
  }
  const handleNameSelect = (rowId, realName) => {
    const agent = agents.find(a => a.realName === realName)
    if (agent) {
      setRows(prev => prev.map(row => row.id === rowId ? {
        ...row,
        creRealName: agent.realName || '',
        creLoginId: agent.loginId || '',
        crePseudoName: agent.pseudoName || '',
        supervisor: agent.supervisor || '',
        manager: agent.manager || '',
        location: agent.location || '',
        batch: agent.batch || '',
        process: agent.process || '',
        dateOfJoining: agent.dateOfJoining || '',
        dateOfLive: agent.dateOfLive || '',
        tenureDays: agent.tenureDays || '',
        tenureMonths: agent.tenureMonths || '',
        tenureSlab: agent.tenureSlab || '',
        monitoringPerson: currentUser?.displayName || row.monitoringPerson,
      } : row))
    } else {
      updateCell(rowId, 'creRealName', realName)
    }
  }

  const updateParameterCheckbox = (rowId, paramKey, listType, index, checked) =>
    setRows(prev => prev.map(row => {
      if (row.id !== rowId) return row
      const sel = { ...(row.parameterSelections || {}) }
      const arr = [...(sel[paramKey]?.[listType] || [])]
      arr[index] = checked
      sel[paramKey] = { ...(sel[paramKey] || {}), [listType]: arr }

      const isRudeViolation = paramKey === 'politeness' && listType === 'shouldNot' && index === 2;

      return {
        ...row,
        parameterSelections: sel,
        rude: isRudeViolation ? (checked ? 'YES' : 'NO') : row.rude
      }
    }))

  const handleSaveRow = async (row) => {
    const isDbRow = Number.isInteger(row.id) || (typeof row.id === 'number' && row.id < 1e12);

    const paramScoresStr = row.paramScoresStr || PARAM_TEMPLATES.map(p => {
      const sc = computeParameterScore(p, row.parameterSelections?.[p.key]);
      return `${p.label}: ${sc} / ${p.score}`;
    }).join('\n');

    const payload = {
      data: {
        creRealName: row.creRealName,
        creLoginId: row.creLoginId,
        crePseudoName: row.crePseudoName,
        supervisor: row.supervisor,
        manager: row.manager,
        location: row.location,
        batch: row.batch,
        process: row.process,
        dateOfJoining: row.dateOfJoining,
        dateOfLive: row.dateOfLive,
        tenureDays: row.tenureDays,
        tenureMonths: row.tenureMonths,
        tenureSlab: row.tenureSlab,
        monitoringPerson: row.monitoringPerson,
        monitoringDate: row.monitoringDate,
        clientPhone: row.clientPhone,
        clientName: row.clientName,
        companyName: row.companyName,
        callDate: row.callDate,
        durationMinute: row.durationMinute,
        durationSecond: row.durationSecond,
        week: getWeek(row.callDate),
        projectType: row.projectType,
        serviceType: row.serviceType,
        observation: row.observation,
        rude: row.rude,
        fatalErrorCommitted: row.fatalErrorCommitted,
        parameterSelections: row.parameterSelections,
        feOrNonFe: row.feOrNonFe,
        totalScorable: row.totalScorable,
        totalScored: row.totalScored,
        qualityPercent: row.qualityPercent,
        paramScoresStr: paramScoresStr,
      },
      total_scorable: row.totalScorable,
      total_scored: row.totalScored,
      quality_percent: parseFloat(row.qualityPercent),
    }
    try {
      const url = isDbRow
        ? API.monitoring(row.id)
        : API.monitorings;
      const method = isDbRow ? 'PATCH' : 'POST';
      const resp = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Token ${localStorage.getItem('cm_token')}`
        },
        body: JSON.stringify(payload),
      })
      if (resp.ok) {
        const json = await resp.json();
        if (!isDbRow && json.id) {
          setRows(prev => prev.map(r => r.id === row.id ? { ...r, id: json.id } : r));
        }
        showToast(`Row ${row.srNo} saved successfully!`, 'success')
        if (json.email_sent) {
          showToast(`Audit report emailed successfully`, 'info', 4000)
        }
      } else {
        showToast(`Save failed for row ${row.srNo} (${resp.status})`, 'error')
      }
    } catch (e) {
      showToast(`Error saving row ${row.srNo}: ${e.message}`, 'error')
    }
  }

  // ── Soft-delete a row ────────────────────
  const handleDeleteRow = (row) => {
    setConfirm({ rowId: row.id, rowName: row.creRealName || `Row ${row.srNo}` })
  }

  const confirmDelete = async () => {
    const { rowId, rowName } = confirm
    setConfirm(null)
    const isDbRow = Number.isInteger(rowId) || (typeof rowId === 'number' && rowId < 1e12)
    // Remove from local state immediately
    setRows(prev => prev.filter(r => r.id !== rowId))
    if (isDbRow) {
      try {
        const resp = await fetch(API.monitoring(rowId), {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Token ${localStorage.getItem('cm_token')}`
          },
          body: JSON.stringify({ is_active: false }),
        })
        if (resp.ok) showToast(`"${rowName}" has been removed.`, 'warn')
        else showToast(`Could not delete row on server (${resp.status})`, 'error')
      } catch (e) {
        showToast(`Error deleting row: ${e.message}`, 'error')
      }
    } else {
      showToast(`"${rowName}" has been removed.`, 'warn')
    }
  }

  // ── Computed rows ──────────────────────────
  const computedRows = useMemo(() => rows.map((row, index) => {
    const getGroupScore = (groupId) => PARAM_TEMPLATES
      .filter(p => p.group === groupId)
      .reduce((s, p) => s + computeParameterScore(p, row.parameterSelections?.[p.key]), 0)

    const communicationScored = getGroupScore('comm')
    const productKnowledgeScored = getGroupScore('proc')
    const taggingScored = getGroupScore('disp')

    let totalScored = communicationScored + productKnowledgeScored + taggingScored

    const isFatalSelection = PARAM_TEMPLATES.some(p => {
      const sel = row.parameterSelections?.[p.key]
      if (!sel) return false
      // If any fatal interaction exists, it counts
      return (p.fatalMust && p.fatalMust.some(idx => !sel.must?.[idx])) ||
        (p.fatalShould && p.fatalShould.some(idx => sel.shouldNot?.[idx]))
    })

    // Dynamically derive rude status from Politeness -> Should Not Do -> Rude/Sarcastic (index 2)
    const isRudeFromParams = row.parameterSelections?.politeness?.shouldNot?.[2] === true;
    const finalRude = isRudeFromParams ? 'YES' : 'NO';

    const isFatal = row.fatalErrorCommitted > 0 || finalRude === 'YES' || isFatalSelection
    if (isFatal) totalScored = 0
    const qualityPercent = (ALL_SCORABLE > 0 ? (totalScored / ALL_SCORABLE) * 100 : 0).toFixed(2)

    return {
      ...row,
      week: getWeek(row.callDate),
      rude: finalRude,
      communicationScorable: 40, communicationScored,
      productKnowledgeScorable: 35, productKnowledgeScored,
      taggingScorable: 25, taggingScored,
      totalScorable: ALL_SCORABLE,
      totalScored,
      qualityPercent,
      feOrNonFe: isFatal ? 'FE' : 'Non-FE'
    }
  }), [rows, agents, currentUser])

  // ── Search & Pagination ────────────────────
  const monitorOptions = useMemo(() => {
    let rowMonitors = rows.map(r => r.monitoringPerson);
    let supNames = supervisors.map(s => s.name);
    
    if (currentUser?.location) {
      rowMonitors = rows.filter(r => r.location === currentUser.location).map(r => r.monitoringPerson);
      supNames = supervisors.filter(s => s.location === currentUser.location).map(s => s.name);
    }
    
    const opts = [...new Set([...rowMonitors, ...supNames])].filter(Boolean);
    return opts.sort();
  }, [rows, supervisors, currentUser]);

  const agentOptions = useMemo(() => {
    let opts = [...new Set(agents.map(a => a.realName).filter(Boolean))];
    if (currentUser?.location) {
      const locationAgentNames = agents.filter(a => a.location === currentUser.location).map(a => a.realName);
      opts = opts.filter(name => locationAgentNames.includes(name));
    }
    return opts.sort();
  }, [agents, currentUser]);

  const filteredRows = useMemo(() => {
    let filtered = [...computedRows];

    if (currentUser?.location) {
      filtered = filtered.filter(r => r.location === currentUser.location);
    }

    if (searchQuery.trim()) {
      const lowerQ = searchQuery.toLowerCase();
      filtered = filtered.filter(r =>
        (r.creRealName || '').toLowerCase().includes(lowerQ) ||
        (r.creLoginId || '').toLowerCase().includes(lowerQ) ||
        (r.crePseudoName || '').toLowerCase().includes(lowerQ) ||
        (r.clientName || '').toLowerCase().includes(lowerQ) ||
        (r.clientPhone || '').toLowerCase().includes(lowerQ) ||
        (r.agentName || '').toLowerCase().includes(lowerQ)
      );
    }

    // Sorting
    if (sortConfig.key) {
      filtered.sort((a, b) => {
        let aVal = a[sortConfig.key];
        let bVal = b[sortConfig.key];
        
        // Handle special cases like dates or percentages
        if (sortConfig.key === 'qualityPercent') {
          aVal = parseFloat(aVal);
          bVal = parseFloat(bVal);
        }
        
        if (aVal < bVal) return sortConfig.direction === 'asc' ? -1 : 1;
        if (aVal > bVal) return sortConfig.direction === 'asc' ? 1 : -1;
        return 0;
      });
    }

    return filtered;
  }, [computedRows, searchQuery, currentUser, sortConfig]);

  const requestSort = (key) => {
    let direction = 'asc';
    if (sortConfig.key === key && sortConfig.direction === 'asc') {
      direction = 'desc';
    }
    setSortConfig({ key, direction });
  };

  const getSortIcon = (key) => {
    if (sortConfig.key !== key) return '↕';
    return sortConfig.direction === 'asc' ? '↑' : '↓';
  };

  const totalPages = Math.ceil(filteredRows.length / rowsPerPage) || 1;
  const paginatedRows = useMemo(() => {
    const start = (currentPage - 1) * rowsPerPage;
    return filteredRows.slice(start, start + rowsPerPage);
  }, [filteredRows, currentPage]);

  const handleExportData = () => {
    if (filteredRows.length === 0) {
      showToast("No data to export", "warn");
      return;
    }

    const today = new Date().toISOString().slice(0, 10);
    const defaultFilename = `CallMonitor_Export_${today}`;

    setExportModal({
      defaultFilename,
      onExport: (filename) => {
        let finalFilename = filename.trim() || defaultFilename;
        if (!finalFilename.toLowerCase().endsWith('.csv')) {
          finalFilename += '.csv';
        }
        performActualExport(finalFilename);
        setExportModal(null);
      }
    });
  };

  const performActualExport = (finalFilename) => {
    const headers = [
      "SR.NO", "Agent Name", "ID", "Pseudo Name", "Supervisor", "Manager", "Location", "Batch", "Process",
      // "Join Date", "Live Date", "Days", "Months",
      "Slab", "Mon. Date", "Mon. Person", "Phone", "Call Date", "Client Name", "Project", "Service", "M", "S",
      "Week", "Observation", "Rude",
      ...PARAM_TEMPLATES.map(p => p.label),
      "Fatal", "COMM", "PROD", "TAG", "%", "FE Status"
    ];

    const csvContent = [
      headers.join(','),
      ...filteredRows.map((row, index) => {
        const srNo = sortConfig.direction === 'asc' ? (index + 1) : (filteredRows.length - index);
        const paramScores = PARAM_TEMPLATES.map(p => {
          const sc = computeParameterScore(p, row.parameterSelections?.[p.key]);
          return sc;
        });

        const values = [
          srNo,
          `"${(row.creRealName || '').replace(/"/g, '""')}"`,
          `"${(row.creLoginId || '').replace(/"/g, '""')}"`,
          `"${(row.crePseudoName || '').replace(/"/g, '""')}"`,
          `"${(row.supervisor || '').replace(/"/g, '""')}"`,
          `"${(row.manager || '').replace(/"/g, '""')}"`,
          `"${(row.location || '').replace(/"/g, '""')}"`,
          `"${(row.batch || '').replace(/"/g, '""')}"`,
          `"${(row.process || '').replace(/"/g, '""')}"`,
          // row.dateOfJoining || '',
          // row.dateOfLive || '',
          // row.tenureDays || '',
          // row.tenureMonths || '',
          `"${(row.tenureSlab || '').replace(/"/g, '""')}"`,
          `"${(row.monitoringDate || '').replace(/"/g, '""')}"`,
          `"${(row.monitoringPerson || '').replace(/"/g, '""')}"`,
          `"${(row.clientPhone || '').replace(/"/g, '""')}"`,
          `"${(row.callDate || '').replace(/"/g, '""')}"`,
          `"${(row.clientName || '').replace(/"/g, '""')}"`,
          `"${(row.projectType || '').replace(/"/g, '""')}"`,
          `"${(row.serviceType || '').replace(/"/g, '""')}"`,
          row.durationMinute || '0',
          row.durationSecond || '0',
          `"${(row.week || '').replace(/"/g, '""')}"`,
          `"${(row.observation || '').replace(/"/g, '""').replace(/\n/g, ' ')}"`,
          row.rude,
          ...paramScores,
          row.fatalErrorCommitted,
          row.communicationScored,
          row.productKnowledgeScored,
          row.taggingScored,
          // row.totalScored,
          row.qualityPercent,
          row.feOrNonFe
        ];
        return values.join(',');
      })
    ].join('\n');

    const blob = new Blob(['\uFEFF' + csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement("a");
    const url = URL.createObjectURL(blob);
    link.setAttribute("href", url);
    link.setAttribute("download", finalFilename);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast("Exporting CSV file...", "success");
  };

  React.useEffect(() => {
    if (currentPage > totalPages) setCurrentPage(totalPages || 1);
  }, [totalPages, currentPage]);

  // ─────────────────────────────────────────────
  //  RENDER
  // ─────────────────────────────────────────────
  return (
    <div className="cm-container">
      {/* PROFESSIONAL HEADER */}
      <header className="cm-header">
        <div className="header-left">
          <div className="brand-logo">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M3 3h18v18H3z" rx="2" /><path d="M3 9h18M9 21V9" /></svg>
          </div>
          <div className="brand-text">
            <h1>CallMonitor <span className="text-burgundy">Pro</span></h1>
            <p>Quality Assurance Dashboard</p>
          </div>
        </div>

        <div className="header-right">
          <div className="search-bar">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#888" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line></svg>
            <input type="text" placeholder="Search entries..." value={searchQuery} onChange={e => { setSearchQuery(e.target.value); setCurrentPage(1); }} />
          </div>

          <button className={`btn-icon ${showFilters ? 'active' : ''}`} onClick={() => setShowFilters(!showFilters)} title="Toggle Filters">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3"></polygon></svg>
          </button>

          <button className="btn-icon" onClick={handleExportData} title="Export Data">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="7 10 12 15 17 10"></polyline><line x1="12" y1="15" x2="12" y2="3"></line></svg>
          </button>

          <div className="user-profile">
            <div className="avatar">{currentUser?.displayName?.[0] || 'A'}</div>
            <div className="user-info">
              <span className="user-name">{currentUser?.displayName || 'Admin User'}</span>
              <span className="user-role">Auditor</span>
            </div>
          </div>
          <button className="btn btn-secondary" onClick={handleNewAudit}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline><line x1="16" y1="13" x2="8" y2="13"></line><line x1="16" y1="17" x2="8" y2="17"></line></svg>
            <span>Quick Audit</span>
          </button>
          <button className="btn btn-outline" onClick={() => setShowSettings(true)}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="3"></circle><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"></path></svg>
            <span>Settings</span>
          </button>
          <button className="btn btn-danger" onClick={logout}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"></path><polyline points="16 17 21 12 16 7"></polyline><line x1="21" y1="12" x2="9" y2="12"></line></svg>
            <span>Logout</span>
          </button>
        </div>
      </header>

      <main className="cm-main-content">
        {showFilters && (
          <div className="cm-filter-card">
            <div className="filter-grid-v2">
              <div className="filter-field">
                <label>FILTER BY MONITOR</label>
                <MultiSelect label="Monitor" options={monitorOptions} selected={selectedMonitors} onChange={(val) => { setSelectedMonitors(val); setCurrentPage(1); }} />
              </div>
              <div className="filter-field">
                <label>FILTER BY AGENT</label>
                <MultiSelect label="Agent" options={agentOptions} selected={selectedAgents} onChange={(val) => { setSelectedAgents(val); setCurrentPage(1); }} />
              </div>
              <div className="filter-field">
                <label>FROM DATE</label>
                <div className="date-input-container">
                  <input type="date" value={startDate} max={today} onChange={e => { setStartDate(e.target.value); setCurrentPage(1); }} className="cm-filter-date" />
                </div>
              </div>
              <div className="filter-field">
                <label>TO DATE</label>
                <div className="date-input-container">
                  <input type="date" value={endDate} max={today} onChange={e => { setEndDate(e.target.value); setCurrentPage(1); }} className="cm-filter-date" />
                </div>
              </div>
              <div className="filter-reset-column">
                {(startDate || endDate || selectedMonitors.length > 0 || selectedAgents.length > 0) && (
                  <button className="btn-reset-filters" onClick={() => { setStartDate(''); setEndDate(''); setSelectedMonitors([]); setSelectedAgents([]); setCurrentPage(1); }} title="Clear All Filters">
                    ✕
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
        <div className="table-card">
          <div className="table-responsive">
            <table className="cm-table">
              <thead>
                <tr>
                  <th rowSpan="2" onClick={() => requestSort('srNo')} style={{ cursor: 'pointer' }}>
                    <span className="tip-target tip-left" data-tooltip="Serial Number">SR.NO {getSortIcon('srNo')}</span>
                  </th>
                  <th colSpan="8"><span className="tip-target" data-tooltip="Customer Relationship Executive Details">CRE DETAILS</span></th>
                  <th colSpan="5">TENURE</th>
                  <th colSpan="9">CALL DETAILS</th>
                  <th rowSpan="2">WEEK</th>
                  <th rowSpan="2">OBSERVATION</th>
                  <th rowSpan="2">RUDE</th>
                  <th colSpan={PARAM_TEMPLATES.length}>PARAMETER SCORES</th>
                  <th rowSpan="2">FATAL</th>
                  <th colSpan="6">TOTALS</th>
                  <th rowSpan="2" className="sticky-col-right">ACTIONS</th>
                </tr>
                <tr>
                  <th onClick={() => requestSort('creRealName')} style={{ cursor: 'pointer' }}>Agent Name {getSortIcon('creRealName')}</th>
                  <th onClick={() => requestSort('creLoginId')} style={{ cursor: 'pointer' }}>ID {getSortIcon('creLoginId')}</th>
                  <th>Pseudo Name</th>
                  <th>Supervisor</th><th>Manager</th><th>Location</th><th>Batch</th><th>Process</th>
                  <th>Join Date</th><th>Live Date</th><th>Days</th><th>Months</th><th>Slab</th>
                  <th>Mon. Date</th><th><span className="tip-target" data-tooltip="Monitoring Person">Mon. Person</span></th><th><span className="tip-target" data-tooltip="Phone Number">Phone</span></th><th>Call Date</th>
                  <th>Client Name</th><th>Project</th><th>Service</th><th><span className="tip-target" data-tooltip="Minutes">M</span></th><th><span className="tip-target" data-tooltip="Seconds">S</span></th>
                  {PARAM_TEMPLATES.map(p => <th key={p.key}><span className="tip-target" data-tooltip={p.label}>{p.label.split(' ')[0]}</span></th>)}
                  <th colSpan="1"><span className="tip-target" data-tooltip="Communication & Soft Skills">COMM</span></th>
                  <th colSpan="1"><span className="tip-target" data-tooltip="Product Knowledge / Process">PROD</span></th>
                  <th colSpan="1"><span className="tip-target" data-tooltip="Tagging & Disposition">TAG</span></th>
                  <th><span className="tip-target" data-tooltip="Scored">Sd</span></th>
                  <th onClick={() => requestSort('qualityPercent')} style={{ cursor: 'pointer' }}><span className="tip-target" data-tooltip="Quality Percentage">% {getSortIcon('qualityPercent')}</span></th>
                  <th><span className="tip-target" data-tooltip="Fatal Error Status">FE Status</span></th>
                </tr>
              </thead>
              <tbody>
                {paginatedRows.length === 0 ? (
                  <tr>
                    <td colSpan="36" className="cell-center" style={{ padding: '2rem', color: '#888' }}>
                      No records found.
                    </td>
                  </tr>
                ) : null}
                {paginatedRows.map((row, index) => {
                  const absoluteIndex = ((currentPage - 1) * rowsPerPage) + index;
                  const displaySrNo = sortConfig.direction === 'asc' 
                    ? absoluteIndex + 1 
                    : filteredRows.length - absoluteIndex;
                    
                  return (
                    <tr key={row.id} className="report-row">
                      <td className="cell-center">{displaySrNo}</td>
                    <td className="cell-data">{row.creRealName || <span className="placeholder">Pending</span>}</td>
                    <td className="cell-data">{row.creLoginId}</td>
                    <td className="cell-data">{row.crePseudoName}</td>
                    <td className="cell-data">{row.supervisor}</td>
                    <td className="cell-data">{row.manager}</td>
                    <td className="cell-data">{row.location}</td>
                    <td className="cell-data">{row.batch}</td>
                    <td className="cell-data">{row.process}</td>

                    <td className="cell-data">{row.dateOfJoining ? new Date(row.dateOfJoining).toLocaleDateString() : ''}</td>
                    <td className="cell-data">{row.dateOfLive ? new Date(row.dateOfLive).toLocaleDateString() : ''}</td>
                    <td className="cell-center">{row.tenureDays}</td>
                    <td className="cell-center">{row.tenureMonths}</td>
                    <td className="cell-data" style={{ fontSize: '0.65rem' }}>{row.tenureSlab}</td>

                    <td className="cell-data">
                      <div className="monitoring-date-cell">
                        {row.monitoringDate ? new Date(row.monitoringDate).toLocaleDateString() : (row.created ? new Date(row.created).toLocaleDateString() : 'N/A')}
                      </div>
                    </td>
                    <td className="cell-data">{row.monitoringPerson}</td>
                    <td className="cell-data">{row.clientPhone}</td>
                    <td className="cell-data">{row.callDate ? new Date(row.callDate).toLocaleDateString() : ''}</td>
                    <td className="cell-data">{row.clientName}</td>
                    <td className="cell-data">{row.projectType}</td>
                    <td className="cell-data">{row.serviceType}</td>
                    <td className="cell-center">{row.durationMinute || '0'}m </td>
                    <td className="cell-center">{row.durationSecond || '0'}s</td>
                    <td className="cell-center">{row.week}</td>
                    <td className="cell-center">
                      <HoverTooltip content={row.observation || ''}>
                        <span className="observation-clip">
                          {truncateWordsText(row.observation, 10)}
                        </span>
                      </HoverTooltip>
                    </td>
                    <td className="cell-center">
                      <span className={`rude-tag ${row.rude === 'YES' ? 'yes' : 'no'}`}>{row.rude}</span>
                    </td>
                    {PARAM_TEMPLATES.map(p => {
                      const sc = computeParameterScore(p, row.parameterSelections?.[p.key])
                      return (
                        <td key={p.key} className="cell-center">
                          <div className={`score-badge ${sc === p.score ? 'g' : sc > 0 ? 'a' : 'r'}`}>
                            {sc}/{p.score}
                          </div>
                        </td>
                      )
                    })}
                    <td className="cell-center" style={{ fontWeight: 800, color: '#ef4444' }}>{row.fatalErrorCommitted}</td>
                    <td className="cell-center" style={{ fontWeight: 800 }}>{row.communicationScored}</td>
                    <td className="cell-center" style={{ fontWeight: 800 }}>{row.productKnowledgeScored}</td>
                    <td className="cell-center" style={{ fontWeight: 800 }}>{row.taggingScored}</td>
                    <td className="cell-center" style={{ fontWeight: 900, fontSize: '1rem', color: 'var(--burgundy)' }}>{row.totalScored}</td>
                    <td className="cell-center">
                      <div className={`quality-pill ${row.qualityPercent >= 90 ? 'high' : 'low'}`}>
                        {row.qualityPercent}%
                      </div>
                    </td>
                    <td className="cell-center">
                      <span className={`fe-badge ${row.feOrNonFe === 'FE' ? 'error' : 'success'}`}>
                        {row.feOrNonFe}
                      </span>
                    </td>
                    <td className="cell-center sticky-col-right">
                      <div className="row-actions">
                        <button className="btn-audit-action" onClick={() => openFormWindow(row)}>
                          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path>
                            <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path>
                          </svg>
                        </button>
                        <button className="btn-delete-row" onClick={() => handleDeleteRow(row)}>
                          ✕
                        </button>
                      </div>
                    </td>

                  </tr>
                );
              })}
              </tbody>
            </table>
          </div>
        </div>

        {/* PAGINATION CONTROLS */}
        <div className="pagination-bar">
          <div className="pagination-info">
            Showing {filteredRows.length > 0 ? (currentPage - 1) * rowsPerPage + 1 : 0} to {Math.min(currentPage * rowsPerPage, filteredRows.length)} of {filteredRows.length} entries
          </div>
          <div className="pagination-actions">
            <button className="btn-page" disabled={currentPage === 1} onClick={() => setCurrentPage(p => p - 1)}>Prev</button>
            <span className="page-indicator">Page {currentPage} of {totalPages}</span>
            <button className="btn-page" disabled={currentPage === totalPages} onClick={() => setCurrentPage(p => p + 1)}>Next</button>
          </div>
        </div>
      </main>

      {/* CUSTOM EXPORT MODAL */}
      {exportModal && (
        <div className="modal-backdrop" onClick={(e) => e.target === e.currentTarget && setExportModal(null)}>
          <div className="export-modal animate-pop">
            <div className="export-modal-header">
              <div className="export-icon-circle">
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="7 10 12 15 17 10"></polyline><line x1="12" y1="15" x2="12" y2="3"></line></svg>
              </div>
              <h3>Export as CSV</h3>
              <p>Choose a name for your report file</p>
            </div>
            <div className="export-modal-body">
              <div className="input-with-label">
                <label>FILE NAME</label>
                <input
                  type="text"
                  autoFocus
                  defaultValue={exportModal.defaultFilename}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') exportModal.onExport(e.target.value);
                    if (e.key === 'Escape') setExportModal(null);
                  }}
                  id="export-filename-input"
                  placeholder="Enter filename..."
                />
                <span className="file-ext">.csv</span>
              </div>
            </div>
            <div className="export-modal-footer">
              <button className="btn-modal-cancel" onClick={() => setExportModal(null)}>Cancel</button>
              <button className="btn-modal-export" onClick={() => {
                const val = document.getElementById('export-filename-input').value;
                exportModal.onExport(val);
              }}>
                Download Report
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TOAST NOTIFICATIONS */}
      <ToastContainer toasts={toasts} />

      {/* CONFIRM DIALOG */}
      {confirm && (
        <ConfirmDialog
          message="Are you sure you want to delete this record?"
          detail={`"${confirm.rowName}" will be removed from the dashboard. This action cannot be undone.`}
          confirmLabel="Yes, Delete"
          onConfirm={confirmDelete}
          onCancel={() => setConfirm(null)}
        />
      )}

      {/* SETTINGS MODAL */}
      <style>{`
        :root { --burgundy: #652b32; --burgundy-light: #f7e8ea; --cream: #faf3e0; --border: #e2d1d3; }
        body { margin: 0; background: var(--cream); font-family: 'Plus Jakarta Sans', sans-serif; font-size: 0.85rem; }

        /* ── MULTI-SELECT ── */
        .ms-container { position: relative; }
        .ms-trigger { display: flex; align-items: center; gap: 8px; background: white; border: 1.5px solid var(--border); border-radius: 99px; padding: 0.5rem 1rem; cursor: pointer; transition: all 0.2s; min-width: 140px; }
        .ms-trigger:hover { border-color: var(--burgundy); background: #fffcfd; }
        .ms-has-val { border-color: var(--burgundy); background: var(--burgundy-light); }
        .ms-text { font-size: 0.75rem; font-weight: 700; color: #475569; white-space: nowrap; }
        .ms-has-val .ms-text { color: var(--burgundy); }
        .ms-chevron { opacity: 0.5; transition: transform 0.2s; }
        .ms-chevron.open { transform: rotate(180deg); }
        .ms-dropdown { position: absolute; top: calc(100% + 8px); left: 0; width: 220px; background: white; border-radius: 16px; border: 1px solid var(--border); box-shadow: 0 10px 25px -5px rgba(101,43,50,0.15); z-index: 2000; animation: slideUp 0.2s ease-out; }
        .ms-header { padding: 0.75rem 1rem; border-bottom: 1px solid #f8f1f2; display: flex; justify-content: space-between; align-items: center; }
        .ms-header span { font-size: 0.65rem; font-weight: 800; color: #a18084; text-transform: uppercase; }
        .ms-clear { background: transparent; border: none; font-size: 0.65rem; font-weight: 800; color: var(--burgundy); cursor: pointer; }
        .ms-options { max-height: 240px; overflow-y: auto; padding: 0.5rem; }
        .ms-option { display: flex; align-items: center; gap: 10px; padding: 0.6rem 0.75rem; border-radius: 8px; cursor: pointer; transition: background 0.15s; }
        .ms-option:hover { background: #fdfafb; }
        .ms-opt-text { font-size: 0.8rem; font-weight: 600; color: #1e293b; }
        .ms-option input { accent-color: var(--burgundy); }
        .ms-empty { padding: 1rem; text-align: center; color: #94a3b8; font-size: 0.75rem; font-style: italic; }

        .header-filters { display: flex; align-items: center; gap: 0.75rem; }

        /* ── DATE FILTER ── */
        .date-filter-group { display: flex; align-items: center; gap: 0.6rem; background: white; border: 1.5px solid var(--border); border-radius: 12px; padding: 0.3rem 0.75rem; position: relative; }
        .date-input-wrap { display: flex; flex-direction: column; }
        .date-input-wrap label { font-size: 0.6rem; font-weight: 800; color: #a18084; text-transform: uppercase; line-height: 1; margin-bottom: 2px; }
        .cm-date-input { border: none; background: transparent; font-size: 0.75rem; font-weight: 700; color: var(--burgundy); outline: none; padding: 0; cursor: pointer; }
        .cm-date-input::-webkit-calendar-picker-indicator { cursor: pointer; opacity: 0.6; transition: 0.2s; }
        .cm-date-input::-webkit-calendar-picker-indicator:hover { opacity: 1; }
        .btn-clear-date { background: #fee2e2; color: #dc2626; border: none; width: 18px; height: 18px; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-size: 10px; cursor: pointer; transition: 0.2s; margin-left: 2px; }
        .btn-clear-date:hover { background: #fecaca; transform: scale(1.1); }

        /* ── TOAST ── */
        .toast-item { display:flex; align-items:center; gap:0.65rem; padding:0.75rem 1.1rem; border-radius:14px; font-weight:700; font-size:0.82rem; min-width:260px; max-width:380px; box-shadow:0 8px 30px rgba(101,43,50,0.18); animation: slideUp 0.3s cubic-bezier(0.34,1.56,0.64,1); backdrop-filter:blur(8px); border:1.5px solid transparent; }
        .toast-success { background:#ecfdf5; color:#065f46; border-color:#6ee7b7; }
        .toast-error   { background:#fff1f2; color:#9f1239; border-color:#fda4af; }
        .toast-warn    { background:#fffbeb; color:#92400e; border-color:#fcd34d; }
        .toast-info    { background:#f0fdf4; color:#1e40af; border-color:#93c5fd; }
        .toast-icon { font-size:1rem; width:22px; height:22px; display:flex; align-items:center; justify-content:center; border-radius:50%; flex-shrink:0; }
        .toast-success .toast-icon { background:#d1fae5; }
        .toast-error   .toast-icon { background:#fee2e2; }
        .toast-warn    .toast-icon { background:#fef3c7; }
        @keyframes slideUp { from { opacity:0; transform:translateY(20px) scale(0.92); } to { opacity:1; transform:translateY(0) scale(1); } }

        /* ── CONFIRM DIALOG ── */
        .confirm-box { background:white; border-radius:24px; padding:2.5rem; width:440px; max-width:92vw; display:flex; flex-direction:column; align-items:center; gap:1rem; box-shadow:0 25px 60px rgba(101,43,50,0.25); border:2px solid #f0dde0; animation:popIn 0.25s cubic-bezier(0.34,1.56,0.64,1); text-align:center; }
        .confirm-icon { width:56px; height:56px; background:linear-gradient(135deg,#fef3c7,#fde68a); border-radius:50%; display:flex; align-items:center; justify-content:center; font-size:1.6rem; }
        .confirm-title { font-size:1.05rem; font-weight:900; color:#1e293b; line-height:1.3; }
        .confirm-detail { font-size:0.82rem; color:#64748b; font-weight:500; line-height:1.5; }
        .confirm-actions { display:flex; gap:1rem; margin-top:0.5rem; width:100%; }
        .confirm-btn-cancel { flex:1; background:#f8fafc; color:#475569; border:1.5px solid #e2e8f0; padding:0.75rem; border-radius:12px; font-weight:700; font-size:0.85rem; cursor:pointer; transition:0.2s; }
        .confirm-btn-cancel:hover { background:#f1f5f9; }
        .confirm-btn-delete { flex:1; background:linear-gradient(135deg,#dc2626,#b91c1c); color:white; border:none; padding:0.75rem; border-radius:12px; font-weight:800; font-size:0.85rem; cursor:pointer; transition:0.2s; box-shadow:0 4px 14px rgba(220,38,38,0.3); }
        .confirm-btn-delete:hover { filter:brightness(1.1); transform:translateY(-1px); }
        @keyframes popIn { from { opacity:0; transform:scale(0.85); } to { opacity:1; transform:scale(1); } }
        .cm-container { min-height: 100vh; display: flex; flex-direction: column; }
        .cm-header { background: white; padding: 0.75rem 2rem; display: flex; align-items: center; justify-content: space-between; border-bottom: 1px solid var(--border); }
        .header-left { display: flex; align-items: center; gap: 0.75rem; }
        .brand-logo { background: var(--burgundy); color: white; padding: 8px; border-radius: 8px; }
        .brand-text h1 { margin: 0; font-size: 1.2rem; font-weight: 900; }
        .brand-text p { margin: 0; font-size: 0.65rem; color: #666; font-weight: 700; text-transform: uppercase; }
        .header-right { display: flex; align-items: center; gap: 1rem; }
        .user-profile { display: flex; align-items: center; gap: 0.75rem; background: var(--burgundy-light); padding: 0.45rem 1rem; border-radius: 12px; border: 1.2px solid #f0e2e4; }
        .avatar { width: 32px; height: 32px; background: var(--burgundy); color: white; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-weight: 800; font-size: 0.85rem; }
        .user-info { display: flex; flex-direction: column; line-height: 1.2; }
        .user-name { font-size: 0.82rem; font-weight: 850; color: var(--burgundy); }
        .user-role { font-size: 0.68rem; font-weight: 700; color: #3b82f6; }
        .cm-main-content { padding: 1rem; flex: 1; display: flex; flex-direction: column; }
        .table-card { background: white; border-radius: 12px; border: 1px solid var(--border); box-shadow: 0 4px 20px rgba(101,43,50,0.06); }
        .table-responsive { overflow-x: auto; }
        .cm-table { width: 100%; border-collapse: collapse; font-size: 0.75rem; }
        .cm-table th { background: var(--burgundy); color: white; padding: 0.6rem 0.4rem; font-weight: 800; text-transform: uppercase; border: 1px solid rgba(255,255,255,0.1); transition: background 0.2s; }
        .cm-table th[onClick]:hover { background: #501d23; }
        .cm-table td { padding: 0.4rem; border-bottom: 1px solid #f0f0f0; border-right: 1px solid #f5f5f5; }
        .cell-center { text-align: center; }
        .cm-input { border: 1.2px solid #ddd; border-radius: 6px; padding: 4px 6px; font-family: inherit; font-size: 0.75rem; width: 100%; box-sizing: border-box; }
        .cm-input:focus { border-color: var(--burgundy); outline: none; }
        .cm-autofill { background: #f8fafc; color: #64748b; }
        .btn { padding: 0.5rem 0.9rem; border-radius: 8px; border: none; font-weight: 700; cursor: pointer; font-size: 0.75rem; display: flex; align-items: center; gap: 0.5rem; transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1); }
        .btn:hover { transform: translateY(-1px); box-shadow: 0 4px 12px rgba(0,0,0,0.08); }
        .btn:active { transform: translateY(0); }
        .btn-secondary { background: #f8fafc; color: #1e293b; border: 1.2px solid #e2e8f0; }
        .btn-secondary:hover { background: #f1f5f9; border-color: #cbd5e1; }
        .btn-outline { background: white; border: 1.2px solid #e2e8f0; color: #475569; }
        .btn-outline:hover { background: #f8fafc; border-color: var(--burgundy); color: var(--burgundy); }
        .btn-danger { background: #fff1f2; color: #e11d48; border: 1.2px solid #ffe4e6; }
        .btn-danger:hover { background: #ffe4e6; border-color: #fda4af; }
        .btn svg { opacity: 0.8; }
        .btn-save-sm { background: #10b981; color: white; border: none; padding: 4px 10px; border-radius: 6px; font-weight: 800; cursor: pointer; }
        .score-pill { border: none; padding: 3px 8px; border-radius: 6px; font-weight: 800; cursor: pointer; font-size: 0.7rem; display: inline-flex; align-items: center; gap: 4px; transition: all 0.2s; }
        .score-pill:hover { filter: brightness(0.95); transform: scale(1.05); }
        .pill-dot { width: 5px; height: 5px; border-radius: 50%; }
        
        .pill-g { background: #dcfce7; color: #15803d; }
        .pill-g .pill-dot { background: #15803d; }
        
        .pill-a { background: #fef9c3; color: #a16207; }
        .pill-a .pill-dot { background: #a16207; }
        
        .pill-r { background: #fee2e2; color: #b91c1c; }
        .pill-r .pill-dot { background: #b91c1c; }

        .quality-badge { background: #f1f5f9; padding: 2px 6px; border-radius: 4px; font-weight: 900; color: var(--burgundy); }
        .cm-actions-bar { padding: 1rem; display: flex; justify-content: center; }
        .btn-add-row { background: var(--burgundy); color: white; border: none; padding: 0.7rem 2rem; border-radius: 10px; font-weight: 800; cursor: pointer; }
        .sticky-col-right { position: sticky; right: 0; background: white; border-left: 1.5px solid #eee !important; z-index: 10; }
        th.sticky-col-right { background: var(--burgundy) !important; color: white !important; z-index: 11; }

        /* SEARCH & PAGINATION */
        .header-filters { display: flex; align-items: center; gap: 0.6rem; flex-wrap: wrap; }
        .search-bar { display: flex; align-items: center; gap: 8px; background: white; border: 1.5px solid var(--border); border-radius: 99px; padding: 0.4rem 0.8rem; transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1); box-shadow: 0 2px 8px rgba(101,43,50,0.04); }
        .search-bar:focus-within { border-color: var(--burgundy); box-shadow: 0 4px 12px rgba(101,43,50,0.12); transform: translateY(-1px); }
        .search-bar input { border: none; background: transparent; outline: none; font-size: 0.75rem; font-family: inherit; width: 160px; font-weight: 600; color: #1e293b; }
        .search-bar input::placeholder { color: #94a3b8; font-weight: 500; }
        .search-bar svg { stroke: #94a3b8; transition: stroke 0.3s; }
        .search-bar:focus-within svg { stroke: var(--burgundy); }
        
        .pagination-bar { margin-top: auto; display: flex; justify-content: space-between; align-items: center; padding: 1.25rem 0 0.5rem 0; }
        .pagination-info { font-size: 0.8rem; color: #64748b; font-weight: 600; }
        .pagination-actions { display: flex; align-items: center; gap: 0.8rem; }
        .btn-page { background: white; border: 1.5px solid #e2e8f0; color: #334155; padding: 6px 16px; border-radius: 8px; font-weight: 800; font-size: 0.75rem; cursor: pointer; transition: all 0.2s; box-shadow: 0 1px 3px rgba(0,0,0,0.05); }
        .btn-page:hover:not(:disabled) { background: #f8fafc; border-color: #cbd5e1; transform: translateY(-1px); box-shadow: 0 2px 6px rgba(0,0,0,0.08); }
        .btn-page:disabled { opacity: 0.4; cursor: not-allowed; box-shadow: none; }
        .page-indicator { font-size: 0.8rem; font-weight: 800; color: var(--burgundy); background: #f7e8ea; padding: 4px 12px; border-radius: 8px; }

        /* SETTINGS V2 */
        .settings-v2 { max-width: 950px; width: 95%; height: 85vh; display: flex; flex-direction: column; padding: 0 !important; overflow: hidden; border-radius: 24px; }
        .settings-v2 .modal-header { padding: 1.5rem; border-bottom: 2px solid #f8f1f2; }
        .settings-layout { display: flex; flex: 1; overflow: hidden; }
        .settings-sidebar { width: 300px; border-right: 2px solid #f8f1f2; background: #fffdfc; display: flex; flex-direction: column; }
        .sidebar-header { padding: 1.25rem; display: flex; justify-content: space-between; align-items: center; border-bottom: 1px solid #eee; }
        .sidebar-header span { font-weight: 800; color: #444; font-size: 0.8rem; }
        .btn-add-mini { background: var(--burgundy); color: white; border: none; padding: 6px 14px; border-radius: 8px; font-size: 0.75rem; font-weight: 700; cursor: pointer; }
        .sidebar-list { flex: 1; overflow-y: auto; padding: 0.5rem; }
        .sidebar-item { padding: 0.85rem 1rem; border-radius: 12px; margin-bottom: 0.4rem; cursor: pointer; transition: 0.2s; position: relative; }
        .sidebar-item:hover { background: #fdfaf5; }
        .sidebar-item.active { background: #f7e8ea; }
        .sidebar-item .item-name { font-weight: 700; color: var(--burgundy); font-size: 0.85rem; }
        .sidebar-item .item-sub { font-size: 0.7rem; color: #888; margin-top: 2px; }
        .item-del { position: absolute; right: 10px; top: 18px; background: transparent; border: none; color: #ccc; cursor: pointer; opacity: 0; transition: 0.2s; }
        .sidebar-item:hover .item-del { opacity: 1; }
        .item-del:hover { color: #ef4444; }
        .sidebar-footer { padding: 1.25rem; border-top: 2px solid #f8f1f2; display: flex; gap: 0.75rem; }
        .btn-discard { flex: 1; background: #f8fafc; color: #64748b; border: 1.2px solid #e2e8f0; padding: 10px; border-radius: 10px; font-weight: 700; cursor: pointer; }
        .btn-apply { flex: 1; background: var(--burgundy); color: white; border: none; padding: 10px; border-radius: 10px; font-weight: 800; cursor: pointer; }

        .settings-main { flex: 1; padding: 2.5rem; background: #fdfaf5; overflow-y: auto; }
        .main-title { font-size: 0.9rem; font-weight: 900; color: var(--burgundy); margin-bottom: 2rem; border-bottom: 2px solid #e2d1d3; padding-bottom: 0.75rem; }
        .profile-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 2rem; }
        .p-field { display: flex; flex-direction: column; gap: 0.6rem; }
        .p-field label { font-size: 0.65rem; font-weight: 900; color: #a18084; text-transform: uppercase; letter-spacing: 0.05em; }
        .p-input { background: white; border: 1.5px solid #eee; padding: 0.9rem; border-radius: 14px; font-size: 0.85rem; font-weight: 600; outline: none; transition: 0.2s; }
        .p-input:focus { border-color: var(--burgundy); box-shadow: 0 0 0 4px rgba(101,43,50,0.05); }
        .main-actions { display: flex; justify-content: flex-end; gap: 1rem; margin-top: 3rem; }
        .btn-cancel { background: transparent; border: none; color: #888; font-weight: 700; cursor: pointer; }
        .btn-save-agent { background: var(--burgundy); color: white; border: none; padding: 0.8rem 2rem; border-radius: 12px; font-weight: 800; cursor: pointer; }
        .empty-state { height: 100%; display: flex; align-items: center; justify-content: center; color: #a18084; font-weight: 600; font-style: italic; }
        
        .modal-backdrop { position: fixed; top: 0; left: 0; width: 100%; height: 100%; background: rgba(101,43,50,0.2); backdrop-filter: blur(4px); display: flex; align-items: center; justifyContent: center; z-index: 1000; }
        .modal-box { background: white; border-radius: 20px; width: 95%; max-width: 1100px; max-height: 90vh; display: flex; flex-direction: column; overflow: hidden; box-shadow: 0 25px 50px -12px rgba(101,43,50,0.25); }
        .modal-header { padding: 1.25rem 1.5rem; border-bottom: 1px solid #f1f5f9; display: flex; justify-content: space-between; align-items: center; background: #fff; }
        .modal-title { font-weight: 850; color: var(--burgundy); font-size: 1.2rem; letter-spacing: -0.02em; }
        .modal-body { padding: 1.5rem; flex: 1; overflow-y: auto; background: #fdfbf7; }
        
        .form-summary-card { display: flex; gap: 2rem; background: var(--burgundy); color: white; padding: 1.25rem 2rem; border-radius: 16px; margin-bottom: 1.5rem; }
        .summary-item { display: flex; flex-direction: column; gap: 0.25rem; }
        .summary-item span { font-size: 0.65rem; text-transform: uppercase; font-weight: 700; opacity: 0.7; letter-spacing: 0.05em; }
        .summary-item strong { font-size: 1.4rem; font-weight: 900; }
        .quality-val { color: #34d399; }
        .param-subtotal strong { color: var(--burgundy); font-size: 0.95rem; }
        .fatal-item { color: #ef4444 !important; font-weight: 700; }
        .fatal-item input:checked + span { color: #ef4444; }

        /* QUICK AUDIT EXCEL LAYOUT */
        .quick-audit-modal { max-width: 1200px; border: 3px solid #000; border-radius: 0; }
        .quick-body { padding: 0; background: white; }
        .quick-header-grid { display: grid; grid-template-columns: repeat(3, 1fr); border-bottom: 2px solid #000; background: #fdfaf5; }
        .qh-field { padding: 10px; border-right: 1px solid #000; border-bottom: 1px solid #000; display: flex; align-items: center; gap: 8px; }
        .qh-field label { font-weight: 800; font-size: 0.7rem; color: #444; width: 100px; }
        .qh-field input, .qh-field select { border: none; background: transparent; flex: 1; outline: none; font-size: 0.85rem; }
        .qh-field .ready-field { color: #666; font-weight: 600; }
        
        .quick-audit-table { width: 100%; border-collapse: collapse; }
        .quick-audit-table th, .quick-audit-table td { border: 1px solid #000; padding: 8px; font-size: 0.75rem; }
        .quick-audit-table th { background: #333; color: white; text-transform: uppercase; }
        .qa-group-cell { position: relative; width: 40px; background: #fcfcfc; }
        .qa-vertical-text { transform: rotate(-90deg); white-space: nowrap; font-weight: 900; text-transform: uppercase; letter-spacing: 1px; }
        .qa-crit-item { display: flex; gap: 6px; align-items: center; margin-bottom: 3px; }
        .qa-fatal { color: #ef4444; font-weight: 700; }
        .qa-score-cell { font-weight: 900; text-align: center; font-size: 0.9rem; background: #f8fafc; }
        .qa-total-row { background: #000; color: white; font-weight: 900; text-align: right; }
        .qa-quality-row { background: #eee; font-weight: 900; text-align: right; }
        .qa-total-row td:last-child, .qa-quality-row td:last-child { text-align: center; background: white; color: black; border: 2px solid #000; }

        .scoring-layout-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(320px, 1fr)); gap: 1.25rem; }
        .param-scoring-card { background: white; border-radius: 16px; border: 1px solid #e2e8f0; overflow: hidden; display: flex; flex-direction: column; transition: transform 0.2s; }
        .param-scoring-card:hover { transform: translateY(-2px); border-color: var(--burgundy); }
        .param-card-header { padding: 1rem; background: #f8fafc; border-bottom: 1px solid #e2e8f0; display: flex; justify-content: space-between; align-items: center; }
        .param-card-header h4 { margin: 0; font-size: 0.95rem; font-weight: 800; color: #1e293b; }
        .max-pts { font-size: 0.7rem; font-weight: 700; background: #e2e8f0; padding: 2px 8px; border-radius: 99px; }
        
        .criteria-grid { display: grid; grid-template-columns: 1fr 1fr; border-top: 1px solid #f1f5f9; }
        .must-do-pane, .should-not-pane { padding: 1rem; }
        .must-do-pane { border-right: 1px solid #f1f5f9; background: #f0fdf411; }
        .should-not-pane { background: #fef2f211; }
        .criteria-grid h5 { margin: 0 0 0.75rem; font-size: 0.65rem; font-weight: 800; letter-spacing: 0.05em; color: #64748b; }
        
        .check-item { display: flex; gap: 0.6rem; align-items: flex-start; margin-bottom: 0.6rem; cursor: pointer; transition: color 0.2s; }
        .check-item:hover { color: var(--burgundy); }
        .check-item input[type="checkbox"] { margin-top: 2px; transform: scale(1.1); accent-color: var(--burgundy); }
        .check-item span { font-size: 0.78rem; font-weight: 600; line-height: 1.3; }

        /* REFINED CREAM & BURGUNDY TOOLTIP (Fixed Layout & Overlap) */
        .tip-target { cursor: help; position: relative; display: inline-block; transition: all 0.2s; z-index: 1; }
        .tip-target:hover { z-index: 999999 !important; }
        
        /* Ensure table cells don't clip tooltips */
        .cm-table th, .cm-table td { position: relative; }
        .cm-table th:hover, .cm-table td:hover { z-index: 100 !important; }

        .tip-target[data-tooltip]::before {
          content: attr(data-tooltip);
          position: absolute;
          top: calc(100% + 12px);
          left: 50%;
          transform: translateX(-50%) scale(0.9);
          padding: 8px 14px;
          background: #faf3e0;
          color: #652b32;
          font-size: 11px;
          font-weight: 800;
          border-radius: 6px;
          white-space: nowrap;
          visibility: hidden;
          opacity: 0;
          transition: all 0.2s cubic-bezier(0.18, 0.89, 0.32, 1.28);
          z-index: 999999 !important;
          box-shadow: 0 8px 25px rgba(101, 43, 50, 0.15);
          border: 1px solid rgba(101, 43, 50, 0.1);
          pointer-events: auto;
          line-height: 1;
          text-transform: none;
        }
        .tip-target[data-tooltip]::after {
          content: '';
          position: absolute;
          top: calc(100% + 4px);
          left: 50%;
          transform: translateX(-50%);
          border: 5px solid transparent;
          border-bottom-color: #faf3e0;
          visibility: hidden;
          opacity: 0;
          transition: all 0.2s ease;
          z-index: 999999 !important;
          pointer-events: none;
        }
        .tip-target.tip-left[data-tooltip]::before { left: 0; transform: scale(0.9); }
        .tip-target.tip-left[data-tooltip]::after { left: 20px; transform: translateX(0); }
        .tip-target:hover::before { visibility: visible; opacity: 1; transform: translateX(-50%) scale(1); }
        .tip-target:hover.tip-left::before { transform: scale(1); }
        .tip-target:hover::after { visibility: visible; opacity: 1; }

        /* Observation cell clamp */
        .observation-clip {
          max-width: 420px;
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
          display: inline-block;
          text-align: left;
        }

        /* Wrapper that owns the tooltip (separate from the clipped text) */
        .observation-wrap { display: inline-block; position: relative; }

        /* Match 'Serial Number' tooltip style for Observation */
        .observation-wrap.tip-left[data-tooltip]::before {
          top: auto;
          bottom: calc(100% - 2px);
          left: 0;
          transform: none;
          background: #faf3e0;
          color: #652b32;
          border: 1px solid rgba(101, 43, 50, 0.15);
          border-radius: 10px;
          font-weight: 800;
          white-space: normal;
          max-width: 420px;
          max-height: 140px;
          overflow-y: auto;
          word-wrap: break-word;
          line-height: 1.2;
          box-shadow: 0 8px 25px rgba(101, 43, 50, 0.12);
          padding: 10px 12px;
          z-index: 999999;
          contain: paint;
        }
        .observation-wrap.tip-left[data-tooltip]::after {
          : auto;
          bottom: 100%;
          left: 12px;
          transform: none;
          border: 6px solid transparent;
          border-top-color: #faf3e0;
          border-bottom-color: transparent;
        }

        .cm-obs-tooltip {
          position: fixed;
          background: #faf3e0;
          color: #652b32;
          border: 1px solid rgba(101, 43, 50, 0.15);
          border-radius: 10px;
          padding: 10px 12px;
          font-size: 12px;
          font-weight: 800;
          max-width: 480px;
          max-height: 200px;
          overflow-y: auto;
          z-index: 2147483000;
          box-shadow: 0 8px 25px rgba(101, 43, 50, 0.12);
          line-height: 1.2;
          pointer-events: auto;
        }
        /* ── NEW FILTER & ICON STYLES ── */
        .btn-icon { background: white; border: 1.5px solid var(--border); border-radius: 12px; padding: 0.6rem; color: #475569; cursor: pointer; transition: 0.2s; display: flex; align-items: center; justify-content: center; }
        .btn-icon:hover { border-color: var(--burgundy); color: var(--burgundy); background: var(--burgundy-light); }
        .btn-icon.active { background: var(--burgundy); color: white; border-color: var(--burgundy); }

        .cm-filter-card { background: white; border-radius: 16px; border: 1.5px solid var(--border); padding: 1.5rem; margin-bottom: 1rem; box-shadow: 0 4px 15px rgba(101,43,50,0.05); animation: slideDown 0.3s ease-out; }
        .filter-grid-v2 { display: flex; align-items: flex-end; gap: 1rem; flex-wrap: wrap; }
        .filter-field { flex: 1; min-width: 180px; display: flex; flex-direction: column; gap: 0.5rem; }
        .filter-reset-column { display: flex; align-items: flex-end; padding-bottom: 2px; }
        .filter-field label { font-size: 0.65rem; font-weight: 800; color: #a18084; text-transform: uppercase; letter-spacing: 0.05em; }
        .date-input-container { position: relative; width: 100%; }
        .cm-filter-date { width: 100%; box-sizing: border-box; background: white; border: 1.5px solid var(--border); border-radius: 12px; padding: 0.6rem 0.8rem; font-size: 0.8rem; font-weight: 700; color: var(--burgundy); outline: none; cursor: pointer; transition: 0.2s; }
        .cm-filter-date:hover { border-color: var(--burgundy); }
        .cm-filter-date::-webkit-calendar-picker-indicator { cursor: pointer; opacity: 0.6; }
        
        .btn-reset-filters { background: #fdfafb; border: 1.5px solid var(--burgundy); color: var(--burgundy); width: 38px; height: 38px; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-size: 1rem; font-weight: 800; cursor: pointer; transition: 0.2s; box-shadow: 0 2px 8px rgba(101,43,50,0.08); }
        .btn-reset-filters:hover { background: var(--burgundy); color: white; transform: rotate(90deg); }

        @keyframes slideDown { from { opacity: 0; transform: translateY(-10px); } to { opacity: 1; transform: translateY(0); } }
        @keyframes popIn { from { opacity: 0; transform: scale(0.95); } to { opacity: 1; transform: scale(1); } }

        /* EXPORT MODAL STYLES */
        .export-modal { background: white; width: 420px; border-radius: 24px; padding: 2rem; box-shadow: 0 20px 50px rgba(101,43,50,0.2); animation: popIn 0.3s cubic-bezier(0.34, 1.56, 0.64, 1); }
        .export-modal-header { text-align: center; margin-bottom: 2rem; }
        .export-icon-circle { width: 60px; height: 60px; background: #fdfafb; border: 2px solid var(--burgundy); color: var(--burgundy); border-radius: 50%; display: flex; align-items: center; justify-content: center; margin: 0 auto 1rem; }
        .export-modal-header h3 { color: var(--burgundy); font-size: 1.5rem; margin-bottom: 0.5rem; }
        .export-modal-header p { color: #888; font-size: 0.9rem; }
        
        .export-modal-body { margin-bottom: 2rem; }
        .input-with-label { display: flex; flex-direction: column; gap: 0.6rem; position: relative; }
        .input-with-label label { font-size: 0.7rem; font-weight: 800; color: #a18084; letter-spacing: 0.05em; }
        .input-with-label input { width: 100%; box-sizing: border-box; background: #fffcfd; border: 2px solid var(--border); border-radius: 12px; padding: 1rem; font-size: 1rem; color: var(--burgundy); font-weight: 600; outline: none; transition: 0.2s; padding-right: 3.5rem; }
        .input-with-label input:focus { border-color: var(--burgundy); box-shadow: 0 0 0 4px rgba(101,43,50,0.1); }
        .file-ext { position: absolute; right: 1rem; bottom: 0.9rem; color: #ccc; font-weight: 700; font-size: 0.9rem; }

        .export-modal-footer { display: flex; gap: 1rem; }
        .btn-modal-cancel { flex: 1; padding: 1rem; border-radius: 12px; border: none; background: #f8fafc; color: #64748b; font-weight: 700; cursor: pointer; transition: 0.2s; }
        .btn-modal-cancel:hover { background: #f1f5f9; color: #1e293b; }
        .btn-modal-export { flex: 2; padding: 1rem; border-radius: 12px; border: none; background: var(--burgundy); color: white; font-weight: 700; cursor: pointer; transition: 0.2s; }
        .btn-modal-export:hover { filter: brightness(1.1); transform: translateY(-2px); box-shadow: 0 4px 12px rgba(101,43,50,0.25); }

      `}</style>

      {showSettings && (
        <SettingsModal
          agents={currentUser?.location ? agents.filter(a => a.location === currentUser.location) : agents}
          supervisors={currentUser?.location ? supervisors.filter(s => s.location === currentUser.location) : supervisors}
          managers={currentUser?.location ? managers.filter(m => m.location === currentUser.location) : managers}
          onSave={async (a, s, m) => {
            try {
              let finalA = a; let finalS = s; let finalM = m;
              if (currentUser?.location) {
                  finalA = [...agents.filter(ag => ag.location !== currentUser.location), ...a];
                  finalS = [...supervisors.filter(su => su.location !== currentUser.location), ...s];
                  finalM = [...managers.filter(ma => ma.location !== currentUser.location), ...m];
              }
              const resp = await fetch(API.settings, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ agents: finalA, supervisors: finalS, managers: finalM }),
              });
              if (resp.ok) {
                const data = await fetch(API.settings, { cache: 'no-store' }).then(r => r.json());
                setAgents(data.agents || []);
                setSupervisors(data.supervisors || []);
                setManagers(data.managers || []);
                setShowSettings(false);
              } else {
                alert('Failed to save settings');
              }
            } catch (e) {
              alert('Error saving settings: ' + e.message);
            }
          }}
          onClose={() => setShowSettings(false)}
        />
      )}
      {
        scoringRowId && (
          <ScoringPanel
            scoringRowId={scoringRowId}
            rows={computedRows}
            updateParameterCheckbox={updateParameterCheckbox}
            onClose={() => setScoringRowId(null)}
          />
        )
      }
    </div>
  )
}
