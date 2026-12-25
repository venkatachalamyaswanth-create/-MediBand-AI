import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, NavLink, Navigate, Outlet, Route, Routes, useLocation, useNavigate, useOutletContext } from 'react-router-dom'
import {
  Activity, ActivitySquare, AlertCircle, ArrowDownRight, ArrowRight, ArrowUpRight, Bell, Building2,
  CalendarDays, Check, CheckCircle2, ChevronDown, ChevronRight, CircleHelp, ClipboardCheck, Clock3,
  Download, Eye, FileClock, FileText, GitBranch, HeartPulse, Home, LockKeyhole, LogOut, Menu,
  MoreHorizontal, Plus, QrCode, Search, Settings2, Shield, ShieldCheck, Sparkles, Stethoscope,
  Thermometer, Upload, UserRound, UserRoundSearch, Users, X, Droplets, Gauge, Pill, SlidersHorizontal,
} from 'lucide-react'
import { QRCodeSVG } from 'qrcode.react'
import {
  Area, CartesianGrid, ComposedChart, Line, ReferenceArea, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts'
import { api, apiOrDemo } from './lib/api'
import {
  demoAlerts, demoAudit, demoCapsule, demoPatient, demoPatients, demoReports, doctors,
  healthSeries, memoryEdges, memoryNodes,
} from './data/demo'

const roleLabels = { patient: 'Patient', doctor: 'Doctor', admin: 'Hospital admin' }
const roleEmails = { patient: 'patient@mediband.demo', doctor: 'doctor@mediband.demo', admin: 'admin@mediband.demo' }

function currentPatientId() {
  const role = localStorage.getItem('mediband_role')
  if (role === 'patient' && localStorage.getItem('mediband_user_id')) return localStorage.getItem('mediband_user_id')
  if (role === 'doctor' && localStorage.getItem('mediband_active_patient_id')) return localStorage.getItem('mediband_active_patient_id')
  return demoPatient.id
}
function currentPatientName() {
  const role = localStorage.getItem('mediband_role')
  if (role === 'patient' && localStorage.getItem('mediband_user_name')) return localStorage.getItem('mediband_user_name')
  if (role === 'doctor' && localStorage.getItem('mediband_active_patient_name')) return localStorage.getItem('mediband_active_patient_name')
  return demoPatient.name
}
function currentPatientEmail() {
  return localStorage.getItem('mediband_role') === 'patient' && localStorage.getItem('mediband_user_email') ? localStorage.getItem('mediband_user_email') : demoPatient.email
}
function currentPatientCode() {
  const role = localStorage.getItem('mediband_role')
  if (role === 'patient' && localStorage.getItem('mediband_patient_code')) return localStorage.getItem('mediband_patient_code')
  if (role === 'doctor' && localStorage.getItem('mediband_active_patient_code')) return localStorage.getItem('mediband_active_patient_code')
  return demoPatient.patientCode
}
function currentPatientBlood() {
  return localStorage.getItem('mediband_role') === 'patient' && localStorage.getItem('mediband_blood_type') ? localStorage.getItem('mediband_blood_type') : currentPatientId() === demoPatient.id ? demoPatient.bloodType : 'Not provided'
}
function setActiveDoctorPatient(patient) {
  if (!patient?.id) return
  localStorage.setItem('mediband_active_patient_id', patient.id)
  localStorage.setItem('mediband_active_patient_name', patient.name || demoPatient.name)
  localStorage.setItem('mediband_active_patient_code', patient.code || patient.patient_code || demoPatient.patientCode)
}

function App() {
  const [role, setRole] = useState(() => localStorage.getItem('mediband_role') || 'patient')
  const [apiOnline, setApiOnline] = useState(false)

  useEffect(() => {
    api.health().then(() => setApiOnline(true)).catch(() => setApiOnline(false))
  }, [])

  const changeRole = (nextRole) => {
    setRole(nextRole)
    localStorage.setItem('mediband_role', nextRole)
  }

  return (
    <Routes>
      <Route path="/login" element={<AuthPage mode="login" onRole={changeRole} />} />
      <Route path="/register" element={<AuthPage mode="register" onRole={changeRole} />} />
      <Route element={<WorkspaceLayout role={role} onRole={changeRole} apiOnline={apiOnline} />}>
        <Route index element={<DashboardPage role={role} />} />
        <Route path="profile" element={<ProfilePage />} />
        <Route path="trends" element={<TrendsPage />} />
        <Route path="memory" element={<MemoryPage />} />
        <Route path="reports" element={<ReportsPage role={role} />} />
        <Route path="capsule" element={<CapsulePage role={role} />} />
        <Route path="consent" element={<ConsentPage />} />
        <Route path="patients" element={<PatientsPage />} />
        <Route path="admin/users" element={<AdminUsersPage />} />
        <Route path="admin/audit" element={<AdminAuditPage />} />
        <Route path="admin/hospital" element={<HospitalPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  )
}

const navByRole = {
  patient: [
    { label: 'Overview', to: '/', icon: Home, end: true },
    { label: 'My profile', to: '/profile', icon: UserRound },
    { label: 'Health trends', to: '/trends', icon: Activity },
    { label: 'Medical memory', to: '/memory', icon: GitBranch },
    { label: 'Reports', to: '/reports', icon: FileText, badge: '2' },
    { label: 'Emergency capsule', to: '/capsule', icon: ShieldCheck },
    { label: 'Consent & access', to: '/consent', icon: LockKeyhole },
  ],
  doctor: [
    { label: 'Overview', to: '/', icon: Home, end: true },
    { label: 'Patient lookup', to: '/patients', icon: UserRoundSearch },
    { label: 'Health trends', to: '/trends', icon: Activity },
    { label: 'Medical memory', to: '/memory', icon: GitBranch },
    { label: 'Reports & review', to: '/reports', icon: FileText, badge: '2' },
    { label: 'Emergency capsule', to: '/capsule', icon: ShieldCheck },
  ],
  admin: [
    { label: 'Overview', to: '/', icon: Home, end: true },
    { label: 'People & roles', to: '/admin/users', icon: Users },
    { label: 'Audit trail', to: '/admin/audit', icon: FileClock },
    { label: 'Hospital settings', to: '/admin/hospital', icon: Building2 },
  ],
}

function WorkspaceLayout({ role, onRole, apiOnline }) {
  const location = useLocation()
  const navigate = useNavigate()
  const [qrOpen, setQrOpen] = useState(false)
  const [mobileNav, setMobileNav] = useState(false)
  const [noticeOpen, setNoticeOpen] = useState(false)
  const titleMap = {
    '/': role === 'patient' ? 'Overview' : role === 'doctor' ? 'Care workspace' : 'System overview',
    '/profile': 'My profile', '/trends': 'Health trends', '/memory': 'Medical memory', '/reports': role === 'doctor' ? 'Reports & review' : 'Reports',
    '/capsule': 'Emergency capsule', '/consent': 'Consent & access', '/patients': 'Patient lookup',
    '/admin/users': 'People & roles', '/admin/audit': 'Audit trail', '/admin/hospital': 'Hospital settings',
  }
  const pageTitle = titleMap[location.pathname] || 'MediBand AI'

  const signOut = () => {
    for (const key of ['mediband_token', 'mediband_user_id', 'mediband_user_name', 'mediband_user_email', 'mediband_patient_code', 'mediband_blood_type', 'mediband_active_patient_id', 'mediband_active_patient_name', 'mediband_active_patient_code']) localStorage.removeItem(key)
    onRole('patient')
    navigate('/login')
  }

  return (
    <div className="workspace-shell">
      {mobileNav && <button className="mobile-scrim" aria-label="Close menu" onClick={() => setMobileNav(false)} />}
      <aside className={`sidebar ${mobileNav ? 'sidebar-open' : ''}`}>
        <div className="brand-row">
          <div className="brand-mark"><HeartPulse size={21} strokeWidth={2.4} /></div>
          <div className="brand-wordmark">MediBand <span>AI</span><small>HEALTH INTELLIGENCE</small></div>
          <button className="icon-btn sidebar-close" aria-label="Close navigation" onClick={() => setMobileNav(false)}><X size={18} /></button>
        </div>
        <div className="workspace-switcher">
          <div className="workspace-avatar">N</div>
          <div className="workspace-switcher-copy"><strong>Northstar Care</strong><span>Personal workspace</span></div>
          <ChevronDown size={15} className="muted-icon" />
        </div>
        <div className="nav-caption">WORKSPACE</div>
        <nav className="side-nav" aria-label="Main navigation">
          {navByRole[role].map((item) => {
            const Icon = item.icon
            return (
              <NavLink key={item.to} to={item.to} end={item.end} onClick={() => setMobileNav(false)} className={({ isActive }) => `nav-link ${isActive ? 'nav-link-active' : ''}`}>
                <Icon size={18} strokeWidth={1.9} />
                <span>{item.label}</span>
                {item.badge && <span className="nav-count">{item.badge}</span>}
                {item.label === 'Emergency capsule' && <span className="nav-lock"><LockKeyhole size={12} /></span>}
              </NavLink>
            )
          })}
        </nav>
        <div className="sidebar-bottom">
          <div className="privacy-card">
            <div className="privacy-icon"><ShieldCheck size={17} /></div>
            <div><strong>Privacy by design</strong><p>Access follows patient consent and is recorded.</p></div>
            <ArrowUpRight size={14} className="privacy-arrow" />
          </div>
          <div className="side-user">
            <div className={`avatar ${role === 'doctor' ? 'avatar-purple' : role === 'admin' ? 'avatar-slate' : ''}`}>{role === 'patient' ? 'OC' : role === 'doctor' ? 'AP' : 'HA'}</div>
            <div className="side-user-info"><strong>{role === 'patient' ? currentPatientName() : role === 'doctor' ? 'Dr. Amina Patel' : 'Hospital admin'}</strong><span>{roleLabels[role]} · Demo</span></div>
            <button className="icon-btn side-more" aria-label="Sign out" onClick={signOut}><MoreHorizontal size={18} /></button>
          </div>
        </div>
      </aside>

      <main className="main-column">
        <header className="topbar">
          <button className="icon-btn mobile-menu" aria-label="Open menu" onClick={() => setMobileNav(true)}><Menu size={19} /></button>
          <div className="topbar-breadcrumb"><span>Northstar Care</span><ChevronRight size={14} /><strong>{pageTitle}</strong></div>
          <div className="topbar-actions">
            <div className={`connection-pill ${apiOnline ? 'connected' : ''}`} title={apiOnline ? 'FastAPI is connected' : 'Showing local synthetic demo data'}>
              <span className="connection-dot" />{apiOnline ? 'API connected' : 'Demo data'}
            </div>
            <label className="role-select-wrap"><span>View as</span><select aria-label="Demo role" value={role} onChange={(e) => onRole(e.target.value)}>
              <option value="patient">Patient</option><option value="doctor">Doctor</option><option value="admin">Hospital admin</option>
            </select><ChevronDown size={13} /></label>
            <button className={`icon-btn top-icon ${noticeOpen ? 'is-active' : ''}`} aria-label="Notifications" onClick={() => setNoticeOpen((v) => !v)}><Bell size={18} /><i /></button>
            <button className="top-avatar" aria-label="Show patient QR" onClick={() => setQrOpen(true)}>{role === 'patient' ? 'OC' : role === 'doctor' ? 'AP' : 'HA'}</button>
          </div>
          {noticeOpen && <div className="notification-popover"><div className="popover-title"><strong>Notifications</strong><span className="tiny-pill">2 new</span></div><p><span className="notification-dot amber-dot" />A health-change alert is awaiting review.</p><p><span className="notification-dot mint-dot" />Your access history was updated today.</p><button className="text-action" onClick={() => { setNoticeOpen(false); navigate(role === 'patient' ? '/trends' : '/reports') }}>Open review queue <ArrowRight size={14} /></button></div>}
        </header>
        <div className="page-wrap"><Outlet context={{ role, onOpenQR: () => setQrOpen(true) }} /></div>
        <footer className="app-footer"><span>© 2026 MediBand AI</span><span><span className="footer-dot" /> Synthetic demo data · Not for clinical decision-making</span><button onClick={() => navigate('/login')}><LogOut size={13} /> Sign out</button></footer>
      </main>
      {qrOpen && <QrModal onClose={() => setQrOpen(false)} />}
    </div>
  )
}

function PageHeader({ eyebrow, title, description, action, className = '' }) {
  return <div className={`page-header ${className}`}><div><div className="eyebrow"><span className="eyebrow-dot" />{eyebrow}</div><h1>{title}</h1><p>{description}</p></div>{action && <div className="page-header-action">{action}</div>}</div>
}

function Badge({ tone = 'gray', children, dot = false }) {
  return <span className={`badge badge-${tone}`}>{dot && <i />}{children}</span>
}

function mapApiReport(row) {
  const statusMap = { reviewed: ['Reviewed', 'green'], needs_review: ['Needs review', 'amber'], processed: ['Processed', 'blue'], processing: ['Processing', 'blue'] }
  const [status, statusTone] = statusMap[(row.status || '').toLowerCase()] || ['Processed', 'blue']
  const dateValue = row.date ? new Date(row.date) : new Date()
  const flags = (row.flags || []).map((flag) => ({ title: (flag.type || 'Review prompt').replace(/_/g, ' '), detail: flag.message || 'Verify against the original report.', tone: flag.severity === 'info' ? 'blue' : 'amber' }))
  const extracted = row.extracted_text || 'No text was extracted; review the original source document.'
  const method = row.entities?.extraction_method
  return {
    id: row.id, title: row.title, category: row.category || 'Report', date: Number.isNaN(dateValue.getTime()) ? 'Recent' : dateValue.toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' }),
    source: row.source || 'Patient upload', status, statusTone, confidence: row.entities?.text_extraction_complete ? (method === 'pdf_text' ? 'High text extraction' : 'Medium text extraction') : 'Low text extraction',
    extracted, flags, sourceExcerpt: extracted.slice(0, 1200), mimeType: row.mime_type, serverDocument: Boolean(row.original_filename), originalFilename: row.original_filename,
  }
}

function DashboardPage({ role }) {
  if (role === 'doctor') return <DoctorDashboard />
  if (role === 'admin') return <AdminDashboard />
  return <PatientDashboard />
}

function PatientDashboard() {
  const { onOpenQR } = useOutletContextSafe()
  const { series, summary, isDemoData } = useHealthData()
  const [range, setRange] = useState('30D')
  const [lastReports, setLastReports] = useState(() => localStorage.getItem('mediband_token') ? [] : demoReports)
  useEffect(() => {
    if (!localStorage.getItem('mediband_token')) return undefined
    let active = true
    apiOrDemo(() => api.getReports(currentPatientId()), []).then((rows) => {
      if (active && Array.isArray(rows)) setLastReports(rows.map(mapApiReport).slice(0, 3))
    })
    return () => { active = false }
  }, [])
  const rangeData = range === '7D' ? series.slice(-7) : range === '90D' ? series : series.slice(-30)
  const latest = series[series.length - 1]
  const alertItems = summary ? summaryAlertsToUi(summary) : isDemoData ? demoAlerts : []
  const bloodPressure = latest ? `${latest.systolic}/${latest.diastolic}` : '—'
  return <>
    <PageHeader
      eyebrow="PATIENT OVERVIEW · WEDNESDAY, DECEMBER 16"
      title={<>Your health, <em>in context.</em></>}
      description="A clear view of the information you’ve chosen to keep in one place."
      action={<><button className="btn btn-secondary" onClick={onOpenQR}><QrCode size={16} /> Patient QR</button><Link className="btn btn-primary" to="/trends">View trends <ArrowUpRight size={16} /></Link></>}
    />
    <div className="welcome-strip">
      <div className="welcome-icon"><Sparkles size={18} /></div>
      <div><strong>Good morning, {currentPatientName().split(' ')[0]}</strong><span>{lastReports.length ? `Your profile was last updated Dec 14. ${lastReports.length} report${lastReports.length === 1 ? '' : 's'} available in your medical memory.` : 'Your profile is ready. Add a report or keep your care essentials up to date.'}</span></div>
      {lastReports.length > 0 && <Link to="/reports" className="welcome-link">Review reports <ArrowRight size={15} /></Link>}
    </div>
    <div className="metric-grid">
      <MetricCard icon={HeartPulse} label="Heart rate" value={latest ? `${latest.heartRate}` : '—'} unit="bpm" caption={latest ? 'Personal baseline 68–78' : 'No readings stored yet'} tone="mint" change={latest ? '+2 bpm' : 'Awaiting sample'} />
      <MetricCard icon={ActivitySquare} label="Blood pressure" value={bloodPressure} unit="mmHg" caption={latest ? 'Recent personal average' : 'No readings stored yet'} tone="blue" change={latest ? 'Stable' : 'Awaiting sample'} />
      <MetricCard icon={Droplets} label="Oxygen saturation" value={latest ? `${latest.spo2}` : '—'} unit="%" caption={latest ? 'Recent personal average' : 'No readings stored yet'} tone="lavender" change={latest ? 'No notable change' : 'Awaiting sample'} />
      <MetricCard icon={Thermometer} label="Temperature" value={latest ? `${Number(latest.temperature).toFixed(1)}` : '—'} unit="°C" caption={latest ? 'Recent personal average' : 'No readings stored yet'} tone="peach" change={latest ? '−0.1 °C' : 'Awaiting sample'} />
    </div>
    <div className="dashboard-grid dashboard-grid-main">
      <section className="panel chart-panel">
        <div className="panel-heading"><div><div className="section-kicker">{isDemoData ? 'SIMULATED WEARABLE STREAM' : 'RECORDED HEALTH READINGS'}</div><h2>Health readings</h2><p>Compare recent readings with your personal baseline.</p></div><RangeTabs value={range} onChange={setRange} /></div>
        {rangeData.length ? <ChartBlock data={rangeData} metric="heartRate" compact /> : <div className="empty-chart-state"><Activity size={21} /><strong>No reading history yet</strong><span>New samples will appear here when a data source is connected.</span></div>}
        <div className="chart-footer"><span><i className="legend-dot legend-teal" />Heart rate</span><span><i className="legend-band" />Personal baseline band</span><span className="chart-source">{isDemoData ? 'Synthetic demo · 30 days' : `${series.length} daily points`}</span></div>
      </section>
      <section className="panel alert-panel">
        <div className="panel-heading"><div><div className="section-kicker">REVIEW QUEUE</div><h2>Needs a closer look</h2></div><span className="alert-count">{alertItems.length}</span></div>
        <div className="alert-list">
          {alertItems.length ? alertItems.slice(0, 3).map((alert) => <AlertRow key={alert.id} alert={alert} />) : <div className="empty-alert-state"><CheckCircle2 size={17} /><span>No health-change prompts are available right now.<small>Statistical prompts are informational, not diagnoses.</small></span></div>}
        </div>
        <Link to="/trends" className="panel-link">View all health changes <ArrowRight size={15} /></Link>
      </section>
    </div>
    <div className="dashboard-grid dashboard-grid-bottom">
      <section className="panel records-panel">
        <div className="panel-heading"><div><div className="section-kicker">MEDICAL MEMORY</div><h2>Recent records</h2></div><Link to="/reports" className="text-action">All records <ArrowRight size={14} /></Link></div>
        <div className="record-list">
          {lastReports.length ? lastReports.map((report) => <Link key={report.id} to="/reports" className="record-row"><div className="record-file-icon"><FileText size={17} /></div><div className="record-info"><strong>{report.title}</strong><span>{report.source} · {report.date}</span></div><Badge tone={report.statusTone}>{report.status}</Badge><ChevronRight size={16} className="record-chevron" /></Link>) : <div className="empty-records">No reports in this profile yet. <Link to="/reports">Upload a report <ArrowRight size={13} /></Link></div>}
        </div>
      </section>
      <section className="panel profile-panel">
        <div className="panel-heading"><div><div className="section-kicker">YOUR PROFILE</div><h2>Care essentials</h2></div><Link to="/consent" className="icon-btn small-icon" aria-label="Manage access"><Settings2 size={17} /></Link></div>
        <div className="profile-lines">
          <div><span>Patient ID</span><strong>{currentPatientCode()}</strong></div>
          <div><span>Blood type</span><strong>{currentPatientBlood()} <small>· self-reported</small></strong></div>
          <div><span>Care team</span><strong>{currentPatientId() === demoPatient.id ? 'Dr. Amina Patel' : 'Not connected'}</strong></div>
          <div><span>Emergency capsule</span><strong className="text-mint"><LockKeyhole size={13} /> Protected</strong></div>
        </div>
        <Link to="/profile" className="subtle-action">Edit personal profile <ArrowUpRight size={14} /></Link>
        <Link to="/capsule" className="subtle-action">Review emergency details <ArrowUpRight size={14} /></Link>
      </section>
    </div>
    <div className="demo-disclaimer"><Shield size={15} /><span>{isDemoData ? 'All readings and records shown are synthetic samples for product demonstration. They are not real measurements and cannot diagnose a condition.' : 'Readings marked simulated are artificial samples; other records may still be unverified. Statistical prompts are not diagnoses.'}</span></div>
  </>
}

function ProfilePage() {
  const { role } = useOutletContextSafe()
  const [form, setForm] = useState(() => currentPatientId() === demoPatient.id ? {
    name: demoPatient.name, email: demoPatient.email, dateOfBirth: demoPatient.dateOfBirth, bloodType: demoPatient.bloodType,
    contactName: demoPatient.emergencyContact.name, contactRelation: demoPatient.emergencyContact.relation, contactPhone: demoPatient.emergencyContact.phone,
    allergies: demoPatient.allergies.join('\n'), medications: demoPatient.medications.join('\n'), conditions: demoPatient.conditions.join('\n'),
  } : { name: currentPatientName() === demoPatient.name ? '' : currentPatientName(), email: currentPatientEmail() === demoPatient.email ? '' : currentPatientEmail(), dateOfBirth: '', bloodType: '', contactName: '', contactRelation: '', contactPhone: '', allergies: '', medications: '', conditions: '' })
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')
  useEffect(() => {
    if (!localStorage.getItem('mediband_token')) return undefined
    let active = true
    apiOrDemo(() => api.getPatient(currentPatientId()), null).then((profile) => {
      if (!active || !profile?.id) return
      if (profile.name) localStorage.setItem('mediband_user_name', profile.name)
      if (profile.email) localStorage.setItem('mediband_user_email', profile.email)
      if (profile.patient_code) localStorage.setItem('mediband_patient_code', profile.patient_code)
      if (profile.blood_type) localStorage.setItem('mediband_blood_type', profile.blood_type)
      setForm({
        name: profile.name || currentPatientName(), email: profile.email || currentPatientEmail(),
        dateOfBirth: profile.date_of_birth || '', bloodType: profile.blood_type || '',
        contactName: profile.emergency_contact?.name || '', contactRelation: profile.emergency_contact?.relation || '', contactPhone: profile.emergency_contact?.phone || '',
        allergies: (profile.allergies || []).join('\n'), medications: (profile.medications || []).join('\n'), conditions: (profile.conditions || []).join('\n'),
      })
    })
    return () => { active = false }
  }, [])
  const update = (key) => (event) => setForm((current) => ({ ...current, [key]: event.target.value }))
  const lines = (value) => value.split(/[\n,]+/).map((item) => item.trim()).filter(Boolean)
  const save = async (event) => {
    event.preventDefault(); setSaving(true)
    const payload = {
      name: form.name,
      email: form.email,
      date_of_birth: form.dateOfBirth || null,
      blood_type: form.bloodType || null,
      emergency_contact: { name: form.contactName, relation: form.contactRelation, phone: form.contactPhone },
      allergies: lines(form.allergies), medications: lines(form.medications), conditions: lines(form.conditions),
    }
    if (localStorage.getItem('mediband_token')) {
      try {
        await api.updatePatientProfile(payload)
      } catch (error) {
        setSaving(false)
        setMessage(error?.response?.data?.detail || 'Could not save this profile update. Please try again.')
        window.setTimeout(() => setMessage(''), 3500)
        return
      }
    }
    localStorage.setItem('mediband_user_name', form.name)
    localStorage.setItem('mediband_user_email', form.email)
    if (form.bloodType) localStorage.setItem('mediband_blood_type', form.bloodType)
    else localStorage.removeItem('mediband_blood_type')
    setSaving(false); setMessage('Profile changes saved in this demo session.')
    window.setTimeout(() => setMessage(''), 3200)
  }
  if (role && role !== 'patient') return <div className="empty-state panel"><UserRound size={25} /><h3>Patient profile settings</h3><p>Switch to the patient demo role to manage this profile.</p></div>
  return <>
    <PageHeader eyebrow="PATIENT PROFILE · PRIVATE TO YOU" title={<>Your details, <em>kept in your control.</em></>} description="Update the information connected to your medical memory and emergency capsule." action={<Badge tone="green" dot>PATIENT CONTROLLED</Badge>} />
    <div className="profile-layout"><form className="panel profile-edit-panel" onSubmit={save}><div className="panel-heading"><div><div className="section-kicker">PERSONAL INFORMATION</div><h2>Profile details</h2><p>Keep the basics accurate. Changes are recorded in your access history.</p></div><span className="avatar">OC</span></div>
      <div className="profile-identification"><div><span>Patient ID</span><strong>{currentPatientCode()}</strong></div><div><span>Profile type</span><strong>Patient-controlled</strong></div><div><span>Access setting</span><strong>Consent required</strong></div></div>
      <div className="profile-form-grid"><label className="field-label">Full name<input required maxLength="180" value={form.name} onChange={update('name')} /></label><label className="field-label">Email address<input required type="email" value={form.email} onChange={update('email')} /></label></div>
      <div className="profile-form-grid"><label className="field-label">Date of birth<input type="date" value={form.dateOfBirth} onChange={update('dateOfBirth')} /></label><label className="field-label">Blood type<select value={form.bloodType} onChange={update('bloodType')}><option value="">Not provided</option><option>O+</option><option>O−</option><option>A+</option><option>A−</option><option>B+</option><option>B−</option><option>AB+</option><option>AB−</option><option>Unknown</option></select></label></div>
      <div className="form-section-title"><UserRound size={15} /><span>Emergency contact</span><small>Used in your emergency summary</small></div><div className="profile-form-grid profile-form-grid-three"><label className="field-label">Contact name<input value={form.contactName} onChange={update('contactName')} /></label><label className="field-label">Relationship<input value={form.contactRelation} onChange={update('contactRelation')} /></label><label className="field-label">Phone number<input value={form.contactPhone} onChange={update('contactPhone')} /></label></div>
      <div className="form-section-title"><HeartPulse size={15} /><span>Health context</span><small>Use one item per line; confirm with your care team</small></div><div className="profile-form-grid profile-form-grid-text"><label className="field-label">Reported allergies<textarea rows="3" value={form.allergies} onChange={update('allergies')} /></label><label className="field-label">Current medicines / prescriptions<textarea rows="3" value={form.medications} onChange={update('medications')} /></label><label className="field-label">Conditions in your history<textarea rows="3" value={form.conditions} onChange={update('conditions')} /></label></div>
      <div className="profile-save-row"><span><ShieldCheck size={14} /> Patient-editable · Access is audited</span><button className="btn btn-primary" type="submit" disabled={saving}>{saving ? 'Saving…' : <><Check size={15} /> Save profile</>}</button></div>
    </form><aside className="profile-side-stack"><section className="panel prescription-panel"><div className="panel-heading"><div><div className="section-kicker">MEDICINE MEMORY</div><h2>Current list</h2></div><Pill size={17} className="muted-icon" /></div><p className="profile-side-copy">This is a patient-maintained list, not a verified prescription or dosing instruction.</p>{lines(form.medications).map((item, index) => <div className="prescription-row" key={`${item}-${index}`}><span className="prescription-icon"><Pill size={15} /></span><span><strong>{item.split('·')[0].trim()}</strong><small>{item.includes('·') ? item.split('·').slice(1).join('·').trim() : 'Details not entered'}</small></span><Badge tone="blue">Patient list</Badge></div>)}{lines(form.medications).length === 0 && <p className="empty-medications">No medicine items entered.</p>}<Link to="/capsule" className="panel-link">View emergency summary <ArrowRight size={14} /></Link></section><section className="profile-security-card"><div className="security-card-icon"><LockKeyhole size={16} /></div><div><strong>Keep sensitive details current</strong><p>Only add information you want included in your medical memory. Confirm uncertain details with a clinician.</p><Link to="/consent">Manage who can view <ArrowRight size={13} /></Link></div></section></aside></div>
    <div className="demo-disclaimer"><Shield size={15} /><span>Profile values are synthetic. This prototype does not verify diagnoses, allergies or prescriptions against a clinician or pharmacy record.</span></div>
    {message && <div className="toast"><CheckCircle2 size={16} />{message}<button onClick={() => setMessage('')} aria-label="Dismiss"><X size={14} /></button></div>}
  </>
}

function useOutletContextSafe() {
  try { return useOutletContext() } catch { return {} }
}

function readingsToSeries(readings) {
  const grouped = new Map()
  const keyMap = { heart_rate: 'heartRate', systolic_bp: 'systolic', diastolic_bp: 'diastolic', spo2: 'spo2', temperature: 'temperature' }
  for (const item of readings || []) {
    const date = new Date(item.recorded_at)
    if (Number.isNaN(date.getTime())) continue
    const dayKey = date.toISOString().slice(0, 10)
    if (!grouped.has(dayKey)) grouped.set(dayKey, { label: new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' }).format(date), date: item.recorded_at })
    const key = keyMap[item.metric]
    if (key) grouped.get(dayKey)[key] = Number(item.value)
  }
  return [...grouped.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([, row]) => row)
}

function useHealthData() {
  const hasToken = Boolean(localStorage.getItem('mediband_token'))
  const [series, setSeries] = useState(hasToken ? [] : healthSeries)
  const [summary, setSummary] = useState(null)
  const [loading, setLoading] = useState(hasToken)
  const [isDemoData, setIsDemoData] = useState(!hasToken)
  useEffect(() => {
    if (!hasToken) return undefined
    let active = true
    Promise.all([
      apiOrDemo(() => api.getReadings(currentPatientId(), 90), []),
      apiOrDemo(() => api.getSummary(currentPatientId()), null),
    ]).then(([readings, result]) => {
      const mapped = readingsToSeries(readings)
      if (active) {
        setSeries(mapped)
        setIsDemoData(Boolean(readings?.length) && readings.every((reading) => reading.is_simulated))
        setSummary(result || null)
        setLoading(false)
      }
    })
    return () => { active = false }
  }, [])
  return { series, summary, loading, isDemoData }
}

function summaryAlertsToUi(summary) {
  return (summary?.alerts || []).map((item) => {
    const date = new Date(item.recorded_at)
    return { id: item.id, readingId: item.reading_id, title: `${item.label} outside personal baseline`, description: `${item.value} ${item.unit} · ${item.explanation}`, time: Number.isNaN(date.getTime()) ? 'Recent' : date.toLocaleString('en-US', { month: 'short', day: '2-digit', hour: 'numeric', minute: '2-digit' }), status: 'Needs review', tone: 'amber' }
  })
}

function MetricCard({ icon: Icon, label, value, unit, caption, tone, change }) {
  return <div className="metric-card"><div className="metric-top"><span className={`metric-icon metric-${tone}`}><Icon size={17} /></span><span className="metric-label">{label}</span><button className="icon-btn metric-more" aria-label={`${label} details`}><MoreHorizontal size={18} /></button></div><div className="metric-value">{value}<small>{unit}</small></div><div className="metric-bottom"><span>{caption}</span><span className="metric-change">{change}</span></div></div>
}

const metricOptions = {
  heartRate: { label: 'Heart rate', unit: 'bpm', color: '#198d7d', low: 68, high: 78, labelLow: '68', labelHigh: '78' },
  bloodPressure: { label: 'Blood pressure', unit: 'mmHg', color: '#4d81d5', low: 114, high: 122, labelLow: '114/73', labelHigh: '122/79' },
  spo2: { label: 'Oxygen saturation', unit: '%', color: '#8773c8', low: 97, high: 99, labelLow: '97', labelHigh: '99' },
  temperature: { label: 'Temperature', unit: '°C', color: '#d98a61', low: 36.4, high: 36.8, labelLow: '36.4', labelHigh: '36.8' },
}

function ChartBlock({ data, metric = 'heartRate', compact = false }) {
  const meta = metricOptions[metric] || metricOptions.heartRate
  const isBp = metric === 'bloodPressure'
  const chartData = data.map((item) => ({ ...item, rangeMin: meta.low, rangeMax: meta.high }))
  return <div className={`chart-wrap ${compact ? 'chart-compact' : ''}`}>
    <ResponsiveContainer width="100%" height={compact ? 250 : 315}>
      <ComposedChart data={chartData} margin={{ top: 10, right: 12, left: -14, bottom: 0 }}>
        <defs><linearGradient id="readingFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={meta.color} stopOpacity={0.18} /><stop offset="100%" stopColor={meta.color} stopOpacity={0.015} /></linearGradient></defs>
        <CartesianGrid stroke="#edf1ef" vertical={false} strokeDasharray="3 5" />
        <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fill: '#95a2a5', fontSize: 11 }} interval={Math.max(0, Math.ceil(data.length / 7) - 1)} dy={11} />
        <YAxis axisLine={false} tickLine={false} tick={{ fill: '#95a2a5', fontSize: 11 }} width={45} domain={isBp ? [60, 140] : ['auto', 'auto']} tickFormatter={(v) => Number.isInteger(v) ? v : v.toFixed(1)} />
        {!isBp && <ReferenceArea y1={meta.low} y2={meta.high} fill={meta.color} fillOpacity={0.06} strokeOpacity={0} />}
        {isBp ? <>
          <Line type="monotone" dataKey="systolic" name="Systolic" stroke={meta.color} strokeWidth={2.5} dot={false} activeDot={{ r: 4 }} />
          <Line type="monotone" dataKey="diastolic" name="Diastolic" stroke="#9fb9e6" strokeWidth={2} dot={false} activeDot={{ r: 4 }} />
        </> : <Area type="monotone" dataKey={metric} name={meta.label} stroke={meta.color} strokeWidth={2.4} fill="url(#readingFill)" activeDot={{ r: 4, strokeWidth: 2, fill: '#fff' }} dot={false} />}
        <Tooltip contentStyle={{ border: '1px solid #e5ebe8', borderRadius: 12, boxShadow: '0 12px 32px rgba(16,42,48,.10)', fontSize: 12 }} labelStyle={{ color: '#71828a', marginBottom: 4 }} formatter={(value, name) => [isBp ? `${value} mmHg` : `${value} ${meta.unit}`, name]} />
      </ComposedChart>
    </ResponsiveContainer>
  </div>
}

function RangeTabs({ value, onChange }) {
  return <div className="range-tabs" role="group" aria-label="Chart date range">{['7D', '30D', '90D'].map((r) => <button key={r} onClick={() => onChange(r)} className={value === r ? 'selected' : ''}>{r}</button>)}</div>
}

function AlertRow({ alert, onReview }) {
  const [reviewed, setReviewed] = useState(alert.status === 'Acknowledged' || alert.status === 'Reviewed')
  const handleReview = () => {
    const next = !reviewed
    setReviewed(next)
    onReview?.(alert, next)
  }
  return <div className="alert-row"><span className={`alert-symbol ${alert.tone}`}><AlertCircle size={16} /></span><div className="alert-copy"><strong>{alert.title}</strong><p>{alert.description}</p><span className="alert-time"><Clock3 size={12} />{alert.time}</span></div><button className={`review-button ${reviewed ? 'reviewed' : ''}`} onClick={handleReview}>{reviewed ? <><Check size={13} /> Reviewed</> : 'Review'}</button></div>
}

function DoctorDashboard() {
  const { summary } = useHealthData()
  const [queue, setQueue] = useState(() => localStorage.getItem('mediband_token') ? [] : demoAlerts)
  useEffect(() => {
    if (!summary) return
    setQueue(summaryAlertsToUi(summary).slice(0, 5))
  }, [summary])
  const handleAlertReview = async (alert, reviewed) => {
    setQueue((items) => items.map((item) => item.id === alert.id ? { ...item, status: reviewed ? 'Reviewed' : 'Needs review' } : item))
    if (alert.readingId && localStorage.getItem('mediband_token')) await apiOrDemo(() => api.reviewHealthAlert(currentPatientId(), alert.readingId, { review_status: reviewed ? 'reviewed' : 'follow_up', note: '' }), null)
  }
  const activeCount = queue.filter((item) => item.status !== 'Reviewed').length
  return <>
    <PageHeader eyebrow="CLINICIAN WORKSPACE · NORTHSTAR CARE" title={<>Care, with the <em>full picture.</em></>} description="Review patient-authorized medical history, report signals and synthetic health changes." action={<Link to="/patients" className="btn btn-primary"><UserRoundSearch size={16} /> Find a patient</Link>} />
    <div className="doctor-welcome"><div className="welcome-icon doctor-icon"><Stethoscope size={19} /></div><div><strong>Good morning, Dr. Patel</strong><span>You’re viewing an authorized demo workspace. Patient access is consent-controlled and audited.</span></div><Badge tone="green" dot>Consent checks on</Badge></div>
    <div className="metric-grid doctor-stats">
      <MetricCard icon={Users} label="Authorized patients" value="24" unit="" caption="Across your care team" tone="mint" change="+2 this month" />
      <MetricCard icon={ClipboardCheck} label="Review queue" value={`${activeCount}`} unit="items" caption="Across 3 patient records" tone="peach" change="2 new" />
      <MetricCard icon={FileText} label="Reports processed" value="18" unit="this week" caption="OCR + text extraction" tone="blue" change="+12%" />
      <MetricCard icon={ShieldCheck} label="Access events" value="100%" unit="logged" caption="Audit coverage in demo" tone="lavender" change="All clear" />
    </div>
    <div className="dashboard-grid dashboard-grid-main doctor-main-grid">
      <section className="panel patient-list-panel"><div className="panel-heading"><div><div className="section-kicker">PATIENTS WITH ACTIVE CONSENT</div><h2>Recently viewed</h2></div><Link to="/patients" className="text-action">Patient directory <ArrowRight size={14} /></Link></div>
        <div className="table-scroll"><table className="data-table"><thead><tr><th>Patient</th><th>Last seen</th><th>Review focus</th><th></th></tr></thead><tbody>{demoPatients.filter((p) => p.consent === 'Active').slice(0, 3).map((p) => <tr key={p.id}><td><div className="person-cell"><span className="avatar avatar-small">{p.initials}</span><span><strong>{p.name}</strong><small>{p.code} · {p.age} yrs</small></span></div></td><td>{p.lastSeen}</td><td><Badge tone={p.focus.includes('No new') ? 'green' : 'amber'}>{p.focus}</Badge></td><td><Link to="/memory" className="table-arrow" aria-label={`Open ${p.name}`} onClick={() => setActiveDoctorPatient(p)}><ArrowUpRight size={16} /></Link></td></tr>)}</tbody></table></div>
      </section>
      <section className="panel review-panel"><div className="panel-heading"><div><div className="section-kicker">CLINICAL REVIEW PROMPTS</div><h2>Open items</h2></div><span className="alert-count">{activeCount}</span></div><div className="alert-list doctor-alerts">{queue.length ? queue.slice(0, 2).map((item) => <AlertRow key={item.id} alert={item} onReview={handleAlertReview} />) : <div className="empty-alert-state"><CheckCircle2 size={17} /><span>No review prompts are available right now.<small>When present, alerts remain clinician-review prompts.</small></span></div>}</div><Link to="/reports" className="panel-link">Open review queue <ArrowRight size={15} /></Link></section>
    </div>
    <div className="demo-disclaimer"><Shield size={15} /><span>AI-generated summaries and alert signals are prompts for clinician review, not diagnoses or treatment recommendations. Sample values and patients are synthetic.</span></div>
  </>
}

function AdminDashboard() {
  return <>
    <PageHeader eyebrow="HOSPITAL ADMINISTRATION · NORTHSTAR CARE" title={<>A safer view of <em>system activity.</em></>} description="Manage users, permissions and the audit trail for this hospital workspace." action={<Link to="/admin/users" className="btn btn-primary"><Users size={16} /> Manage users</Link>} />
    <div className="admin-welcome"><div className="admin-welcome-mark"><Building2 size={20} /></div><div><strong>Northstar Care network</strong><span>Demo tenant · Settings and events shown are synthetic.</span></div><Badge tone="blue">ADMIN VIEW</Badge></div>
    <div className="metric-grid admin-stats">
      <MetricCard icon={Users} label="Registered users" value="1,284" unit="" caption="Patients and care teams" tone="mint" change="+4.8%" />
      <MetricCard icon={Stethoscope} label="Active clinicians" value="86" unit="" caption="Across 6 departments" tone="blue" change="+3 this week" />
      <MetricCard icon={ShieldCheck} label="Consent grants" value="912" unit="active" caption="Patient-controlled access" tone="lavender" change="71% of profiles" />
      <MetricCard icon={FileClock} label="Audit events" value="6,429" unit="this month" caption="All roles · monitored" tone="peach" change="View trail" />
    </div>
    <div className="dashboard-grid dashboard-grid-bottom">
      <section className="panel records-panel"><div className="panel-heading"><div><div className="section-kicker">RECENT ACTIVITY</div><h2>Latest audit events</h2></div><Link to="/admin/audit" className="text-action">Full audit trail <ArrowRight size={14} /></Link></div><AuditTable rows={demoAudit.slice(0, 4)} /></section>
      <section className="panel profile-panel"><div className="panel-heading"><div><div className="section-kicker">TENANT CONFIGURATION</div><h2>Workspace health</h2></div><Badge tone="green" dot>Operational</Badge></div><div className="system-checks"><div><span className="system-check-icon"><Check size={13} /></span><span><strong>Consent service</strong><small>Responding normally</small></span><b>Active</b></div><div><span className="system-check-icon"><Check size={13} /></span><span><strong>Audit log pipeline</strong><small>Last event 2 min ago</small></span><b>Active</b></div><div><span className="system-check-icon"><Check size={13} /></span><span><strong>Document intake</strong><small>OCR service configured</small></span><b>Active</b></div></div><Link to="/admin/hospital" className="subtle-action">Review hospital settings <ArrowUpRight size={14} /></Link></section>
    </div>
    <div className="demo-disclaimer"><Shield size={15} /><span>Admin counts, audit events and system statuses are illustrative synthetic data for this prototype.</span></div>
  </>
}

function TrendsPage() {
  const { series, summary, isDemoData } = useHealthData()
  const [metric, setMetric] = useState('heartRate')
  const [range, setRange] = useState('30D')
  const data = range === '7D' ? series.slice(-7) : range === '90D' ? series : series.slice(-30)
  const latest = series[series.length - 1]
  const meta = metricOptions[metric]
  const alertPoint = data.find((row) => row.heartRate > 95)
  const apiAlert = summary?.alerts?.find((item) => item.metric === (metric === 'heartRate' ? 'heart_rate' : metric === 'bloodPressure' ? 'systolic_bp' : metric)) || summary?.alerts?.[0]
  const hrBaseline = summary?.metrics?.find((item) => item.metric === 'heart_rate')?.personal_baseline
  const hrRange = hrBaseline ? `${hrBaseline.lower}–${hrBaseline.upper}` : '68–78'
  return <>
    <PageHeader eyebrow="HEALTH CHANGE DETECTOR" title={<>Patterns, made <em>easier to see.</em></>} description="Review readings against an individual rolling baseline. Alerts explain what changed; they do not diagnose." action={<Badge tone={isDemoData ? 'blue' : 'green'} dot>{isDemoData ? 'SIMULATED STREAM' : 'RECORDED READINGS'}</Badge>} />
    <div className="metric-grid trends-metrics">
      <button className={`metric-card metric-card-click ${metric === 'heartRate' ? 'metric-selected' : ''}`} onClick={() => setMetric('heartRate')}><div className="metric-top"><span className="metric-icon metric-mint"><HeartPulse size={17} /></span><span className="metric-label">Heart rate</span><span className="metric-current-dot" /></div><div className="metric-value">{latest?.heartRate ?? '—'}<small>bpm</small></div><div className="metric-bottom"><span>{latest ? `Baseline band · ${hrRange} bpm` : 'No readings stored yet'}</span><span className="metric-change">{latest ? '+2 today' : 'Awaiting samples'}</span></div></button>
      <button className={`metric-card metric-card-click ${metric === 'bloodPressure' ? 'metric-selected' : ''}`} onClick={() => setMetric('bloodPressure')}><div className="metric-top"><span className="metric-icon metric-blue"><ActivitySquare size={17} /></span><span className="metric-label">Blood pressure</span><span className="metric-current-dot dot-blue" /></div><div className="metric-value">{latest ? `${latest.systolic}/${latest.diastolic}` : '—'}<small>mmHg</small></div><div className="metric-bottom"><span>{latest ? 'Recent personal average' : 'No readings stored yet'}</span><span className="metric-change">{latest ? 'Stable' : 'Awaiting samples'}</span></div></button>
      <button className={`metric-card metric-card-click ${metric === 'spo2' ? 'metric-selected' : ''}`} onClick={() => setMetric('spo2')}><div className="metric-top"><span className="metric-icon metric-lavender"><Droplets size={17} /></span><span className="metric-label">Oxygen saturation</span><span className="metric-current-dot dot-lavender" /></div><div className="metric-value">{latest?.spo2 ?? '—'}<small>%</small></div><div className="metric-bottom"><span>{latest ? 'Personal baseline range' : 'No readings stored yet'}</span><span className="metric-change">{latest ? 'No notable change' : 'Awaiting samples'}</span></div></button>
      <button className={`metric-card metric-card-click ${metric === 'temperature' ? 'metric-selected' : ''}`} onClick={() => setMetric('temperature')}><div className="metric-top"><span className="metric-icon metric-peach"><Thermometer size={17} /></span><span className="metric-label">Temperature</span><span className="metric-current-dot dot-peach" /></div><div className="metric-value">{latest ? Number(latest.temperature).toFixed(1) : '—'}<small>°C</small></div><div className="metric-bottom"><span>{latest ? 'Personal baseline range' : 'No readings stored yet'}</span><span className="metric-change">{latest ? '−0.1 °C' : 'Awaiting samples'}</span></div></button>
    </div>
    <section className="panel trends-chart-panel"><div className="panel-heading"><div><div className="section-kicker">{range} VIEW · {meta.unit.toUpperCase()}</div><h2>{meta.label} over time</h2><p>Shaded band represents the synthetic personal baseline range.</p></div><RangeTabs value={range} onChange={setRange} /></div>{data.length ? <ChartBlock data={data} metric={metric} /> : <div className="empty-chart-state"><Activity size={21} /><strong>No readings in this date range</strong><span>Recorded samples will appear when available.</span></div>}<div className="chart-footer"><span><i className="legend-dot legend-teal" />Observed readings</span>{metric !== 'bloodPressure' && <span><i className="legend-band" />Personal baseline band</span>}<span className="chart-source">{data.length} daily sample points · {isDemoData ? 'simulated' : 'recorded'}</span></div></section>
    <div className="dashboard-grid insight-grid">
      <section className="insight-card insight-highlight"><div className="insight-icon"><Sparkles size={18} /></div><div><div className="section-kicker">EXPLAINABLE FLAG</div><h3>{apiAlert || alertPoint ? 'One reading was outside the recent baseline' : 'No reading is currently flagged'}</h3><p>{apiAlert ? `${apiAlert.label} reading ${apiAlert.value} ${apiAlert.unit} was recorded on ${new Date(apiAlert.recorded_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}. ${apiAlert.explanation}` : alertPoint ? `A simulated heart-rate reading of ${alertPoint.heartRate} bpm was recorded on ${alertPoint.label}, above the recent personal range of ${hrRange} bpm.` : latest ? 'No readings are currently outside the displayed personal range.' : 'There is no reading history to evaluate yet.'} {latest ? 'This is a statistical prompt for review—not a diagnosis.' : ''}</p><Badge tone={apiAlert || alertPoint ? 'amber' : 'green'} dot>{apiAlert || alertPoint ? 'Review with your care team' : latest ? 'No current review prompt' : 'Awaiting readings'}</Badge></div></section>
      <section className="panel method-panel"><div className="method-heading"><Gauge size={17} /><h3>How this view is built</h3></div><ul><li>Baseline uses an individual rolling window.</li><li>Outlier candidates use robust statistics and Isolation Forest when the API is enabled.</li><li>Data on this screen is generated for demonstration.</li></ul><Link to="/reports" className="text-action">Review related records <ArrowRight size={14} /></Link></section>
    </div>
    <div className="demo-disclaimer"><Shield size={15} /><span>{isDemoData ? 'This prototype’s simulated readings are not real medical measurements.' : 'Confirm the source and quality of each recorded measurement before clinical use.'} Trend flags are informational and should be reviewed by a clinician.</span></div>
  </>
}

function MemoryPage() {
  const [graphNodes, setGraphNodes] = useState(memoryNodes)
  const [graphEdges, setGraphEdges] = useState(memoryEdges)
  const [selectedId, setSelectedId] = useState('patient')
  const [patientName, setPatientName] = useState(currentPatientName())
  const [graphSource, setGraphSource] = useState('Synthetic demo records')

  useEffect(() => {
    if (!localStorage.getItem('mediband_token')) return undefined
    let active = true
    apiOrDemo(() => api.getMemory(currentPatientId()), null).then((result) => {
      if (!active || !Array.isArray(result?.nodes) || !result.nodes.length) return
      const center = result.nodes.find((node) => node.type === 'patient') || result.nodes[0]
      const others = result.nodes.filter((node) => node.id !== center.id)
      const placedCenter = { ...center, x: 390, y: 228, size: 30, detail: center.source || 'Patient profile', date: center.date || 'Patient profile' }
      const placedOthers = others.map((node, index) => {
        const angle = -Math.PI / 2 + (2 * Math.PI * index) / Math.max(1, others.length)
        return { ...node, x: 390 + 246 * Math.cos(angle), y: 228 + 164 * Math.sin(angle), size: node.type === 'report' ? 19 : 15, detail: node.source || node.label, date: node.date ? new Date(node.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : 'Profile item' }
      })
      setGraphNodes([placedCenter, ...placedOthers])
      setGraphEdges((result.edges || []).map((edge) => [edge.source, edge.target]))
      setSelectedId(center.id)
      setPatientName(center.label || currentPatientName())
      setGraphSource('API-backed NetworkX graph')
    })
    return () => { active = false }
  }, [])

  const nodesById = useMemo(() => Object.fromEntries(graphNodes.map((node) => [node.id, node])), [graphNodes])
  const selected = nodesById[selectedId] || graphNodes[0]
  const palette = { patient: '#168876', report: '#4f83d6', allergy: '#d79046', medication: '#8776c9', diagnosis: '#a779ba', visit: '#628da3', measurement: '#45a58f' }
  const colorFor = (type) => palette[type] || '#6c9a8d'
  const centerId = graphNodes.find((node) => node.type === 'patient')?.id || 'patient'
  return <>
    <PageHeader eyebrow="AI MEDICAL MEMORY GRAPH" title={<>The story behind <em>each record.</em></>} description="Explore how reports, conditions, medicines and measurements connect to their original sources." action={<button className="btn btn-secondary" onClick={() => setSelectedId(centerId)}><GitBranch size={16} /> Reset graph</button>} />
    <div className="graph-meta-row"><div className="graph-patient"><span className="avatar">{patientName.split(' ').map((part) => part[0]).slice(0, 2).join('').toUpperCase()}</span><span><strong>{patientName}</strong><small>Patient ID · {currentPatientCode()}</small></span></div><div className="graph-meta-tags"><Badge tone="blue">{Math.max(0, graphNodes.length - 1)} entities</Badge><Badge tone="green">{graphEdges.length} relationships</Badge><span className="muted-note">{graphSource} · Dec 16, 2026</span></div></div>
    <div className="graph-layout">
      <section className="panel graph-panel"><div className="graph-toolbar"><div><div className="section-kicker">RELATIONSHIP MAP</div><h2>Medical memory</h2></div><button className="icon-btn small-icon" title="Graph controls"><SlidersHorizontal size={16} /></button></div>
        <div className="graph-canvas"><svg viewBox="0 0 780 480" role="img" aria-label="Clickable synthetic medical memory graph" className="memory-svg">
          {graphEdges.map(([from, to], idx) => { const a = nodesById[from]; const b = nodesById[to]; return a && b ? <line key={`${from}-${to}-${idx}`} x1={a.x} y1={a.y} x2={b.x} y2={b.y} className={`graph-edge ${from === selectedId || to === selectedId ? 'graph-edge-active' : ''}`} /> : null })}
          {graphNodes.map((node) => <g key={node.id} className={`graph-node ${selectedId === node.id ? 'graph-node-selected' : ''}`} onClick={() => setSelectedId(node.id)} onKeyDown={(e) => e.key === 'Enter' && setSelectedId(node.id)} tabIndex="0" role="button" aria-label={`View ${node.label}`}>
            <circle cx={node.x} cy={node.y} r={node.size + (selectedId === node.id ? 4 : 0)} fill={colorFor(node.type)} opacity={selectedId === node.id ? 1 : 0.88} />
            <circle cx={node.x} cy={node.y} r={node.size + 8} fill="none" className="graph-node-halo" />
            <text x={node.x} y={node.y + node.size + 20} textAnchor="middle">{node.label}</text>
          </g>)}
        </svg></div>
        <div className="graph-legend">{[['patient','Patient'],['report','Report'],['diagnosis','Condition'],['medication','Medicine'],['allergy','Allergy'],['measurement','Reading']].map(([key,label]) => <span key={key}><i style={{ background: colorFor(key) }} />{label}</span>)}</div>
        <div className="graph-disclaimer"><InfoDot />Edges represent shared source records or profile links—not clinical causation.</div>
      </section>
      {selected && <aside className="panel node-detail-panel"><div className="detail-top"><div className="section-kicker">SELECTED ENTITY</div><span className="node-color" style={{ background: colorFor(selected.type) }} /></div><h2>{selected.label}</h2><Badge tone={selected.type === 'allergy' ? 'amber' : selected.type === 'report' ? 'blue' : 'green'}>{selected.type}</Badge><div className="detail-divider" /><div className="detail-field"><span>Associated date</span><strong>{selected.date || 'Date not recorded'}</strong></div><div className="detail-field"><span>Source record</span><strong>{selected.source || 'Patient profile'}</strong></div><div className="detail-summary"><div className="summary-icon"><FileText size={15} /></div><div><span>Context</span><p>{selected.summary || 'Linked record context is not available.'}</p></div></div><div className="source-record-card"><span className="source-record-icon"><FileText size={15} /></span><div><strong>{selected.detail || selected.label}</strong><small>View related source in Reports</small></div><Link to="/reports" className="icon-btn small-icon" aria-label="Open source report"><ArrowUpRight size={15} /></Link></div><div className="detail-security"><LockKeyhole size={14} />Access is consent-controlled and logged.</div></aside>}
    </div>
    <div className="demo-disclaimer"><Shield size={15} /><span>Graph entities and relationships are synthetic. Entity extraction can be incomplete or incorrect; verify against the original source record.</span></div>
  </>
}

function InfoDot() { return <span className="info-dot">i</span> }

function ReportsPage({ role }) {
  const [reports, setReports] = useState(demoReports)
  const [selectedId, setSelectedId] = useState(demoReports[1].id)
  const [uploading, setUploading] = useState(false)
  const [toast, setToast] = useState('')
  const [reviewNote, setReviewNote] = useState('')
  const [filter, setFilter] = useState('All reports')
  const fileRef = useRef(null)
  const objectUrls = useRef(new Map())
  const visibleReports = filter === 'Needs review' ? reports.filter((r) => r.status === 'Needs review') : reports
  const selected = reports.find((r) => r.id === selectedId) || reports[0]

  useEffect(() => {
    if (!localStorage.getItem('mediband_token')) return undefined
    let active = true
    apiOrDemo(() => api.getReports(currentPatientId()), null).then((rows) => {
      if (!active || !Array.isArray(rows) || !rows.length) return
      const mapped = rows.map(mapApiReport)
      setReports(mapped)
      setSelectedId(mapped.find((item) => item.status === 'Needs review')?.id || mapped[0].id)
    })
    return () => { active = false }
  }, [])

  useEffect(() => {
    if (!localStorage.getItem('mediband_token') || !selected?.serverDocument || selected.fileUrl) return undefined
    const cachedUrl = objectUrls.current.get(selected.id)
    if (cachedUrl) {
      setReports((items) => items.map((item) => item.id === selected.id ? { ...item, fileUrl: cachedUrl } : item))
      return undefined
    }
    let active = true
    apiOrDemo(() => api.getReportDocument(selected.id), null).then((blob) => {
      if (!active || !(blob instanceof Blob)) return
      const objectUrl = URL.createObjectURL(blob)
      objectUrls.current.set(selected.id, objectUrl)
      setReports((items) => items.map((item) => item.id === selected.id ? { ...item, fileUrl: objectUrl } : item))
    })
    return () => { active = false }
  }, [selectedId])
  useEffect(() => () => {
    objectUrls.current.forEach((url) => URL.revokeObjectURL(url))
    objectUrls.current.clear()
  }, [])

  const onFiles = async (event) => {
    const file = event.target.files?.[0]
    if (!file) return
    if (!file.type.includes('pdf') && !file.type.startsWith('image/')) {
      setToast('Choose a PDF, PNG, JPG or other image file.')
      event.target.value = ''
      return
    }
    setUploading(true)
    const fallbackId = `RPT-${Date.now().toString().slice(-6)}`
    const fallback = {
      id: fallbackId, title: file.name.replace(/\.[^/.]+$/, '').replace(/[-_]/g, ' ') || 'Uploaded report', category: file.type.includes('pdf') ? 'PDF upload' : 'Image upload',
      date: 'Just now', source: 'Patient upload', status: 'Processing', statusTone: 'blue', confidence: 'Awaiting extraction', extracted: 'Text extraction will appear here when the FastAPI service is connected. In demo mode, the document stays in this browser session.', flags: [],
      sourceExcerpt: `LOCAL FILE PREVIEW\n${file.name}\n\nDemo preview. Document content is not being sent while the API is disconnected.`, fileUrl: URL.createObjectURL(file), mimeType: file.type,
    }
    const result = await apiOrDemo(() => api.uploadReport(file), { id: fallbackId, status: 'Processing' })
    const created = result?.extracted_text ? { ...mapApiReport(result), fileUrl: fallback.fileUrl, mimeType: fallback.mimeType } : { ...fallback, id: result?.id || fallback.id, status: result?.status || fallback.status }
    setReports((current) => [created, ...current])
    setSelectedId(created.id)
    setUploading(false)
    setToast('Report added to the review list.')
    event.target.value = ''
    window.setTimeout(() => setToast(''), 3200)
  }

  const saveReview = async (decision) => {
    if (localStorage.getItem('mediband_token')) await apiOrDemo(() => api.reviewReport(selected.id, { review_decision: decision, note: reviewNote }), null)
    const reviewed = decision === 'reviewed' || decision === 'not_a_conflict'
    setReports((items) => items.map((item) => item.id === selected.id ? { ...item, status: reviewed ? 'Reviewed' : 'Needs review', statusTone: reviewed ? 'green' : 'amber', flags: item.flags } : item))
    setToast(decision === 'clarification_requested' ? 'Clarification request recorded.' : 'Review decision saved in this demo session.')
    setReviewNote('')
    window.setTimeout(() => setToast(''), 3000)
  }
  const markReviewed = () => saveReview('reviewed')

  return <>
    <PageHeader eyebrow="MEDICAL DOCUMENT PROCESSING" title={<>Every report, <em>with its source.</em></>} description="Extracted details and possible inconsistencies are shown beside the original context for clinician review." action={<button className="btn btn-primary" onClick={() => fileRef.current?.click()} disabled={uploading}><Upload size={16} />{uploading ? 'Adding…' : 'Upload report'}</button>} />
    <input ref={fileRef} className="sr-only" type="file" accept="application/pdf,image/*" onChange={onFiles} />
    <div className="report-toolbar"><div className="report-filters">{['All reports','Needs review'].map((item) => <button key={item} className={filter === item ? 'filter-active' : ''} onClick={() => setFilter(item)}>{item}{item === 'Needs review' && <span className="filter-count">{reports.filter((r) => r.status === 'Needs review').length}</span>}</button>)}</div><span className="report-count">{reports.length} records · {currentPatientName()}</span></div>
    <div className="report-workspace">
      <section className="panel report-list-panel"><div className="panel-heading"><div><div className="section-kicker">DOCUMENT LIBRARY</div><h2>Uploaded reports</h2></div><button className="icon-btn small-icon" aria-label="More report options"><MoreHorizontal size={18} /></button></div>
        <div className="report-list">{visibleReports.map((report) => <button key={report.id} className={`report-list-item ${selectedId === report.id ? 'report-selected' : ''}`} onClick={() => setSelectedId(report.id)}><span className="report-file-icon"><FileText size={17} /></span><span className="report-list-copy"><strong>{report.title}</strong><small>{report.source} · {report.date}</small><Badge tone={report.statusTone}>{report.status}</Badge></span><ChevronRight size={16} className="report-chevron" /></button>)}</div>
        <button className="upload-dropzone" onClick={() => fileRef.current?.click()}><span className="upload-icon"><Plus size={17} /></span><strong>Add another report</strong><small>PDF or image · up to 15 MB</small></button>
        <div className="upload-note"><Shield size={14} /><span>Files are handled securely when the API is connected. Local demo uploads stay in this browser session.</span></div>
      </section>
      {selected && <div className="report-detail-column"><div className="report-detail-heading"><div><div className="section-kicker">{selected.id} · {selected.category.toUpperCase()}</div><h2>{selected.title}</h2><span>{selected.source} <i /> {selected.date}</span></div><div className="report-actions"><Badge tone={selected.statusTone} dot>{selected.status}</Badge><button className="icon-btn small-icon" aria-label="Download source document" onClick={() => selected.fileUrl && window.open(selected.fileUrl, '_blank', 'noopener,noreferrer')}><Download size={16} /></button></div></div>
        <div className="report-compare"><section className="source-document"><div className="doc-panel-heading"><span><FileText size={15} /> Source context</span><button className="icon-btn small-icon" title="Open source document" onClick={() => selected.fileUrl && window.open(selected.fileUrl, '_blank', 'noopener,noreferrer')}><Eye size={15} /></button></div>{selected.fileUrl ? selected.mimeType?.startsWith('image/') ? <img src={selected.fileUrl} alt={`Uploaded report ${selected.title}`} className="source-image" /> : <iframe src={selected.fileUrl} title={`Uploaded report ${selected.title}`} className="source-iframe" /> : <pre className="source-paper">{selected.sourceExcerpt}</pre>}<div className="source-foot"><span>Source: {selected.source}</span><span>Uploaded / recorded {selected.date}</span></div></section>
          <section className="extraction-panel"><div className="doc-panel-heading"><span><Sparkles size={15} /> Extracted information</span><Badge tone={selected.confidence.includes('High') ? 'green' : selected.confidence.includes('Medium') ? 'amber' : 'blue'}>{selected.confidence}</Badge></div><pre className="extracted-text">{selected.extracted}</pre><div className="conflict-list"><div className="conflict-title"><span>Review prompts</span><span>{selected.flags.length}</span></div>{selected.flags.length ? selected.flags.map((flag, index) => <div className={`conflict-card conflict-${flag.tone}`} key={`${flag.title}-${index}`}><div className="conflict-card-icon"><AlertCircle size={15} /></div><div><strong>{flag.title}</strong><p>{flag.detail}</p><span className="conflict-source">Source: {selected.id} · verify against original</span></div></div>) : <div className="no-conflict"><CheckCircle2 size={17} /><span>No review prompt in this sample.<small>This does not confirm a clinical result.</small></span></div>}</div>
            {role === 'doctor' && <div className="clinician-actions"><span>Clinician decision</span><textarea className="review-note" rows="2" value={reviewNote} onChange={(e) => setReviewNote(e.target.value)} placeholder="Add a review note (optional)…" /><div><button className="btn btn-secondary" onClick={() => saveReview('clarification_requested')}>Request clarification</button><button className="btn btn-primary" onClick={markReviewed}><Check size={15} /> Mark reviewed</button></div></div>}
          </section>
        </div>
        <div className="processing-note"><InfoDot /><span>OCR and entity extraction can misread dates, identifiers, medication names or units. A possible medicine/allergy mention is not a clinical incompatibility finding; clinician verification is required.</span></div>
      </div>}</div>
    {toast && <div className="toast"><CheckCircle2 size={16} />{toast}<button onClick={() => setToast('')} aria-label="Dismiss"><X size={14} /></button></div>}
    <div className="demo-disclaimer"><Shield size={15} /><span>Report content and flags in this workspace are synthetic. Clinical decisions must never be made from extracted text alone.</span></div>
  </>
}

function CapsulePage({ role }) {
  const [revealed, setRevealed] = useState(false)
  const [confirm, setConfirm] = useState(false)
  const [reason, setReason] = useState('Emergency review')
  const [message, setMessage] = useState('')
  const [capsuleData, setCapsuleData] = useState(demoCapsule)
  const openCapsule = async () => {
    let result = demoCapsule
    if (localStorage.getItem('mediband_token')) {
      try {
        result = (await api.getCapsule(currentPatientId(), reason)).data
      } catch (error) {
        setConfirm(false)
        setMessage(error?.response?.data?.detail || 'Capsule access was not authorized. The details remain locked.')
        window.setTimeout(() => setMessage(''), 4000)
        return
      }
    }
    if (result) setCapsuleData({
      ...demoCapsule,
      patientId: result.patient_code || currentPatientCode(),
      patientName: result.patient_name || currentPatientName(),
      lastUpdated: result.updated_at ? new Date(result.updated_at).toLocaleString() : demoCapsule.lastUpdated,
      allergies: result.allergies || demoCapsule.allergies,
      medications: result.medications || demoCapsule.medications,
      conditions: result.conditions || demoCapsule.conditions,
      emergencyContact: result.emergency_contact && Object.values(result.emergency_contact).some(Boolean) ? `${result.emergency_contact.name || ''}${result.emergency_contact.relation ? ` · ${result.emergency_contact.relation}` : ''}${result.emergency_contact.phone ? ` · ${result.emergency_contact.phone}` : ''}`.trim() : (result.patient_id ? 'Not provided' : demoCapsule.emergencyContact),
      latestHealth: result.latest_health || (result.patient_id ? 'No health readings available.' : demoCapsule.latestHealth),
    })
    setRevealed(true)
    setConfirm(false)
    setMessage('Access recorded in the demo audit trail.')
    window.setTimeout(() => setMessage(''), 3500)
  }
  return <>
    <PageHeader eyebrow="SMART EMERGENCY MEDICAL CAPSULE" title={<>Critical context, <em>when it matters.</em></>} description="A limited, consent-aware emergency summary. Access is purpose-bound and recorded." action={<Badge tone="green" dot>AES-GCM architecture</Badge>} />
    <div className="capsule-banner"><div className="capsule-shield"><ShieldCheck size={22} /></div><div><strong>{revealed ? 'Emergency capsule is open for this session' : 'Emergency capsule is locked'}</strong><span>{revealed ? 'This access event has been added to the local demo log.' : 'Sensitive details are hidden until you confirm a reason for access.'}</span></div><Badge tone={revealed ? 'amber' : 'green'} dot>{revealed ? 'ACCESS LOGGED' : 'ENCRYPTED AT REST'}</Badge></div>
    <div className="capsule-layout"><section className="panel capsule-main-panel"><div className="capsule-card-top"><div><div className="section-kicker">PATIENT IDENTIFICATION</div><h2>{currentPatientName()}</h2><p>Patient ID · {currentPatientCode()}</p></div><div className="capsule-qr"><QRCodeSVG value={`MEDIBAND:${currentPatientCode()}`} size={74} bgColor="#ffffff" fgColor="#173840" level="M" /><span>IDENTITY TOKEN</span></div></div>
      <div className="capsule-fields">{[
        ['Important allergies', 'allergies', capsuleData.allergies], ['Current medication list', 'medications', capsuleData.medications], ['Relevant conditions', 'conditions', capsuleData.conditions],
      ].map(([label, key, values]) => <div className={`capsule-field ${!revealed ? 'capsule-field-hidden' : ''}`} key={key}><div className="capsule-field-icon">{key === 'allergies' ? <AlertCircle size={16} /> : key === 'medications' ? <Pill size={16} /> : <HeartPulse size={16} />}</div><div><span>{label}</span>{revealed ? <strong>{values.length ? values.join(' · ') : 'Not provided'}</strong> : <strong className="locked-placeholder">Protected until authorized access</strong>}</div><LockKeyhole size={14} className="field-lock" /></div>)}
        <div className={`capsule-field ${!revealed ? 'capsule-field-hidden' : ''}`}><div className="capsule-field-icon"><UserRound size={16} /></div><div><span>Emergency contact</span>{revealed ? <strong>{capsuleData.emergencyContact}</strong> : <strong className="locked-placeholder">Protected until authorized access</strong>}</div><LockKeyhole size={14} className="field-lock" /></div>
        <div className={`capsule-field ${!revealed ? 'capsule-field-hidden' : ''}`}><div className="capsule-field-icon"><Activity size={16} /></div><div><span>Latest available health snapshot</span>{revealed ? <strong>{capsuleData.latestHealth}</strong> : <strong className="locked-placeholder">Protected until authorized access</strong>}</div><LockKeyhole size={14} className="field-lock" /></div>
      </div>
      <div className="capsule-actions">{revealed ? <button className="btn btn-secondary" onClick={() => { setRevealed(false); setCapsuleData(demoCapsule) }}><LockKeyhole size={15} /> Lock details</button> : <button className="btn btn-primary" onClick={() => setConfirm(true)}><Eye size={15} /> Request authorized access</button>}<span><LockKeyhole size={13} /> Data is synthetic in this preview</span></div>
    </section><aside className="capsule-side-column"><section className="panel capsule-side-panel"><div className="section-kicker">ACCESS POLICY</div><h3>Purpose-bound access</h3><p>In the full service, capsule details are encrypted with AES-256-GCM and revealed only after identity, role and patient-consent checks.</p><div className="policy-list"><div><span className="policy-check"><Check size={13} /></span><span>Access event logged</span></div><div><span className="policy-check"><Check size={13} /></span><span>Limited emergency fields</span></div><div><span className="policy-check"><Check size={13} /></span><span>Consent and role checked by API</span></div></div><Link to="/consent" className="text-action">Review permissions <ArrowRight size={14} /></Link></section>
        <section className="panel capsule-access-panel"><div className="panel-heading"><div><div className="section-kicker">RECENT ACCESS</div><h3>Access history</h3></div><FileClock size={17} className="muted-icon" /></div><div className="access-event"><span className="access-event-icon"><UserRound size={14} /></span><div><strong>{revealed ? (role === 'doctor' ? 'Dr. Amina Patel' : currentPatientName()) : 'Dr. Amina Patel'}</strong><small>{revealed ? 'Emergency capsule · just now' : 'Medical memory · Dec 16, 10:42 AM'}</small></div><Badge tone="green">Allowed</Badge></div><div className="access-event"><span className="access-event-icon access-event-system"><ShieldCheck size={14} /></span><div><strong>Consent check</strong><small>Care-team access · Dec 16, 9:18 AM</small></div><Badge tone="blue">Verified</Badge></div></section></aside></div>
    <div className="demo-disclaimer"><Shield size={15} /><span>Emergency content is synthetic and intended only to demonstrate interface flow. It is not a substitute for emergency services or verified medical records.</span></div>
    {message && <div className="toast"><CheckCircle2 size={16} />{message}<button onClick={() => setMessage('')} aria-label="Dismiss"><X size={14} /></button></div>}
    {confirm && <Modal title="Confirm capsule access" onClose={() => setConfirm(false)}><p className="modal-copy">Viewing an emergency capsule is sensitive and must have a clear purpose. This action will be logged.</p><label className="field-label">Access reason<select value={reason} onChange={(e) => setReason(e.target.value)}><option>Emergency review</option><option>Care transition</option><option>Patient-requested review</option><option>Other authorized purpose</option></select></label><div className="modal-actions"><button className="btn btn-secondary" onClick={() => setConfirm(false)}>Cancel</button><button className="btn btn-primary" onClick={openCapsule}><Eye size={15} /> Confirm & open</button></div></Modal>}
  </>
}

function ConsentPage() {
  const [careTeam, setCareTeam] = useState([{ ...doctors[0], granted: true, expires: 'Jan 15, 2027', scopes: ['Medical history', 'Reports', 'Health trends'] }, { ...doctors[1], granted: false, expires: 'Not shared', scopes: ['Medical history'] }])
  const [message, setMessage] = useState('')
  useEffect(() => {
    if (!localStorage.getItem('mediband_token')) return undefined
    let active = true
    apiOrDemo(() => api.getConsents(currentPatientId()), null).then((rows) => {
      if (!active || !Array.isArray(rows)) return
      const mapped = doctors.map((doctor) => {
        const row = rows.find((item) => item.doctor_user_id === doctor.id)
        return { ...doctor, granted: row?.granted || false, expires: row?.expires_at ? new Date(row.expires_at).toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' }) : row?.granted ? 'No expiry' : 'Not shared', scopes: row ? (row.scopes || []).map((scope) => scope.replace(/_/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase())) : ['Medical history', 'Reports', 'Health trends'] }
      })
      setCareTeam(mapped)
    })
    return () => { active = false }
  }, [])
  const toggle = async (id) => {
    const updated = careTeam.map((person) => person.id === id ? { ...person, granted: !person.granted, expires: person.granted ? 'Not shared' : 'Jan 15, 2027' } : person)
    const selected = updated.find((p) => p.id === id)
    setCareTeam(updated)
    if (localStorage.getItem('mediband_token')) {
      try {
        await api.updateConsent({ doctor_user_id: id, granted: selected.granted, scopes: ['medical_history', 'reports', 'health_trends', 'emergency_capsule'], expires_at: selected.granted ? '2027-01-15T23:59:59.000Z' : null })
      } catch (error) {
        setCareTeam(careTeam)
        setMessage(error?.response?.data?.detail || 'Permission could not be updated. Please try again.')
        window.setTimeout(() => setMessage(''), 3500)
        return
      }
    }
    setMessage('Your permission setting was updated in this demo session.')
    window.setTimeout(() => setMessage(''), 3000)
  }
  return <>
    <PageHeader eyebrow="PATIENT-CONTROLLED PERMISSIONS" title={<>Your records. <em>Your choice.</em></>} description="Choose who can view your medical memory and for how long. Every access is recorded." action={<Badge tone="green" dot>YOU CONTROL ACCESS</Badge>} />
    <div className="consent-overview"><div className="consent-overview-icon"><LockKeyhole size={20} /></div><div><strong>One active care-team permission</strong><span>Dr. Amina Patel can view your selected records until Jan 15, 2027.</span></div><Link to="/admin/audit" className="text-action">Access history <ArrowRight size={14} /></Link></div>
    <div className="consent-layout"><section className="panel consent-team-panel"><div className="panel-heading"><div><div className="section-kicker">YOUR CARE TEAM</div><h2>Doctor permissions</h2><p>Access scopes apply to the information listed below.</p></div><button className="btn btn-secondary" onClick={() => { setMessage('Invite flow is ready for API integration.'); window.setTimeout(() => setMessage(''), 3000) }}><Plus size={15} /> Invite doctor</button></div>
      <div className="consent-doctor-list">{careTeam.map((doctor) => <div className="consent-doctor-row" key={doctor.id}><span className="avatar avatar-purple">{doctor.initials}</span><div className="consent-doctor-main"><strong>{doctor.name}</strong><span>{doctor.specialty} · {doctor.organization}</span><div className="scope-tags">{doctor.scopes.map((scope) => <span key={scope}>{scope}</span>)}</div></div><div className="consent-expiry"><span>Permission ends</span><strong>{doctor.expires}</strong></div><button className={`toggle ${doctor.granted ? 'toggle-on' : ''}`} role="switch" aria-checked={doctor.granted} aria-label={`Toggle permission for ${doctor.name}`} onClick={() => toggle(doctor.id)}><i /></button></div>)}</div>
      <div className="consent-note"><ShieldCheck size={16} /><span>Turning access off stops future access. Previously viewed records remain in your audit history.</span></div>
    </section><aside className="panel consent-audit-panel"><div className="section-kicker">RECENT ACCESS</div><h3>Who viewed your records</h3><div className="consent-access-list"><div><span className="access-avatar">AP</span><span><strong>Dr. Amina Patel</strong><small>Medical memory · Today, 10:42 AM</small></span><Badge tone="green">Allowed</Badge></div><div><span className="access-avatar access-system">AI</span><span><strong>Report processor</strong><small>Text extraction · Today, 8:52 AM</small></span><Badge tone="blue">System</Badge></div><div><span className="access-avatar">OC</span><span><strong>You</strong><small>Consent settings · Today, 9:18 AM</small></span><Badge tone="green">Allowed</Badge></div></div><Link to="/admin/audit" className="panel-link">View full access history <ArrowRight size={14} /></Link></aside></div>
    <div className="consent-footnote"><InfoDot /><span>Permissions shown are local demo state. Production access decisions are enforced by the API and persisted with an immutable audit event.</span></div>
    {message && <div className="toast"><CheckCircle2 size={16} />{message}<button onClick={() => setMessage('')} aria-label="Dismiss"><X size={14} /></button></div>}
  </>
}

function PatientsPage() {
  const { role } = useOutletContextSafe()
  const [query, setQuery] = useState('')
  const [submitted, setSubmitted] = useState('')
  const [patients, setPatients] = useState(demoPatients)
  const navigate = useNavigate()
  useEffect(() => {
    if (!localStorage.getItem('mediband_token') || role !== 'doctor') return undefined
    let active = true
    apiOrDemo(() => api.getPatients(), null).then((rows) => {
      if (!active || !Array.isArray(rows) || !rows.length) return
      setPatients(rows.map((patient) => ({
        id: patient.id, name: patient.name, code: patient.patient_code || patient.id, age: patient.date_of_birth ? Math.max(0, new Date().getFullYear() - new Date(patient.date_of_birth).getFullYear()) : '—',
        lastSeen: 'Authorized', consent: 'Active', status: patient.is_active ? 'Active' : 'Inactive', initials: (patient.name || 'PT').split(' ').map((part) => part[0]).slice(0, 2).join('').toUpperCase(), focus: 'Open authorized record',
      })))
    })
    return () => { active = false }
  }, [role])
  const searchQuery = query.replace(/^MEDIBAND:/i, '').trim().toLowerCase()
  const matches = patients.filter((patient) => `${patient.name} ${patient.code} ${patient.id}`.toLowerCase().includes(searchQuery))
  const submit = async (event) => {
    event.preventDefault(); setSubmitted(query.trim())
    if (role === 'doctor' && query.trim().toUpperCase().startsWith('MEDIBAND:') && localStorage.getItem('mediband_token')) {
      const result = await apiOrDemo(() => api.resolvePatientIdentity(query.trim()), null)
      if (result?.id) setPatients((items) => items.some((item) => item.id === result.id) ? items : [{ id: result.id, name: result.name, code: result.patient_code, age: '—', lastSeen: 'Authorized', consent: 'Active', status: 'Active', initials: result.name.split(' ').map((part) => part[0]).slice(0, 2).join('').toUpperCase(), focus: 'Open authorized record' }, ...items])
    }
  }
  return <>
    <PageHeader eyebrow="AUTHORIZED PATIENT SEARCH" title={<>Find the person, <em>then their story.</em></>} description="Search by patient ID, name, or an opaque QR identity token. Only consent-authorized records can be opened." action={<Badge tone="green" dot>CONSENT REQUIRED</Badge>} />
    <section className="panel patient-search-panel"><div className="search-intro"><div className="search-icon-large"><UserRoundSearch size={21} /></div><div><h2>Patient lookup</h2><p>Use the identity code from a patient’s MediBand QR. Camera scanning can be added in the production client.</p></div></div><form className="patient-search-form" onSubmit={submit}><Search size={18} /><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Enter name, MB-02841, or patient token…" aria-label="Search patients" /><button className="btn btn-primary" type="submit">Search patients</button></form><div className="search-hint"><LockKeyhole size={13} /> Search results are demo data; opening a patient requires active consent.</div></section>
    <div className="patient-results-header"><div><div className="section-kicker">PATIENT DIRECTORY</div><h2>{submitted ? `Results for “${submitted}”` : 'Recently authorized'}</h2></div><span>{matches.length} synthetic profiles</span></div>
    <div className="patient-results">{matches.map((person) => <section className="panel patient-result-card" key={person.id}><div className="patient-result-top"><span className={`avatar ${person.initials === 'OC' ? '' : 'avatar-purple'}`}>{person.initials}</span><Badge tone={person.consent === 'Active' ? 'green' : 'amber'} dot>{person.consent === 'Active' ? 'Consent active' : 'Consent expired'}</Badge><button className="icon-btn small-icon" aria-label="Patient options"><MoreHorizontal size={17} /></button></div><h3>{person.name}</h3><p>{person.code} · {person.age} years</p><div className="result-focus"><span>Review focus</span><strong>{person.focus}</strong></div><div className="result-footer"><span><Clock3 size={13} /> Last seen {person.lastSeen}</span><button className="btn btn-secondary btn-small" disabled={person.consent !== 'Active'} onClick={() => { setActiveDoctorPatient(person); navigate('/memory') }}>Open record <ArrowUpRight size={14} /></button></div></section>)}{matches.length === 0 && <div className="empty-state panel"><UserRoundSearch size={24} /><h3>No demo patient found</h3><p>Check the name or identity code and try again.</p></div>}</div>
    {submitted && <button className="text-action clear-search" onClick={() => { setQuery(''); setSubmitted('') }}>Clear search <X size={14} /></button>}
    <div className="demo-disclaimer"><Shield size={15} /><span>Patient search is illustrative. A production QR token should be opaque, short-lived where appropriate, and must not expose sensitive health information.</span></div>
  </>
}

function AdminUsersPage() {
  const [users, setUsers] = useState([
    { id: 'pat_demo_02841', name: 'Olivia Chen', email: 'olivia.chen@example.com', role: 'Patient', status: 'Active', last: 'Today, 9:18 AM', initials: 'OC' },
    { id: 'doc_demo_01', name: 'Dr. Amina Patel', email: 'amina.patel@northstar.example.com', role: 'Doctor', status: 'Active', last: 'Today, 10:42 AM', initials: 'AP' },
    { id: 'doc_demo_02', name: 'Dr. Marcus Lee', email: 'marcus.lee@northstar.example.com', role: 'Doctor', status: 'Active', last: 'Dec 15, 2026', initials: 'ML' },
    { id: 'pat_demo_10418', name: 'Jordan Rivera', email: 'jordan.rivera@example.com', role: 'Patient', status: 'Pending', last: 'Dec 15, 2026', initials: 'JR' },
    { id: 'adm_demo_01', name: 'Avery Brooks', email: 'avery.brooks@northstar.example.com', role: 'Hospital admin', status: 'Active', last: 'Dec 14, 2026', initials: 'AB' },
  ])
  useEffect(() => {
    if (!localStorage.getItem('mediband_token')) return undefined
    let active = true
    apiOrDemo(() => api.getAdminUsers(), null).then((rows) => {
      if (!active || !Array.isArray(rows) || !rows.length) return
      setUsers(rows.map((user) => ({ id: user.id, name: user.name, email: user.email, role: user.role === 'admin' ? 'Hospital admin' : user.role[0].toUpperCase() + user.role.slice(1), status: user.is_active ? 'Active' : 'Suspended', last: '—', initials: user.name.split(' ').map((part) => part[0]).slice(0, 2).join('').toUpperCase() })))
    })
    return () => { active = false }
  }, [])
  const toggle = async (email) => {
    const current = users.find((item) => item.email === email)
    const active = current?.status !== 'Active'
    setUsers((items) => items.map((u) => u.email === email ? { ...u, status: active ? 'Active' : 'Suspended' } : u))
    if (current?.id && localStorage.getItem('mediband_token')) await apiOrDemo(() => api.updateAdminUser(current.id, { is_active: active }), null)
  }
  return <>
    <PageHeader eyebrow="ACCESS MANAGEMENT" title={<>The right access, <em>by design.</em></>} description="Manage demo accounts and role assignment. Production changes should require an audited admin action." action={<button className="btn btn-primary" onClick={() => alert('Invite user flow is ready for API integration.')}><Plus size={16} /> Invite user</button>} />
    <div className="admin-toolbar"><div className="search-input search-input-small"><Search size={16} /><input placeholder="Search users…" /></div><button className="btn btn-secondary"><SlidersHorizontal size={15} /> Filters</button><span className="muted-note">5 demo users</span></div>
    <section className="panel admin-table-panel"><div className="table-scroll"><table className="data-table admin-users-table"><thead><tr><th>User</th><th>Role</th><th>Status</th><th>Last active</th><th>Actions</th></tr></thead><tbody>{users.map((user) => <tr key={user.email}><td><div className="person-cell"><span className={`avatar avatar-small ${user.role === 'Doctor' ? 'avatar-purple' : ''}`}>{user.initials}</span><span><strong>{user.name}</strong><small>{user.email}</small></span></div></td><td><span className="role-chip">{user.role}</span></td><td><Badge tone={user.status === 'Active' ? 'green' : user.status === 'Pending' ? 'amber' : 'gray'} dot>{user.status}</Badge></td><td>{user.last}</td><td><button className="text-action" onClick={() => toggle(user.email)}>{user.status === 'Active' ? 'Suspend' : 'Reactivate'}</button></td></tr>)}</tbody></table></div><div className="table-footnote"><InfoDot />Role changes and account actions are represented locally; server-side RBAC is enforced in the FastAPI backend.</div></section>
    <div className="demo-disclaimer"><Shield size={15} /><span>Account names and activity are synthetic examples. Do not use this prototype to manage real patient access.</span></div>
  </>
}

function AdminAuditPage() {
  const [filter, setFilter] = useState('All activity')
  const [search, setSearch] = useState('')
  const [auditRows, setAuditRows] = useState(demoAudit)
  useEffect(() => {
    if (!localStorage.getItem('mediband_token')) return undefined
    let active = true
    apiOrDemo(() => api.getAudit(), null).then((rows) => {
      if (!active || !Array.isArray(rows) || !rows.length) return
      setAuditRows(rows.map((row) => ({ ...row, time: new Date(row.time).toLocaleString('en-US', { month: 'short', day: '2-digit', year: 'numeric', hour: 'numeric', minute: '2-digit' }), result: row.result[0].toUpperCase() + row.result.slice(1) })))
    })
    return () => { active = false }
  }, [])
  const filtered = auditRows.filter((row) => {
    const textMatch = (`${row.actor} ${row.action} ${row.subject}`).toLowerCase().includes(search.toLowerCase())
    const action = `${row.action} ${row.subject}`.toLowerCase()
    const typeMatch = filter === 'Record access' ? /view|access|report|memory|alert|capsule|consent/.test(action) : filter === 'Account events' ? /sign-in|registered|account|user|hospital|policy/.test(action) : true
    return textMatch && typeMatch
  })
  return <>
    <PageHeader eyebrow="AUDIT & ACCOUNTABILITY" title={<>Every access, <em>accounted for.</em></>} description="Review who accessed a record, what was viewed, and when. Audit records are synthetic in this preview." action={<button className="btn btn-secondary" onClick={() => alert('Audit export flow is ready for API integration.')}><Download size={16} /> Export log</button>} />
    <div className="audit-summary-grid"><div className="audit-summary"><span className="metric-icon metric-mint"><FileClock size={17} /></span><div><strong>6,429</strong><small>Events this month</small></div></div><div className="audit-summary"><span className="metric-icon metric-blue"><ShieldCheck size={17} /></span><div><strong>100%</strong><small>Access events logged</small></div></div><div className="audit-summary"><span className="metric-icon metric-lavender"><AlertCircle size={17} /></span><div><strong>0</strong><small>Unresolved access flags</small></div></div></div>
    <section className="panel audit-panel"><div className="audit-toolbar"><div className="report-filters">{['All activity','Record access','Account events'].map((item) => <button key={item} className={filter === item ? 'filter-active' : ''} onClick={() => setFilter(item)}>{item}</button>)}</div><div className="search-input search-input-small"><Search size={15} /><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search audit log…" /></div></div><AuditTable rows={filtered} /><div className="audit-pagination"><span>Showing {filtered.length} of 6,429 synthetic events</span><div><button disabled>Previous</button><button className="page-number">1</button><button>2</button><button>Next</button></div></div></section>
    <div className="demo-disclaimer"><Shield size={15} /><span>Audit logging is implemented as a backend model. This view uses static sample entries and is not an immutable ledger.</span></div>
  </>
}

function AuditTable({ rows }) {
  return <div className="table-scroll"><table className="data-table audit-table"><thead><tr><th>Actor</th><th>Action</th><th>Record / subject</th><th>Time</th><th>Result</th></tr></thead><tbody>{rows.map((row) => <tr key={row.id}><td><strong>{row.actor}</strong></td><td>{row.action}</td><td>{row.subject}</td><td>{row.time}</td><td><Badge tone={row.result === 'Allowed' || row.result === 'Reviewed' ? 'green' : 'blue'}>{row.result}</Badge></td></tr>)}</tbody></table></div>
}

function HospitalPage() {
  const [saved, setSaved] = useState(false)
  const [form, setForm] = useState({ name: 'Northstar Care', region: 'United States · West', admin_contact: 'care-ops@northstar.example.com', phone: '+1 (415) 555-0181' })
  useEffect(() => {
    if (!localStorage.getItem('mediband_token')) return undefined
    let active = true
    apiOrDemo(() => api.getHospital(), null).then((result) => { if (active && result?.name) setForm({ name: result.name, region: result.region, admin_contact: result.admin_contact, phone: result.phone }) })
    return () => { active = false }
  }, [])
  const change = (key) => (event) => setForm((current) => ({ ...current, [key]: event.target.value }))
  const saveSettings = async () => {
    if (localStorage.getItem('mediband_token')) await apiOrDemo(() => api.updateHospital(form), null)
    setSaved(true); window.setTimeout(() => setSaved(false), 2600)
  }
  return <>
    <PageHeader eyebrow="TENANT CONFIGURATION" title={<>A workspace that fits <em>your care team.</em></>} description="Review hospital-level identity, contact and data-retention settings." action={<button className="btn btn-primary" onClick={saveSettings}><Check size={15} /> Save settings</button>} />
    <div className="settings-layout"><section className="panel settings-panel"><div className="panel-heading"><div><div className="section-kicker">ORGANIZATION PROFILE</div><h2>Hospital information</h2><p>Visible to authorized staff within this tenant.</p></div><Building2 size={19} className="muted-icon" /></div><div className="settings-form"><label className="field-label">Organization name<input value={form.name} onChange={change('name')} /></label><div className="settings-form-two"><label className="field-label">Organization ID<input value="NSC-DEMO-0042" disabled /></label><label className="field-label">Primary region<select value={form.region} onChange={change('region')}><option>United States · West</option><option>United States · East</option><option>India · South</option><option>Other</option></select></label></div><label className="field-label">Administrative contact<input value={form.admin_contact} onChange={change('admin_contact')} /></label><label className="field-label">Support phone<input value={form.phone} onChange={change('phone')} /></label></div></section><aside className="panel settings-side"><div className="section-kicker">SECURITY DEFAULTS</div><h3>Current configuration</h3><div className="settings-checks"><div><CheckCircle2 size={16} /><span><strong>Role-based access</strong><small>Patient / doctor / admin roles</small></span></div><div><CheckCircle2 size={16} /><span><strong>Consent enforcement</strong><small>Patient-level access checks</small></span></div><div><CheckCircle2 size={16} /><span><strong>Audit events</strong><small>Record access and admin actions</small></span></div><div><AlertCircle size={16} /><span><strong>Retention policy</strong><small>Needs tenant policy review</small></span></div></div><div className="settings-warning"><InfoDot />Production retention, backups and key rotation must be configured before real patient data is used.</div></aside></div>
    {saved && <div className="toast"><CheckCircle2 size={16} />Settings saved in this demo session.<button onClick={() => setSaved(false)} aria-label="Dismiss"><X size={14} /></button></div>}
    <div className="demo-disclaimer"><Shield size={15} /><span>Hospital settings are local demo values. Production deployments need jurisdiction-specific security and privacy review.</span></div>
  </>
}

function QrModal({ onClose }) {
  return <Modal title="Patient identity QR" onClose={onClose}><div className="qr-modal-content"><div className="qr-large"><QRCodeSVG value={`MEDIBAND:${currentPatientCode()}`} size={174} bgColor="#ffffff" fgColor="#173840" level="M" includeMargin /></div><Badge tone="blue">{currentPatientId() === demoPatient.id ? 'SYNTHETIC IDENTITY CODE' : 'PATIENT IDENTITY CODE'}</Badge><h3>{currentPatientName()} · {currentPatientCode()}</h3><p>Share this QR to help an authorized care team find your record. It contains a patient reference only—not medical details. Record access is still checked server-side.</p><div className="qr-token"><QrCode size={14} /> MEDIBAND:{currentPatientCode()}</div><button className="btn btn-secondary qr-close-btn" onClick={onClose}>Done</button></div></Modal>
}

function Modal({ title, onClose, children }) {
  return <div className="modal-backdrop" role="presentation" onClick={(e) => e.target === e.currentTarget && onClose()}><div className="modal-card" role="dialog" aria-modal="true" aria-label={title}><div className="modal-heading"><h2>{title}</h2><button className="icon-btn" onClick={onClose} aria-label="Close dialog"><X size={18} /></button></div>{children}</div></div>
}

function AuthPage({ mode, onRole }) {
  const isRegister = mode === 'register'
  const navigate = useNavigate()
  const [role, setRole] = useState('patient')
  const [email, setEmail] = useState(isRegister ? '' : roleEmails.patient)
  const [password, setPassword] = useState(isRegister ? '' : 'Demo-Only-2026!')
  const [name, setName] = useState(isRegister ? '' : 'Olivia Chen')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const chooseRole = (next) => { setRole(next); setEmail(roleEmails[next]); setName(next === 'patient' ? 'Olivia Chen' : next === 'doctor' ? 'Amina Patel' : 'Hospital Admin') }
  const submit = async (event) => {
    event.preventDefault(); setBusy(true); setError('')
    const request = isRegister ? api.register({ name, email, password, role: 'patient' }) : api.login({ email, password })
    let result = null
    try {
      const response = await request
      result = response.data
    } catch (authError) {
      const statusCode = authError?.response?.status
      if (statusCode && ![502, 503, 504].includes(statusCode)) {
        setError(authError.response?.data?.detail || (isRegister ? 'Could not create this profile.' : 'Email or password is incorrect.'))
        setBusy(false)
        return
      }
    }
    let finalRole = isRegister ? 'patient' : role
    if (result?.access_token) {
      localStorage.setItem('mediband_token', result.access_token)
      localStorage.setItem('mediband_user_id', result.user_id)
      finalRole = result.role || finalRole
      const current = await apiOrDemo(() => api.currentUser(), null)
      if (current?.name) localStorage.setItem('mediband_user_name', current.name)
      if (current?.email) localStorage.setItem('mediband_user_email', current.email)
      if (finalRole === 'patient') {
        const profile = await apiOrDemo(() => api.getPatient(result.user_id), null)
        if (profile?.patient_code) localStorage.setItem('mediband_patient_code', profile.patient_code)
        if (profile?.blood_type) localStorage.setItem('mediband_blood_type', profile.blood_type)
      }
    } else {
      for (const key of ['mediband_token', 'mediband_user_id', 'mediband_user_name', 'mediband_user_email', 'mediband_patient_code', 'mediband_blood_type', 'mediband_active_patient_id', 'mediband_active_patient_name', 'mediband_active_patient_code']) localStorage.removeItem(key)
    }
    localStorage.setItem('mediband_role', finalRole)
    onRole(finalRole)
    setBusy(false)
    navigate('/')
  }
  return <div className="auth-screen"><div className="auth-left"><div className="brand-row auth-brand"><div className="brand-mark"><HeartPulse size={21} strokeWidth={2.4} /></div><div className="brand-wordmark">MediBand <span>AI</span><small>HEALTH INTELLIGENCE</small></div></div><div className="auth-hero-content"><div className="auth-eyebrow"><span className="eyebrow-dot" />CARE THAT REMEMBERS</div><h1>One connected view of your health story.</h1><p>Keep medical memory, changing trends and emergency essentials in one secure, patient-controlled workspace.</p><div className="auth-hero-stat"><div className="auth-stat-icon"><GitBranch size={17} /></div><div><strong>Built around context</strong><span>Reports, readings and care history connected to their sources.</span></div></div><div className="auth-hero-stat"><div className="auth-stat-icon"><ShieldCheck size={17} /></div><div><strong>Access you can see</strong><span>Consent-aware workflows with a record of who viewed what.</span></div></div></div><div className="auth-foot"><Shield size={14} />Private by design · Prototype with synthetic data</div><div className="auth-orbit orbit-one" /><div className="auth-orbit orbit-two" /><div className="auth-cross cross-one">+</div><div className="auth-cross cross-two">+</div></div><div className="auth-right"><div className="auth-form-wrap"><div className="auth-mobile-brand"><span className="brand-mark"><HeartPulse size={20} /></span><strong>MediBand <i>AI</i></strong></div><div className="auth-form-top"><div className="section-kicker">{isRegister ? 'CREATE YOUR PROFILE' : 'WELCOME BACK'}</div><h2>{isRegister ? 'Start your health memory.' : 'Sign in to your workspace.'}</h2><p>{isRegister ? 'Create a patient profile to organize your records.' : 'Access your patient-controlled health workspace.'}</p></div>
    <form className="auth-form" onSubmit={submit}>{!isRegister && <label className="field-label">Demo role<select value={role} onChange={(e) => chooseRole(e.target.value)}><option value="patient">Patient · Olivia Chen</option><option value="doctor">Doctor · Amina Patel</option><option value="admin">Hospital admin</option></select></label>}{isRegister && <label className="field-label">Full name<input required value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" /></label>}<label className="field-label">Email address<input required type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" /></label><label className="field-label">Password<input required type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete={isRegister ? 'new-password' : 'current-password'} minLength={isRegister ? 10 : 6} /></label>{error && <p className="auth-error">{error}</p>}<button className="btn btn-primary auth-submit" type="submit" disabled={busy}>{busy ? 'Opening workspace…' : isRegister ? 'Create patient profile' : 'Sign in'}<ArrowRight size={16} /></button></form>
    <div className="demo-login-note"><Sparkles size={15} /><div><strong>Preview mode</strong><span>Use any demo role above. The workspace opens with synthetic sample data when the API is offline.</span></div></div><div className="auth-switch">{isRegister ? <>Already have a profile? <Link to="/login">Sign in</Link></> : <>New to MediBand AI? <Link to="/register">Create patient profile</Link></>}</div><div className="auth-legal">By continuing, you agree to use this prototype with synthetic data only. This product is not for emergency or diagnostic use.</div></div></div></div>
}

export default App
