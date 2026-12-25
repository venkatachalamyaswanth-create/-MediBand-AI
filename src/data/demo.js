const dayLabels = ['Nov 17', 'Nov 18', 'Nov 19', 'Nov 20', 'Nov 21', 'Nov 22', 'Nov 23', 'Nov 24', 'Nov 25', 'Nov 26', 'Nov 27', 'Nov 28', 'Nov 29', 'Nov 30', 'Dec 1', 'Dec 2', 'Dec 3', 'Dec 4', 'Dec 5', 'Dec 6', 'Dec 7', 'Dec 8', 'Dec 9', 'Dec 10', 'Dec 11', 'Dec 12', 'Dec 13', 'Dec 14', 'Dec 15', 'Dec 16']

const hrOffsets = [1, -2, 3, 0, 2, -1, 4, -3, 1, 0, 2, -1, 1, 3, -2, 0, 2, -1, 4, -3, 2, 33, -2, 1, 0, 3, -1, 2, 0, 1]
const bpOffsets = [0, 2, -1, 1, -2, 3, 0, -3, 1, 2, -1, 0, 3, -2, 1, 0, -1, 2, -3, 1, 0, 2, -1, 1, -2, 0, 3, -1, 2, 0]
const spoOffsets = [0, 0, 1, -1, 0, 0, 0, 1, -1, 0, 0, 0, 1, 0, -1, 0, 0, 1, -1, 0, 0, 0, 1, -1, 0, 0, 1, 0, -1, 0]

export const healthSeries = dayLabels.map((label, i) => ({
  label,
  date: new Date(2026, 10, 17 + i, 9, 0, 0).toISOString(),
  heartRate: 71 + hrOffsets[i],
  systolic: 118 + bpOffsets[i],
  diastolic: 76 + Math.round(bpOffsets[i] * 0.6),
  spo2: 98 + spoOffsets[i],
  temperature: +((i === 29 ? 36.6 : 36.6 + ((i % 5) - 2) * 0.05)).toFixed(1),
}))

export const demoPatient = {
  id: 'pat_demo_02841',
  name: 'Olivia Chen',
  initials: 'OC',
  patientCode: 'MB-02841',
  age: 34,
  dateOfBirth: '1992-04-18',
  email: 'olivia.chen@example.com',
  bloodType: 'O+',
  emergencyContact: { name: 'Jamie Chen', relation: 'Partner', phone: '+1 (415) 555-0148' },
  conditions: ['Seasonal allergic rhinitis', 'Vitamin D deficiency'],
  allergies: ['Penicillin (reported)'],
  medications: ['Cetirizine · 10 mg · as needed', 'Vitamin D3 · 1,000 IU · daily'],
  careTeam: ['Dr. Amina Patel'],
}

export const demoReports = [
  {
    id: 'RPT-2612-104',
    title: 'Complete blood count',
    category: 'Laboratory report',
    date: 'Dec 11, 2026',
    source: 'Northstar Family Clinic',
    status: 'Reviewed',
    statusTone: 'green',
    confidence: 'High text extraction',
    extracted: 'Patient ID: MB-02841\nReport date: 11 Dec 2026\nTest: Complete blood count\nSource: Northstar Family Clinic\nNote: Synthetic sample report for interface demonstration.',
    flags: [],
    sourceExcerpt: 'NORTHSTAR FAMILY CLINIC\nCOMPLETE BLOOD COUNT\nPatient ID: MB-02841\nReport date: 11 Dec 2026\n\nThis sample document is synthetic and contains no real patient result values.',
  },
  {
    id: 'RPT-2612-087',
    title: 'Medication reconciliation',
    category: 'Clinical note',
    date: 'Dec 06, 2026',
    source: 'Harbor Health Centre',
    status: 'Needs review',
    statusTone: 'amber',
    confidence: 'Medium text extraction',
    extracted: 'Patient ID: MB-02841\nReport date: 06 Dec 2026\nMedication mention: amoxicillin\nAllergy mention: penicillin\nSource: Harbor Health Centre\nNote: The extracted terms may need clinician review.',
    flags: [
      { title: 'Possible medicine / allergy mention', detail: '“Amoxicillin” and “penicillin” both appear in the extracted text and existing patient memory. This is a review prompt only—not an interaction or compatibility decision.', tone: 'amber' },
    ],
    sourceExcerpt: 'HARBOR HEALTH CENTRE\nMEDICATION RECONCILIATION\nPatient ID: MB-02841\nReport date: 06 Dec 2026\n\nMedication mention: amoxicillin\nAllergy mention: penicillin\n\nDemo note: extracted entities are unverified.',
  },
  {
    id: 'RPT-2611-062',
    title: 'Allergy history update',
    category: 'Patient-submitted report',
    date: 'Nov 28, 2026',
    source: 'Patient upload',
    status: 'Processed',
    statusTone: 'blue',
    confidence: 'High text extraction',
    extracted: 'Patient ID: MB-02841\nReport date: 28 Nov 2026\nAllergy mention: penicillin (reported)\nSource: Patient upload\nNote: Synthetic sample report for interface demonstration.',
    flags: [],
    sourceExcerpt: 'PATIENT-SUBMITTED HISTORY\nPatient ID: MB-02841\nReport date: 28 Nov 2026\n\nReported allergy: penicillin\n\nSynthetic sample text. Confirm against the original document before clinical use.',
  },
]

