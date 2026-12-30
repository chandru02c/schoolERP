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
import { submitDemoInquiry } from '@/services/inquiryService';
import type { DemoInquiryPayload, SubmissionResult } from '@/types';

const moduleOptions = [
  'Academic Year Management',
  'Admissions & Student Import',
  'Attendance Management',
  'Fees Management (Manual Tracking)',
  'Exams, Marks & Report Cards',
  'Teacher Leave Management',
  'Teacher Web & Mobile App',
  'Parent Mobile App (Multi-Child)',
];

const initialState: DemoInquiryPayload = {
  fullName: '',
  schoolName: '',
  email: '',
  phone: '',
  schoolLocation: '',
  studentCount: '',
  interestedModules: ['Academic Year Management'],
  preferredDemoDate: '',
  additionalRequirements: '',
};

export function DemoRequestForm() {
  const [form, setForm] = useState<DemoInquiryPayload>(initialState);
  const [errors, setErrors] = useState<Partial<Record<keyof DemoInquiryPayload, string>>>({});
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<SubmissionResult | null>(null);

  const toggleModule = (mod: string) => {
    setForm((prev) => ({
      ...prev,
      interestedModules: prev.interestedModules.includes(mod)
        ? prev.interestedModules.filter((m) => m !== mod)
        : [...prev.interestedModules, mod],
    }));
  };

  const validate = () => {
    const next: Partial<Record<keyof DemoInquiryPayload, string>> = {};
    if (!form.fullName.trim()) next.fullName = 'Full name is required.';
    if (!form.schoolName.trim()) next.schoolName = 'School name is required.';
    if (!form.email.trim()) next.email = 'Email address is required.';
    else if (!emailRegex.test(form.email.trim())) next.email = 'Enter a valid email address.';
    if (!form.phone.trim()) next.phone = 'Phone number is required.';
    if (!form.schoolLocation.trim()) next.schoolLocation = 'School location is required.';
    if (!form.studentCount.trim()) next.studentCount = 'Select approximate student count.';
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setResult(null);
    if (!validate()) return;
    setSubmitting(true);
    const res = await submitDemoInquiry(form);
    setSubmitting(false);
    setResult(res);
    if (res.status === 'delivered') {
      setForm(initialState);
    }
  };

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-5">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="demo-name" className={labelClass}>
            Full Name *
          </label>
          <input
            id="demo-name"
            type="text"
            value={form.fullName}
            onChange={(e) => setForm({ ...form, fullName: e.target.value })}
            placeholder="Your full name"
            className={inputClass}
          />
          {errors.fullName && <p className={errorClass}>{errors.fullName}</p>}
        </div>

        <div>
          <label htmlFor="demo-school" className={labelClass}>
            School Name *
          </label>
          <input
            id="demo-school"
            type="text"
            value={form.schoolName}
            onChange={(e) => setForm({ ...form, schoolName: e.target.value })}
            placeholder="Your school or institution"
            className={inputClass}
          />
          {errors.schoolName && <p className={errorClass}>{errors.schoolName}</p>}
        </div>

        <div>
          <label htmlFor="demo-email" className={labelClass}>
            Email Address *
          </label>
          <input
            id="demo-email"
            type="email"
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
            placeholder="name@school.edu"
            className={inputClass}
          />
          {errors.email && <p className={errorClass}>{errors.email}</p>}
        </div>

        <div>
          <label htmlFor="demo-phone" className={labelClass}>
            Phone Number *
          </label>
          <input
            id="demo-phone"
            type="tel"
            value={form.phone}
            onChange={(e) => setForm({ ...form, phone: e.target.value })}
            placeholder="Contact number"
            className={inputClass}
          />
          {errors.phone && <p className={errorClass}>{errors.phone}</p>}
        </div>

        <div>
          <label htmlFor="demo-location" className={labelClass}>
            School Location *
          </label>
          <input
            id="demo-location"
            type="text"
            value={form.schoolLocation}
            onChange={(e) => setForm({ ...form, schoolLocation: e.target.value })}
            placeholder="City, State / Country"
            className={inputClass}
          />
          {errors.schoolLocation && <p className={errorClass}>{errors.schoolLocation}</p>}
        </div>

        <div>
          <label htmlFor="demo-students" className={labelClass}>
            Approximate Student Count *
          </label>
          <select
            id="demo-students"
            value={form.studentCount}
            onChange={(e) => setForm({ ...form, studentCount: e.target.value })}
            className={inputClass}
          >
            <option value="">Select range</option>
            <option value="Under 250">Under 250 students</option>
            <option value="250 - 750">250 – 750 students</option>
            <option value="750 - 1,500">750 – 1,500 students</option>
            <option value="1,500+">1,500+ students</option>
          </select>
          {errors.studentCount && <p className={errorClass}>{errors.studentCount}</p>}
        </div>
      </div>

      <div>
        <span className={labelClass}>Interested Modules</span>
        <div className="flex flex-wrap gap-2">
          {moduleOptions.map((mod) => {
            const active = form.interestedModules.includes(mod);
            return (
              <button
                key={mod}
                type="button"
                onClick={() => toggleModule(mod)}
                aria-pressed={active}
                className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer ${
                  active
                    ? 'border-blue-600 bg-blue-600 text-white'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-blue-400 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                }`}
              >
                {mod}
              </button>
            );
          })}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="demo-date" className={labelClass}>
            Preferred Demo Date (Optional)
          </label>
          <input
            id="demo-date"
            type="date"
            value={form.preferredDemoDate}
            onChange={(e) => setForm({ ...form, preferredDemoDate: e.target.value })}
            className={inputClass}
          />
        </div>
      </div>

      <div>
        <label htmlFor="demo-notes" className={labelClass}>
          Additional Requirements (Optional)
        </label>
        <textarea
          id="demo-notes"
          rows={3}
          value={form.additionalRequirements}
          onChange={(e) => setForm({ ...form, additionalRequirements: e.target.value })}
          placeholder="Tell us about your academic structure, rollout timeline, or questions..."
          className={inputClass}
        />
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
            Validate &amp; Request Live Demo
          </>
        )}
      </Button>
    </form>
  );
}
