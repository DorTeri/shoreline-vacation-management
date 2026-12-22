import { http, parseBlobErrorBody } from './http'
import type {
  Balance,
  CalendarResponse,
  Conflict,
  Employee,
  EmployeeInput,
  IsoDate,
  LoginResponse,
  NewEmployeeInput,
  NotificationList,
  Overview,
  Page,
  RequestFilters,
  RequestSort,
  RequestStatus,
  Role,
  User,
  VacationDaysPreview,
  VacationRequest,
  VacationRequestDetail,
  VacationRequestInput,
} from '@/types/api'

export const authApi = {
  login: (email: string, password: string) =>
    http.post<LoginResponse>('/auth/login', { email, password }).then((r) => r.data),
  me: () => http.get<User>('/auth/me').then((r) => r.data),
}

export const requestsApi = {
  mine: (status?: RequestStatus) =>
    http.get<VacationRequest[]>('/requests/mine', { params: { status } }).then((r) => r.data),
  list: (params: RequestFilters & Partial<RequestSort> & { page: number; pageSize: number }) =>
    http.get<Page<VacationRequest>>('/requests', { params }).then((r) => r.data),
  get: (id: string) => http.get<VacationRequestDetail>(`/requests/${id}`).then((r) => r.data),
  create: (input: VacationRequestInput) => http.post<VacationRequest>('/requests', input).then((r) => r.data),
  update: (id: string, input: VacationRequestInput) =>
    http.put<VacationRequest>(`/requests/${id}`, input).then((r) => r.data),
  cancel: (id: string) => http.post<VacationRequest>(`/requests/${id}/cancel`).then((r) => r.data),
  approve: (id: string, comment?: string) =>
    http.post<VacationRequest>(`/requests/${id}/approve`, { comment }).then((r) => r.data),
  reject: (id: string, comment: string) =>
    http.post<VacationRequest>(`/requests/${id}/reject`, { comment }).then((r) => r.data),
  preview: (startDate: IsoDate, endDate: IsoDate, excludeId?: string) =>
    http
      .get<VacationDaysPreview>('/requests/preview', { params: { startDate, endDate, excludeId } })
      .then((r) => r.data),
  conflicts: (id: string) => http.get<Conflict[]>(`/requests/${id}/conflicts`).then((r) => r.data),
  exportCsv: (filters: RequestFilters) =>
    http
      .get<Blob>('/requests/export', { params: filters, responseType: 'blob' })
      .then((r) => r.data)
      .catch(async (error: unknown) => {
        throw await parseBlobErrorBody(error)
      }),
}

export const calendarApi = {
  range: (from: IsoDate, to: IsoDate) =>
    http.get<CalendarResponse>('/calendar', { params: { from, to } }).then((r) => r.data),
}

export const usersApi = {
  list: (role?: Role) => http.get<User[]>('/users', { params: { role } }).then((r) => r.data),
  myBalance: (year?: number) => http.get<Balance>('/me/balance', { params: { year } }).then((r) => r.data),
}

export const employeesApi = {
  list: () => http.get<Employee[]>('/employees').then((r) => r.data),
  create: (input: NewEmployeeInput) => http.post<Employee>('/employees', input).then((r) => r.data),
  update: (id: string, input: EmployeeInput) => http.put<Employee>(`/employees/${id}`, input).then((r) => r.data),
  deactivate: (id: string) => http.post<Employee>(`/employees/${id}/deactivate`).then((r) => r.data),
  reactivate: (id: string) => http.post<Employee>(`/employees/${id}/reactivate`).then((r) => r.data),
}

export const notificationsApi = {
  list: () => http.get<NotificationList>('/notifications').then((r) => r.data),
  /** 204, no body. */
  markRead: (id: string): Promise<void> => http.post(`/notifications/${id}/read`).then(() => undefined),
  /** 204, no body. */
  markAllRead: (): Promise<void> => http.post('/notifications/read-all').then(() => undefined),
}

export const statsApi = {
  overview: (year?: number) => http.get<Overview>('/stats/overview', { params: { year } }).then((r) => r.data),
}
