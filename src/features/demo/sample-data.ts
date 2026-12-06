// Fictional sample data for the public demo workspace. Every company,
// person, address and number here is made up.

export interface SampleCompany {
  key: string;
  name: string;
  industry: string;
  website: string;
  city: string;
  employees: number;
}

export interface SampleContact {
  company: string;
  firstName: string;
  lastName: string;
  title: string;
  leadStatus?: "new" | "contacted" | "qualified" | "customer";
}

export interface SampleDeal {
  company: string;
  contactIndex: number;
  title: string;
  value: number;
  stage: "new" | "qualified" | "proposal" | "won" | "lost";
  closeInDays: number;
}

export const SAMPLE_COMPANIES: SampleCompany[] = [
  {
    key: "northwind",
    name: "Northwind Bakery",
    industry: "Food & beverage",
    website: "northwind-bakery.example",
    city: "Ghent",
    employees: 24,
  },
  {
    key: "atlas",
    name: "Atlas Logistics",
    industry: "Logistics",
    website: "atlas-logistics.example",
    city: "Antwerp",
    employees: 180,
  },
  {
    key: "brightdesk",
    name: "Brightdesk",
    industry: "Software",
    website: "brightdesk.example",
    city: "Leuven",
    employees: 42,
  },
  {
    key: "greenfield",
    name: "Greenfield Architects",
    industry: "Architecture",
    website: "greenfield-arch.example",
    city: "Brussels",
    employees: 15,
  },
  {
    key: "harbor",
    name: "Harbor Dental Group",
    industry: "Healthcare",
    website: "harbor-dental.example",
    city: "Bruges",
    employees: 60,
  },
  {
    key: "copper",
    name: "Copper & Co Coffee",
    industry: "Hospitality",
    website: "copperco.example",
    city: "Hasselt",
    employees: 9,
  },
  {
    key: "vanta",
    name: "Vanta Fitness",
    industry: "Sports",
    website: "vanta-fitness.example",
    city: "Mechelen",
    employees: 33,
  },
  {
    key: "lumen",
    name: "Lumen Solar",
    industry: "Energy",
    website: "lumen-solar.example",
    city: "Kortrijk",
    employees: 75,
  },
];

export const SAMPLE_CONTACTS: SampleContact[] = [
  {
    company: "northwind",
    firstName: "Lotte",
    lastName: "Peeters",
    title: "Owner",
    leadStatus: "customer",
  },
  {
    company: "northwind",
    firstName: "Bram",
    lastName: "Claes",
    title: "Operations lead",
  },
  {
    company: "atlas",
    firstName: "Sofie",
    lastName: "Janssens",
    title: "Head of IT",
    leadStatus: "qualified",
  },
  { company: "atlas", firstName: "Tom", lastName: "Maes", title: "CFO" },
  {
    company: "brightdesk",
    firstName: "Elena",
    lastName: "Wouters",
    title: "CEO",
    leadStatus: "customer",
  },
  {
    company: "greenfield",
    firstName: "Pieter",
    lastName: "Goossens",
    title: "Partner",
    leadStatus: "contacted",
  },
  {
    company: "harbor",
    firstName: "Nina",
    lastName: "De Smet",
    title: "Practice manager",
    leadStatus: "qualified",
  },
  {
    company: "copper",
    firstName: "Jonas",
    lastName: "Willems",
    title: "Founder",
    leadStatus: "new",
  },
  {
    company: "vanta",
    firstName: "Amira",
    lastName: "Hermans",
    title: "Marketing manager",
    leadStatus: "contacted",
  },
  {
    company: "lumen",
    firstName: "Lucas",
    lastName: "Mertens",
    title: "Sales director",
    leadStatus: "new",
  },
];

export const SAMPLE_DEALS: SampleDeal[] = [
  {
    company: "atlas",
    contactIndex: 2,
    title: "Fleet tracking dashboard",
    value: 18500,
    stage: "proposal",
    closeInDays: 14,
  },
  {
    company: "harbor",
    contactIndex: 6,
    title: "Online booking system",
    value: 9200,
    stage: "qualified",
    closeInDays: 30,
  },
  {
    company: "greenfield",
    contactIndex: 5,
    title: "Portfolio website redesign",
    value: 6400,
    stage: "new",
    closeInDays: 45,
  },
  {
    company: "vanta",
    contactIndex: 8,
    title: "Member app MVP",
    value: 24000,
    stage: "qualified",
    closeInDays: 60,
  },
  {
    company: "copper",
    contactIndex: 7,
    title: "Loyalty card integration",
    value: 3100,
    stage: "new",
    closeInDays: 21,
  },
  {
    company: "northwind",
    contactIndex: 0,
    title: "Webshop with click and collect",
    value: 7800,
    stage: "won",
    closeInDays: -12,
  },
  {
    company: "brightdesk",
    contactIndex: 4,
    title: "Support chatbot",
    value: 11500,
    stage: "won",
    closeInDays: -30,
  },
  {
    company: "lumen",
    contactIndex: 9,
    title: "Quote calculator",
    value: 5600,
    stage: "lost",
    closeInDays: -8,
  },
];

export const SAMPLE_TASKS: {
  dealIndex: number;
  title: string;
  dueInDays: number;
}[] = [
  { dealIndex: 0, title: "Send revised proposal to Sofie", dueInDays: 1 },
  { dealIndex: 1, title: "Demo the booking flow", dueInDays: 3 },
  { dealIndex: 2, title: "Collect reference projects", dueInDays: 5 },
  { dealIndex: 3, title: "Scope workshop with Amira", dueInDays: 7 },
  { dealIndex: 4, title: "Follow-up call", dueInDays: -1 },
];

export const SAMPLE_NOTES: {
  dealIndex: number;
  kind: "note" | "call" | "meeting";
  content: string;
  daysAgo: number;
}[] = [
  {
    dealIndex: 0,
    kind: "meeting",
    content:
      "Kick-off went well. They want live GPS data and a weekly PDF report.",
    daysAgo: 6,
  },
  {
    dealIndex: 0,
    kind: "call",
    content: "Budget confirmed, decision expected within two weeks.",
    daysAgo: 2,
  },
  {
    dealIndex: 1,
    kind: "note",
    content: "Currently using paper agendas at the front desk.",
    daysAgo: 4,
  },
  {
    dealIndex: 3,
    kind: "call",
    content: "Interested in a phased approach, start with class bookings.",
    daysAgo: 1,
  },
  {
    dealIndex: 7,
    kind: "note",
    content: "Went with an existing SaaS tool, keep in touch for phase two.",
    daysAgo: 8,
  },
];
