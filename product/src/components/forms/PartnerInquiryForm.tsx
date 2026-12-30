import { Loader2, Send } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Button } from '@/components/common/Button';
import {
  emailRegex,
  errorClass,
  FormStatusAlert,
  inputClass,
  labelClass,
} from '@/components/forms/formStyles';
import { submitPartnerInquiry } from '@/services/inquiryService';
import type { PartnerInquiryPayload, SubmissionResult } from '@/types';

const initialPartner: PartnerInquiryPayload = {
  fullName: '',
  organization: '',
  email: '',
  phone: '',
  partnerType: 'Implementation',
  region: '',
  message: '',
};

export function PartnerInquiryForm() {
  const [form, setForm] = useState<PartnerInquiryPayload>(initialPartner);
  const [errors, setErrors] = useState<Partial<Record<keyof PartnerInquiryPayload, string>>>({});
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<SubmissionResult | null>(null);

  const validate = () => {
    const next: Partial<Record<keyof PartnerInquiryPayload, string>> = {};
    if (!form.fullName.trim()) next.fullName = 'Full name is required.';
    if (!form.organization.trim()) next.organization = 'Organization name is required.';
    if (!form.email.trim()) next.email = 'Email address is required.';
    else if (!emailRegex.test(form.email.trim())) next.email = 'Enter a valid email address.';
    if (!form.region.trim()) next.region = 'Target region is required.';
    if (!form.message.trim() || form.message.trim().length < 10)
      next.message = 'Share a brief overview of how you would like to collaborate.';
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setResult(null);
    if (!validate()) return;
    setSubmitting(true);
    const res = await submitPartnerInquiry(form);
    setSubmitting(false);
    setResult(res);
    if (res.status === 'delivered') {
      setForm(initialPartner);
    }
  };

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-5">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="partner-name" className={labelClass}>
            Full Name *
          </label>
          <input
            id="partner-name"
            type="text"
            value={form.fullName}
            onChange={(e) => setForm({ ...form, fullName: e.target.value })}
            placeholder="Your full name"
            className={inputClass}
          />
          {errors.fullName && <p className={errorClass}>{errors.fullName}</p>}
        </div>

        <div>
          <label htmlFor="partner-org" className={labelClass}>
            Organization / Firm *
          </label>
          <input
            id="partner-org"
            type="text"
            value={form.organization}
            onChange={(e) => setForm({ ...form, organization: e.target.value })}
            placeholder="Company or consultancy"
            className={inputClass}
          />
          {errors.organization && <p className={errorClass}>{errors.organization}</p>}
        </div>

        <div>
          <label htmlFor="partner-email" className={labelClass}>
            Email Address *
          </label>
          <input
            id="partner-email"
            type="email"
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
            placeholder="name@company.com"
            className={inputClass}
          />
          {errors.email && <p className={errorClass}>{errors.email}</p>}
        </div>

        <div>
          <label htmlFor="partner-phone" className={labelClass}>
            Phone Number (Optional)
          </label>
          <input
            id="partner-phone"
            type="tel"
            value={form.phone}
            onChange={(e) => setForm({ ...form, phone: e.target.value })}
            placeholder="Contact number"
            className={inputClass}
          />
        </div>

        <div>
          <label htmlFor="partner-type" className={labelClass}>
            Partnership Track *
          </label>
          <select
            id="partner-type"
            value={form.partnerType}
            onChange={(e) =>
              setForm({
                ...form,
                partnerType: e.target.value as PartnerInquiryPayload['partnerType'],
              })
            }
            className={inputClass}
          >
            <option value="Implementation">Implementation Partner</option>
            <option value="Technology">Technology Partner</option>
            <option value="Referral">Referral Partner</option>
            <option value="Educational Services">Educational Service Partner</option>
          </select>
        </div>

        <div>
          <label htmlFor="partner-region" className={labelClass}>
            Primary Region / Market *
          </label>
          <input
            id="partner-region"
            type="text"
            value={form.region}
            onChange={(e) => setForm({ ...form, region: e.target.value })}
            placeholder="City, State, or Country"
            className={inputClass}
          />
          {errors.region && <p className={errorClass}>{errors.region}</p>}
        </div>
      </div>

      <div>
        <label htmlFor="partner-message" className={labelClass}>
          Collaboration Overview *
        </label>
        <textarea
          id="partner-message"
          rows={4}
          value={form.message}
          onChange={(e) => setForm({ ...form, message: e.target.value })}
          placeholder="Tell us about your team, school network, or proposed partnership..."
          className={inputClass}
        />
        {errors.message && <p className={errorClass}>{errors.message}</p>}
      </div>

      <FormStatusAlert result={result} />

      <Button type="submit" size="lg" disabled={submitting} className="w-full sm:w-auto">
        {submitting ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" />
            Submitting...
          </>
        ) : (
          <>
            <Send className="h-4 w-4" />
            Submit Partnership Inquiry
          </>
        )}
      </Button>
    </form>
  );
}
