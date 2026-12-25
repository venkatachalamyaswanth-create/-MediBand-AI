import axios from 'axios'

export const apiClient = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || '/api',
  timeout: 7000,
})

apiClient.interceptors.request.use((config) => {
  const token = localStorage.getItem('mediband_token')
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

export async function apiOrDemo(request, demoValue) {
  try {
    const response = await request()
    return response.data
  } catch (error) {
    if (import.meta.env.DEV && error?.code !== 'ERR_CANCELED') {
      // Expected when the optional FastAPI service is not running in demo preview.
      console.info('[MediBand AI] Using synthetic demo data; API is not connected.')
    }
    return typeof demoValue === 'function' ? demoValue(error) : demoValue
  }
}

export const api = {
  health: () => apiClient.get('/health'),
  login: (payload) => apiClient.post('/auth/login', payload),
  register: (payload) => apiClient.post('/auth/register', payload),
  currentUser: () => apiClient.get('/auth/me'),
  getPatient: (id) => apiClient.get(`/patients/${id}`),
  getPatients: () => apiClient.get('/patients'),
  resolvePatientIdentity: (token) => apiClient.get(`/patients/identity/${encodeURIComponent(token)}`),
  updatePatientProfile: (payload) => apiClient.patch('/patients/me', payload),
  getReadings: (id, days = 30) => apiClient.get(`/analytics/patients/${id}/readings`, { params: { days } }),
  getSummary: (id) => apiClient.get(`/analytics/patients/${id}/summary`),
  reviewHealthAlert: (patientId, readingId, payload) => apiClient.post(`/analytics/patients/${patientId}/readings/${readingId}/review`, payload),
  getMemory: (id) => apiClient.get(`/memory/patients/${id}`),
  getReports: (id) => apiClient.get(`/reports/patients/${id}`),
  reviewReport: (id, payload) => apiClient.post(`/reports/${id}/review`, payload),
  getReportDocument: (id) => apiClient.get(`/reports/${id}/document`, { responseType: 'blob' }),
  uploadReport: (file) => {
    const body = new FormData()
    body.append('file', file)
    return apiClient.post('/reports', body)
  },
  getCapsule: (id, reason = 'Emergency review') => apiClient.get(`/capsules/${id}`, { params: { reason } }),
  getConsents: (id) => apiClient.get(`/consents/patients/${id}`),
  updateConsent: (payload) => apiClient.put('/consents/me', payload),
  getAdminUsers: () => apiClient.get('/admin/users'),
  updateAdminUser: (id, payload) => apiClient.patch(`/admin/users/${id}`, payload),
  getAudit: () => apiClient.get('/admin/audit'),
  getHospital: () => apiClient.get('/admin/hospital'),
  updateHospital: (payload) => apiClient.put('/admin/hospital', payload),
}
