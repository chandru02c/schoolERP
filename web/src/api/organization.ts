import axiosInstance from './axios';
import { ApiResponse, CreateOrganizationPayload, Organization, OrganizationData } from '../types';
import { API_ENDPOINTS } from '../constants';
import { sessionService } from '../utils/sessionService';
import { store } from '../redux/store';

const resolveOrgId = (orgId?: number | string): number => {
  if (orgId && Number(orgId) > 0) return Number(orgId);
  try {
    const state = store.getState();
    return Number(sessionService.getOrgId() || state.auth.user?.orgId || 1001);
  } catch {
    return 1001;
  }
};

export const organizationApi = {
  create: async (payload: CreateOrganizationPayload): Promise<ApiResponse<Organization>> => {
    const response = await axiosInstance.post<ApiResponse<Organization>>(
      API_ENDPOINTS.ORGANIZATION,
      payload
    );
    return response.data;
  },

  getById: async (orgId: number): Promise<ApiResponse<Organization>> => {
    const response = await axiosInstance.get<ApiResponse<Organization>>(
      `${API_ENDPOINTS.ORGANIZATION}/${orgId}`
    );
    return response.data;
  },

  update: async (orgId: number, payload: Partial<Organization>): Promise<ApiResponse<Organization>> => {
    const response = await axiosInstance.put<ApiResponse<Organization>>(
      `${API_ENDPOINTS.ORGANIZATION}/${orgId}`,
      payload
    );
    return response.data;
  },

  /**
   * Fetch tenant Organization Details using existing /academic endpoint (multi-tenant org_id isolated).
   */
  getDetails: async (orgId?: number | string): Promise<ApiResponse<OrganizationData>> => {
    const resolved = resolveOrgId(orgId);
    const response = await axiosInstance.get<ApiResponse<OrganizationData>>('/academic', {
      params: { action: 'GET_ORGANIZATION_DETAILS', org_id: resolved },
      headers: { org_id: String(resolved) },
    });
    return response.data;
  },

  /**
   * Update tenant Organization Details (name, logo URL, school image URL, affiliation info).
   */
  updateDetails: async (
    payload: Partial<OrganizationData>,
    orgId?: number | string
  ): Promise<ApiResponse<OrganizationData>> => {
    const resolved = resolveOrgId(orgId || payload.org_id);
    const response = await axiosInstance.post<ApiResponse<OrganizationData>>(
      '/academic',
      {
        action: 'UPDATE_ORGANIZATION_DETAILS',
        org_id: resolved,
        ...payload,
      },
      { headers: { org_id: String(resolved) } }
    );
    return response.data;
  },
};
