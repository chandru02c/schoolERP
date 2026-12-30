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
import { submitContactInquiry } from '@/services/inquiryService';
import type { ContactInquiryPayload, SubmissionResult } from '@/types';

interface ContactFormProps {
  defaultInquiryType?: ContactInquiryPayload['inquiryType'];
}

export function ContactForm({ defaultInquiryType = 'sales' }: ContactFormProps) {
  const [form, setForm] = useState<ContactInquiryPayload>({
    fullName: '',
    email: '',
    phone: '',
    organization: '',
    inquiryType: defaultInquiryType,
    message: '',
  });
  const [errors, setErrors] = useState<Partial<Record<keyof ContactInquiryPayload, string>>>({});
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<SubmissionResult | null>(null);

  const validate = () => {
    const next: Partial<Record<keyof ContactInquiryPayload, string>> = {};
    if (!form.fullName.trim()) next.fullName = 'Full name is required.';
    if (!form.email.trim()) next.email = 'Email address is required.';
    else if (!emailRegex.test(form.email.trim())) next.email = 'Enter a valid email address.';
    if (!form.organization.trim()) next.organization = 'School or organization name is required.';
    if (!form.message.trim() || form.message.trim().length < 10)
      next.message = 'Please enter a brief message (at least 10 characters).';
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setResult(null);
    if (!validate()) return;
    setSubmitting(true);
    const res = await submitContactInquiry(form);
    setSubmitting(false);
    setResult(res);
    if (res.status === 'delivered') {
      setForm({
        fullName: '',
        email: '',
        phone: '',
        organization: '',
        inquiryType: defaultInquiryType,
        message: '',
      });
    }
  };

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-5">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="contact-name" className={labelClass}>
            Full Name *
          </label>
          <input
            id="contact-name"
            type="text"
            value={form.fullName}
            onChange={(e) => setForm({ ...form, fullName: e.target.value })}
            placeholder="Your full name"
            className={inputClass}
          />
          {errors.fullName && <p className={errorClass}>{errors.fullName}</p>}
        </div>

        <div>
          <label htmlFor="contact-email" className={labelClass}>
            Email Address *
          </label>
          <input
            id="contact-email"
            type="email"
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
            placeholder="name@organization.edu"
            className={inputClass}
          />
          {errors.email && <p className={errorClass}>{errors.email}</p>}
        </div>

        <div>
          <label htmlFor="contact-phone" className={labelClass}>
            Phone Number (Optional)
          </label>
          <input
            id="contact-phone"
            type="tel"
            value={form.phone}
            onChange={(e) => setForm({ ...form, phone: e.target.value })}
            placeholder="Contact number"
            className={inputClass}
          />
        </div>

        <div>
          <label htmlFor="contact-org" className={labelClass}>
            School / Organization Name *
          </label>
          <input
            id="contact-org"
            type="text"
            value={form.organization}
            onChange={(e) => setForm({ ...form, organization: e.target.value })}
            placeholder="School or organization"
            className={inputClass}
          />
          {errors.organization && <p className={errorClass}>{errors.organization}</p>}
        </div>
      </div>

      <div>
        <label htmlFor="contact-type" className={labelClass}>
          Inquiry Type *
        </label>
        <select
          id="contact-type"
          value={form.inquiryType}
          onChange={(e) =>
            setForm({
              ...form,
              inquiryType: e.target.value as ContactInquiryPayload['inquiryType'],
            })
          }
          className={inputClass}
        >
          <option value="sales">Sales &amp; Quote Inquiry</option>
          <option value="demo">Product Demo Inquiry</option>
          <option value="partnership">Partnership Inquiry</option>
          <option value="integration">Integration Requirements</option>
          <option value="support">Technical Support Inquiry</option>
        </select>
      </div>

      <div>
        <label htmlFor="contact-message" className={labelClass}>
          Message *
        </label>
        <textarea
          id="contact-message"
          rows={4}
          value={form.message}
          onChange={(e) => setForm({ ...form, message: e.target.value })}
          placeholder="How can we help your school?"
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
            Send Inquiry
          </>
        )}
      </Button>
    </form>
  );
}
