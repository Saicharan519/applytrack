import type { JobApplication } from '../types/application';
import { normalizeCompanyName } from './normalize';

function offsetDate(daysAgo: number): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function createSampleApplications(): JobApplication[] {
  const now = new Date().toISOString();
  const raw: Omit<JobApplication, 'companyKey' | 'updatedAt' | 'history'>[] = [
    {
      id: 'sample-1',
      companyName: 'Razorpay',
      role: 'SDE Intern',
      jobType: 'internship',
      workMode: 'hybrid',
      location: 'Bengaluru',
      compensation: '₹45,000/mo',
      sourcePortal: 'Unstop',
      portalUrl: 'https://unstop.com',
      companyUrl: 'https://razorpay.com/jobs',
      status: 'oa',
      appliedDate: offsetDate(2),
      deadline: offsetDate(-3),
      resumeVersion: 'SDE_Intern_v3.pdf',
      notes: 'Online coding round link received (HackerRank, 90 min).',
    },
    {
      id: 'sample-2',
      companyName: 'Razorpay Software Pvt. Ltd.',
      role: 'Frontend Developer Intern',
      jobType: 'internship',
      workMode: 'remote',
      location: 'Remote',
      compensation: '₹35,000/mo',
      sourcePortal: 'Wellfound',
      portalUrl: 'https://wellfound.com',
      companyUrl: 'https://razorpay.com/jobs',
      status: 'applied',
      appliedDate: offsetDate(5),
      resumeVersion: 'Frontend_v2.pdf',
      notes: 'Different role at the same company — grouped automatically.',
    },
    {
      id: 'sample-3',
      companyName: 'Zepto',
      role: 'Backend Engineering Fresher',
      jobType: 'fresher',
      workMode: 'onsite',
      location: 'Mumbai',
      compensation: '14 LPA',
      sourcePortal: 'Hiredoor',
      portalUrl: 'https://hiredoor.in',
      companyUrl: 'https://www.zeptonow.com/careers',
      status: 'interview',
      appliedDate: offsetDate(7),
      deadline: offsetDate(-2),
      resumeVersion: 'Backend_v2.pdf',
      referral: 'Rohan S.',
      notes: 'Technical Round 1 scheduled. Revise Node.js, SQL indexing & DSA.',
    },
    {
      id: 'sample-4',
      companyName: 'TCS',
      role: 'Software Engineer Fresher (Digital)',
      jobType: 'fresher',
      workMode: 'onsite',
      location: 'Hyderabad',
      compensation: '7 LPA',
      sourcePortal: 'FreshersHunt',
      portalUrl: 'https://freshershunt.in',
      companyUrl: 'https://www.tcs.com/careers',
      status: 'applied',
      appliedDate: offsetDate(4),
      resumeVersion: 'General_Fresher_v1.pdf',
      notes: 'Applied directly on TCS NextStep portal.',
    },
    {
      id: 'sample-5',
      companyName: 'Zoho Corporation',
      role: 'Web Developer Intern',
      jobType: 'ppo',
      workMode: 'onsite',
      location: 'Chennai',
      compensation: '₹25,000/mo',
      sourcePortal: 'CareerLift',
      portalUrl: 'https://careerlift.in',
      companyUrl: 'https://www.zoho.com/careers',
      status: 'applied',
      appliedDate: offsetDate(1),
      resumeVersion: 'Frontend_v2.pdf',
      notes: 'Found via CareerLift aggregator link.',
    },
    {
      id: 'sample-6',
      companyName: 'BrowserStack',
      role: 'Software Engineering Intern',
      jobType: 'internship',
      workMode: 'remote',
      location: 'Remote',
      compensation: '₹40,000/mo',
      sourcePortal: 'Internshala',
      portalUrl: 'https://internshala.com',
      companyUrl: 'https://www.browserstack.com/careers',
      status: 'rejected',
      appliedDate: offsetDate(16),
      resumeVersion: 'SDE_Intern_v2.pdf',
      notes: 'Received rejection mail after resume screening.',
    },
    {
      id: 'sample-7',
      companyName: 'Groww',
      role: 'React Developer Intern',
      jobType: 'internship',
      workMode: 'hybrid',
      location: 'Bengaluru',
      compensation: '₹35,000/mo',
      sourcePortal: 'Wellfound',
      portalUrl: 'https://wellfound.com',
      companyUrl: 'https://groww.in/careers',
      status: 'offer',
      appliedDate: offsetDate(22),
      resumeVersion: 'Frontend_v2.pdf',
      notes: '6-month internship with PPO evaluation!',
    },
    {
      id: 'sample-8',
      companyName: 'Infosys',
      role: 'System Engineer Trainee',
      jobType: 'fresher',
      workMode: 'onsite',
      location: 'Pune',
      compensation: '3.6 LPA',
      sourcePortal: 'FreshersHunt',
      portalUrl: 'https://freshershunt.in',
      companyUrl: 'https://www.infosys.com/careers',
      status: 'saved',
      appliedDate: offsetDate(0),
      deadline: offsetDate(-5),
      resumeVersion: 'General_Fresher_v1.pdf',
      notes: 'Need to finish uploading updated marksheet before submitting.',
    },
  ];

  const sampleTimes = ['09:15', '10:42', '11:30', '14:05', '15:20', '16:48', '18:10', '19:35'];
  return raw.map((item, index) => ({
    ...item,
    appliedTime: sampleTimes[index % sampleTimes.length],
    companyKey: normalizeCompanyName(item.companyName),
    updatedAt: now,
    history: [
      { status: 'applied', date: `${item.appliedDate}T${sampleTimes[index % sampleTimes.length]}:00.000Z` },
      ...(item.status !== 'applied' && item.status !== 'saved'
        ? [{ status: item.status, date: now, note: 'Updated status' }]
        : []),
    ],
  }));
}