export const demoAlerts = [
  {
    id: 'ALT-2026-1208',
    title: 'Heart-rate reading outside personal baseline',
    description: '104 bpm was recorded on Dec 08, 2026. Recent simulated baseline is 68–78 bpm.',
    time: 'Dec 08 · 9:14 AM',
    status: 'Needs review',
    tone: 'amber',
  },
  {
    id: 'ALT-2026-1203',
    title: 'Measurement gap detected',
    description: 'No sample reading was generated for one scheduled time window.',
    time: 'Dec 03 · 4:00 PM',
    status: 'Acknowledged',
    tone: 'blue',
  },
]

export const memoryNodes = [
  { id: 'patient', label: 'Olivia Chen', type: 'patient', x: 382, y: 218, date: 'Patient profile', source: 'Patient profile · MB-02841', summary: 'Synthetic patient profile connecting the demo records shown in this workspace.', detail: 'Patient identity: MB-02841', size: 30 },
  { id: 'cbc', label: 'CBC report', type: 'report', x: 155, y: 92, date: 'Dec 11, 2026', source: 'RPT-2612-104 · Northstar Family Clinic', summary: 'Complete blood count document, text extracted for demonstration.', detail: 'Report date: Dec 11, 2026', size: 20 },
  { id: 'med-review', label: 'Medication note', type: 'report', x: 600, y: 95, date: 'Dec 06, 2026', source: 'RPT-2612-087 · Harbor Health Centre', summary: 'A note mentioning a medicine and an allergy. The possible conflict is pending clinician review.', detail: 'Flag: possible mention overlap', size: 21 },
  { id: 'allergy', label: 'Penicillin · reported', type: 'allergy', x: 684, y: 272, date: 'Nov 28, 2026', source: 'RPT-2611-062 · Patient upload', summary: 'Reported allergy phrase linked to its source record. Confirm with the patient and original source.', detail: 'Status: patient-reported', size: 19 },
  { id: 'medication', label: 'Cetirizine', type: 'medication', x: 547, y: 391, date: 'Current list · reviewed Nov 28', source: 'Medication list · patient profile', summary: 'Current medication listed in the synthetic profile.', detail: '10 mg · as needed', size: 19 },
  { id: 'condition1', label: 'Seasonal allergies', type: 'diagnosis', x: 172, y: 330, date: 'Updated Nov 28, 2026', source: 'Patient history · profile', summary: 'Condition label from the synthetic history; not a new diagnosis.', detail: 'Source: patient profile', size: 20 },
  { id: 'visit', label: 'Family clinic visit', type: 'visit', x: 379, y: 67, date: 'Dec 11, 2026', source: 'RPT-2612-104 · Northstar Family Clinic', summary: 'Visit/source node associated with the uploaded CBC document.', detail: 'Source: Northstar Family Clinic', size: 18 },
  { id: 'vitals', label: 'Health readings', type: 'measurement', x: 382, y: 411, date: 'Nov 17 – Dec 16, 2026', source: 'Simulated wearable stream', summary: 'Synthetic heart-rate, blood-pressure, oxygen saturation and temperature samples.', detail: 'All readings are simulated', size: 20 },
  { id: 'vitd', label: 'Vitamin D deficiency', type: 'diagnosis', x: 93, y: 212, date: 'Updated Nov 28, 2026', source: 'Patient history · profile', summary: 'Condition label from the synthetic history.', detail: 'Source: patient profile', size: 17 },
]

