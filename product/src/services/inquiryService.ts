import { siteConfig } from '@/config/siteConfig';
import type {
  ContactInquiryPayload,
  DemoInquiryPayload,
  PartnerInquiryPayload,
  SubmissionResult,
} from '@/types';

/**
 * Separated inquiry submission layer.
 *
 * The existing School ERP backend does not expose public endpoints for demo,
 * contact, or partnership requests. Rather than simulating fake delivery,
 * this service sends POST requests ONLY when `VITE_INQUIRY_ENDPOINT` is
 * configured; otherwise it honestly returns `status: 'not-configured'`.
 */
async function submitToEndpoint(
  category: 'demo' | 'contact' | 'partner',
  payload: unknown
): Promise<SubmissionResult> {
  const endpoint = siteConfig.inquiryEndpoint.trim();

  if (!endpoint) {
    return {
      status: 'not-configured',
      message:
        'Live form delivery is not connected yet because no public inquiry API endpoint is configured in this repository. Your details passed client-side validation — connect VITE_INQUIRY_ENDPOINT to enable submission delivery.',
    };
  }

  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        category,
        submittedAt: new Date().toISOString(),
        payload,
      }),
    });

    if (!response.ok) {
      return {
        status: 'error',
        message: `Unable to submit your request (HTTP ${response.status}). Please try again later.`,
      };
    }

    return {
      status: 'delivered',
      message: 'Thank you. Your inquiry has been received successfully.',
    };
  } catch {
    return {
      status: 'error',
      message: 'Network error while submitting your request. Please check your connection and try again.',
    };
  }
}

export function submitDemoInquiry(payload: DemoInquiryPayload): Promise<SubmissionResult> {
  return submitToEndpoint('demo', payload);
}

export function submitContactInquiry(payload: ContactInquiryPayload): Promise<SubmissionResult> {
  return submitToEndpoint('contact', payload);
}

export function submitPartnerInquiry(payload: PartnerInquiryPayload): Promise<SubmissionResult> {
  return submitToEndpoint('partner', payload);
}