export const memoryEdges = [
  ['patient', 'cbc'], ['cbc', 'visit'], ['patient', 'med-review'], ['med-review', 'allergy'],
  ['patient', 'allergy'], ['patient', 'medication'], ['patient', 'condition1'], ['patient', 'vitd'],
  ['patient', 'vitals'], ['visit', 'vitals'], ['condition1', 'allergy'],
]

export const demoPatients = [
  { id: 'pat_demo_02841', name: 'Olivia Chen', code: 'MB-02841', age: 34, lastSeen: 'Today', consent: 'Active', status: 'Active', initials: 'OC', focus: '2 items to review' },
  { id: 'pat_demo_10418', name: 'Ethan Patel', code: 'MB-10418', age: 52, lastSeen: 'Dec 15, 2026', consent: 'Active', status: 'Active', initials: 'EP', focus: 'No new flags' },
  { id: 'pat_demo_77302', name: 'Ana Gomez', code: 'MB-77302', age: 29, lastSeen: 'Dec 14, 2026', consent: 'Expired', status: 'Active', initials: 'AG', focus: 'Consent renewal' },
  { id: 'pat_demo_19220', name: 'Martin Blake', code: 'MB-19220', age: 67, lastSeen: 'Dec 13, 2026', consent: 'Active', status: 'Active', initials: 'MB', focus: '1 item to review' },
]

export const demoAudit = [
  { id: 'EV-9018', actor: 'Dr. Amina Patel', action: 'Viewed medical memory', subject: 'Olivia Chen · MB-02841', time: 'Dec 16, 2026 · 10:42 AM', result: 'Allowed' },
  { id: 'EV-9017', actor: 'Olivia Chen', action: 'Updated care-team consent', subject: 'Dr. Amina Patel', time: 'Dec 16, 2026 · 9:18 AM', result: 'Allowed' },
  { id: 'EV-9016', actor: 'System', action: 'Report extraction completed', subject: 'RPT-2612-104', time: 'Dec 16, 2026 · 8:52 AM', result: 'Completed' },
  { id: 'EV-9015', actor: 'Dr. Amina Patel', action: 'Reviewed health-change alert', subject: 'ALT-2026-1208', time: 'Dec 15, 2026 · 4:30 PM', result: 'Reviewed' },
  { id: 'EV-9014', actor: 'System', action: 'Sign-in successful', subject: 'Olivia Chen', time: 'Dec 15, 2026 · 8:04 AM', result: 'Allowed' },
]

export const doctors = [
  { id: 'doc_demo_01', name: 'Dr. Amina Patel', specialty: 'Internal medicine', organization: 'Northstar Family Clinic', initials: 'AP', status: 'Active' },
  { id: 'doc_demo_02', name: 'Dr. Marcus Lee', specialty: 'Family medicine', organization: 'Northstar Family Clinic', initials: 'ML', status: 'Active' },
]

export const demoCapsule = {
  patientId: 'MB-02841',
  lastUpdated: 'Dec 14, 2026 · 2:10 PM',
  allergies: ['Penicillin (reported)'],
  medications: ['Cetirizine · 10 mg · as needed', 'Vitamin D3 · 1,000 IU · daily'],
  conditions: ['Seasonal allergic rhinitis', 'Vitamin D deficiency'],
  emergencyContact: 'Jamie Chen · Partner · +1 (415) 555-0148',
  latestHealth: 'Simulated snapshot · Dec 16, 2026: HR 72 bpm · BP 118/76 mmHg · SpO₂ 98% · Temp 36.6 °C',
}
