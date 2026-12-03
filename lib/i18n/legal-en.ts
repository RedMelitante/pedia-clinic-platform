/**
 * Legal documents shown at /legal/privacy, /legal/terms and /legal/dpa.
 *
 * STATUS: DRAFT FOR LAWYER REVIEW. These texts were prepared at the owner's
 * request so that the legal adviser can edit them instead of starting from a
 * blank page (docs/DECISIONS.md D67). They are not legal advice and are not in
 * force. Words in [SQUARE BRACKETS] are blanks for the owner or the adviser.
 *
 * When the adviser has approved a document, replace its text here, set its
 * `status` to "final" and fill `reviewedBy` and `effectiveDate`. The page then
 * stops showing the draft warning. Never set "final" without the adviser.
 *
 * Part of the i18n layer (CLAUDE.md rule 10): a Filipino version would be a
 * second file with the same shape.
 */
export type LegalSection = { heading: string; paragraphs: string[] };
export type LegalDocument = {
  status: "draft" | "final";
  /** Name of the lawyer or privacy adviser who approved the final text. */
  reviewedBy: string | null;
  /** `YYYY-MM-DD`, set together with "final". */
  effectiveDate: string | null;
  intro: string[];
  sections: LegalSection[];
};

const privacy: LegalDocument = {
  status: "draft",
  reviewedBy: null,
  effectiveDate: null,
  intro: [
    'This notice explains how [COMPANY NAME] ("we", "the platform") handles personal information in the Pedia Clinic platform, in line with the Data Privacy Act of 2012 (Republic Act No. 10173), its Implementing Rules and Regulations, and the issuances of the National Privacy Commission (NPC).',
    "Two kinds of people are covered: clinic staff who have an account, and patients and their parents or guardians whose records a clinic keeps in the platform.",
  ],
  sections: [
    {
      heading: "1. Who is responsible for your information",
      paragraphs: [
        "For patient records, the clinic or doctor who treats the child decides why and how the information is used. The clinic is the personal information controller. We keep and process those records only on the clinic's instructions, as its personal information processor, under a Data Processing Agreement.",
        "For staff account information (such as your name, email address and sign-in history), [COMPANY NAME] is the personal information controller.",
        "Parents and guardians who have questions about a child's record should contact the clinic first. The clinic's contact details appear on its printed documents.",
      ],
    },
    {
      heading: "2. Information the platform holds",
      paragraphs: [
        "About patients: name, sex, date of birth, address, photo if the clinic adds one, birth and medical history, allergies, measurements such as weight and height, visit notes, diagnoses, immunization records, prescriptions, medical certificates, uploaded documents such as laboratory results, appointments, and charges and payments.",
        "About parents and guardians: name, relationship to the child, mobile number, email address if given, address, and whether they agreed to receive text reminders.",
        "About clinic staff: name, email address, role in the clinic, professional licence details for doctors (PRC, PTR and S2 numbers where entered), a signature image if uploaded, and security information such as two-step sign-in enrolment.",
        "About use of the platform: a record of who created, changed, viewed, printed or exported a clinical record and when. This activity log stores record identifiers, not the contents of the record.",
        "Health information and information about children are sensitive personal information under the Data Privacy Act and are given a higher level of protection.",
      ],
    },
    {
      heading: "3. Why the information is used, and the legal basis",
      paragraphs: [
        "Patient records are used to provide medical care to the child: to keep the medical record, plan immunizations, write prescriptions and certificates, schedule visits, and record payment. The clinic relies on [LEGAL BASIS TO BE CONFIRMED BY THE ADVISER, for example: processing necessary for medical treatment carried out by a medical practitioner, and the consent of the parent or guardian given on the clinic's registration form].",
        "Text message reminders about appointments and vaccines due are sent only if the parent or guardian has agreed, and the agreement can be withdrawn at any time by telling the clinic.",
        "Staff account information is used to give access to the platform, keep it secure, and keep the activity log required for medical records.",
        "We do not sell personal information and we do not use patient records for advertising.",
      ],
    },
    {
      heading: "4. Who receives the information",
      paragraphs: [
        "Staff of the clinic, according to their role. Doctors see and write clinical records. Secretaries handle registration, scheduling, measurements and billing. Each clinic's records are kept separate from every other clinic's.",
        "Service providers that host and run the platform for us, under contracts that require them to protect the information: Supabase (database, sign-in and file storage, hosted in Singapore), Vercel (web hosting), and Semaphore (text messages in the Philippines, which receives only the mobile number and the message text). [ADVISER TO CONFIRM THE LIST AND THE CONTRACT TERMS.]",
        "Other persons only where the law requires it or the parent or guardian asks for it, for example a medical certificate handed to a school.",
      ],
    },
    {
      heading: "5. Storage outside the Philippines",
      paragraphs: [
        "Records are stored on servers in Singapore, and some hosting services may process information in other countries. We remain responsible for information we send to our service providers and use contracts to require a comparable level of protection. [ADVISER TO CONFIRM THE WORDING ON CROSS-BORDER TRANSFER.]",
      ],
    },
    {
      heading: "6. How long the information is kept",
      paragraphs: [
        "Medical records are kept for [RETENTION PERIOD TO BE SET BY THE ADVISER, taking into account Department of Health rules on medical records and the fact that patients are minors]. Records are not erased when a clinic removes them from view; they are marked as removed and kept for the retention period.",
        "When a clinic stops using the platform, its records are returned to the clinic and then deleted from our systems within [NUMBER] days, unless the law requires us to keep them longer.",
        "Staff account information is kept while the account is active and for [PERIOD] afterwards. The activity log is kept for [PERIOD].",
      ],
    },
    {
      heading: "7. How the information is protected",
      paragraphs: [
        "Information is encrypted in transit and at rest. Access is limited by clinic and by role in the database itself. Clinic owners and doctors must use two-step sign-in. Viewing, printing and exporting patient records is logged. Files are opened only through short-lived links. Backups are kept and tested.",
        "No system is perfectly secure. If a personal data breach happens that is likely to cause real risk of serious harm, the National Privacy Commission and the affected persons will be notified within 72 hours of knowledge of the breach, as the NPC's rules require. [ADVISER TO CONFIRM.]",
      ],
    },
    {
      heading: "8. Your rights",
      paragraphs: [
        "Under the Data Privacy Act you have the right to be informed, to access your information, to object to processing, to have mistakes corrected, to have information erased or blocked where the law allows, to receive a copy in a commonly used format, to be compensated for damage, and to file a complaint with the National Privacy Commission.",
        "A parent or legal guardian exercises these rights for a child. Some rights are limited for medical records that a clinic must keep by law.",
        "To use these rights for a patient record, contact the clinic. For a staff account, contact our Data Protection Officer.",
      ],
    },
    {
      heading: "9. Contact",
      paragraphs: [
        "Data Protection Officer: [NAME], [COMPANY NAME], [ADDRESS], [EMAIL], [PHONE].",
        "National Privacy Commission: privacy.gov.ph.",
      ],
    },
    {
      heading: "10. Changes to this notice",
      paragraphs: [
        "We will post changes on this page and tell clinic owners about important changes before they take effect.",
      ],
    },
  ],
};

const terms: LegalDocument = {
  status: "draft",
  reviewedBy: null,
  effectiveDate: null,
  intro: [
    'These terms are an agreement between [COMPANY NAME] ("we") and the clinic or doctor that opens an account ("the clinic", "you"). By creating a clinic or accepting an invitation to one, you agree to them.',
  ],
  sections: [
    {
      heading: "1. The service",
      paragraphs: [
        "Pedia Clinic is software for running a pediatric clinic: patient records, appointments and queue, visit notes, growth charts, immunization records, prescriptions, certificates, billing and reminders.",
        "The service is offered [PRICING, TRIAL AND BILLING TERMS TO BE ADDED BY THE OWNER].",
      ],
    },
    {
      heading: "2. Accounts and security",
      paragraphs: [
        "The clinic owner decides who is invited and what role each person has, and removes access when someone leaves. Each person uses their own account. Accounts must not be shared.",
        "Owners and doctors must use two-step sign-in. You are responsible for keeping passwords and devices secure and for telling us promptly if you suspect unauthorised access.",
      ],
    },
    {
      heading: "3. Not a substitute for professional judgment",
      paragraphs: [
        "The platform is a record-keeping and administrative tool. It does not diagnose, prescribe or give medical advice. Growth percentiles, immunization forecasts and dose calculations are aids drawn from reference tables that the clinic's doctor has reviewed, and they are shown with their source. The treating doctor remains solely responsible for every clinical decision, prescription and document signed.",
        "Reference tables can be out of date or incomplete. The doctor must check them against current official sources.",
      ],
    },
    {
      heading: "4. The clinic's responsibilities",
      paragraphs: [
        "You confirm that doctors using the platform hold a valid licence to practise in the Philippines and that the licence numbers entered are true.",
        "You are the personal information controller of your patients' records. You are responsible for having a lawful basis to keep them, for informing parents and guardians, for obtaining consent where needed (including for text reminders), for the accuracy of what is entered, and for answering requests from parents and guardians.",
        "You will not use the platform for anything unlawful, try to access another clinic's records, or interfere with the service.",
        "Prescriptions for dangerous drugs and other regulated medicines must follow the forms and rules set by law. [ADVISER TO CONFIRM WHAT THE PLATFORM MAY AND MAY NOT BE USED FOR HERE.]",
      ],
    },
    {
      heading: "5. Your data",
      paragraphs: [
        "Patient records belong to the clinic and its patients, not to us. We process them only to provide the service, under the Data Processing Agreement, which forms part of these terms.",
        "You can export your records. When your account ends, we will make the records available to you for [NUMBER] days and then delete them, unless the law requires us to keep them.",
      ],
    },
    {
      heading: "6. Text messages",
      paragraphs: [
        "Reminders are sent through a third-party provider, only to guardians recorded as having agreed, and only between 8:00 am and 7:00 pm Philippine time. Delivery is not guaranteed. Message charges are [TO BE ADDED BY THE OWNER].",
      ],
    },
    {
      heading: "7. Availability and changes",
      paragraphs: [
        "We work to keep the service available and to back up data, but we do not promise uninterrupted service. We may update the service and will give notice of changes that materially reduce its features.",
        "Keep your own contingency for outages, such as paper forms, as good clinical practice requires.",
      ],
    },
    {
      heading: "8. Fees, suspension and ending the agreement",
      paragraphs: [
        "[FEES AND PAYMENT TERMS TO BE ADDED BY THE OWNER.]",
        "You may stop using the service at any time. We may suspend or end an account for non-payment, a serious breach of these terms, or where the law requires, with notice where practical. Ending the agreement does not remove either party's duties about patient records.",
      ],
    },
    {
      heading: "9. Liability",
      paragraphs: [
        "[LIMITATION OF LIABILITY, WARRANTY DISCLAIMER AND INDEMNITY CLAUSES TO BE DRAFTED BY THE ADVISER. These depend on Philippine law, including consumer and medical liability rules, and are deliberately left blank.]",
      ],
    },
    {
      heading: "10. Governing law and disputes",
      paragraphs: [
        "These terms are governed by the laws of the Republic of the Philippines. [VENUE AND DISPUTE RESOLUTION TO BE ADDED BY THE ADVISER.]",
      ],
    },
    {
      heading: "11. Contact",
      paragraphs: ["[COMPANY NAME], [ADDRESS], [EMAIL], [PHONE]."],
    },
  ],
};

const dpa: LegalDocument = {
  status: "draft",
  reviewedBy: null,
  effectiveDate: null,
  intro: [
    'This Data Processing Agreement is between the clinic or doctor using Pedia Clinic (the "Controller") and [COMPANY NAME] (the "Processor"). It forms part of the Terms of use and sets out how the Processor handles personal information on the Controller\'s behalf, as required for outsourcing agreements under the Data Privacy Act of 2012 (Republic Act No. 10173) and its Implementing Rules and Regulations.',
  ],
  sections: [
    {
      heading: "1. Subject, duration and purpose",
      paragraphs: [
        "Subject: hosting and processing the Controller's clinic records in the Pedia Clinic platform.",
        "Duration: for as long as the Controller has an account, plus the return and deletion period in section 10.",
        "Purpose: to provide the service described in the Terms of use, and nothing else.",
      ],
    },
    {
      heading: "2. Information and persons covered",
      paragraphs: [
        "Data subjects: the Controller's patients (minors), their parents and guardians, and the Controller's staff.",
        "Personal information: identity and contact details, and sensitive personal information including date of birth, health records, immunizations, prescriptions, certificates, uploaded documents, and billing records, as listed in the Privacy notice.",
      ],
    },
    {
      heading: "3. Instructions",
      paragraphs: [
        "The Processor processes the information only on the Controller's documented instructions. The Terms of use, this Agreement and the Controller's use of the platform's features are those instructions.",
        "The Processor will tell the Controller if it believes an instruction breaks the law, and will not use the information for its own purposes.",
      ],
    },
    {
      heading: "4. Confidentiality",
      paragraphs: [
        "The Processor limits access to staff who need it to run and support the service and who are bound by a duty of confidentiality. Support staff do not open patient records except at the Controller's request or where needed to fix a fault, and such access is logged. [ADVISER AND OWNER TO CONFIRM THE SUPPORT ACCESS PROCEDURE.]",
      ],
    },
    {
      heading: "5. Security",
      paragraphs: [
        "The Processor applies organisational, physical and technical measures appropriate to sensitive personal information, including: encryption in transit and at rest; separation of each clinic's records enforced in the database; role-based access; two-step sign-in for owners and doctors; an append-only activity log; short-lived links for files; regular backups with restore tests; and security updates.",
      ],
    },
    {
      heading: "6. Sub-processors",
      paragraphs: [
        "The Controller authorises the Processor to use these sub-processors: Supabase (database, authentication and file storage, Singapore region); Vercel (web hosting); Semaphore (delivery of text messages in the Philippines). [OWNER TO CONFIRM THE LIST BEFORE GO-LIVE.]",
        "The Processor has a written agreement with each sub-processor that imposes data protection duties no less protective than this Agreement, and remains responsible for their work. The Processor will give at least [NUMBER] days' notice before adding or replacing a sub-processor, and the Controller may object.",
      ],
    },
    {
      heading: "7. Transfers outside the Philippines",
      paragraphs: [
        "The information is stored in Singapore. The Processor remains accountable for information transferred to sub-processors abroad and uses contractual means to provide a comparable level of protection. [ADVISER TO CONFIRM, INCLUDING WHETHER THE NPC'S MODEL CONTRACTUAL CLAUSES SHOULD BE ATTACHED.]",
      ],
    },
    {
      heading: "8. Helping the Controller",
      paragraphs: [
        "The Processor helps the Controller answer requests from data subjects (access, correction, erasure or blocking, copies of data) through the platform's features and, where those are not enough, on request.",
        "The Processor gives the Controller the information reasonably needed for privacy impact assessments, registration with the National Privacy Commission, and dealings with the Commission.",
      ],
    },
    {
      heading: "9. Personal data breaches",
      paragraphs: [
        "The Processor will notify the Controller without undue delay, and in any case within [24] hours, after becoming aware of a personal data breach affecting the Controller's records. The notice will describe what happened, the information and persons affected, and the steps taken, so that the Controller can meet its duty to notify the National Privacy Commission and affected persons within 72 hours. [ADVISER TO CONFIRM THE PERIODS.]",
      ],
    },
    {
      heading: "10. Return and deletion",
      paragraphs: [
        "When the service ends, the Processor will make the Controller's records available for export for [NUMBER] days and then delete them from its systems and backups within [NUMBER] days, unless the law requires them to be kept. The Processor will confirm deletion in writing on request.",
      ],
    },
    {
      heading: "11. Records and audits",
      paragraphs: [
        "The Processor keeps records of its processing and will make available the information needed to show that it follows this Agreement. The Controller may audit the Processor, or have an independent auditor do so, on reasonable notice, no more than [once a year] unless there has been a breach, and at the Controller's cost. [ADVISER TO CONFIRM.]",
      ],
    },
    {
      heading: "12. The Controller's duties",
      paragraphs: [
        "The Controller confirms that it has a lawful basis to collect the information and to have the Processor process it, that it has informed parents and guardians, and that it has obtained any consent the law requires, including consent to text reminders.",
      ],
    },
    {
      heading: "13. Liability, governing law and order of documents",
      paragraphs: [
        "[LIABILITY BETWEEN THE PARTIES TO BE DRAFTED BY THE ADVISER.] This Agreement is governed by the laws of the Republic of the Philippines. If this Agreement and the Terms of use conflict on the handling of personal information, this Agreement applies.",
      ],
    },
    {
      heading: "14. Contacts",
      paragraphs: [
        "Processor's Data Protection Officer: [NAME], [EMAIL], [PHONE]. The Controller's contact is the clinic owner's account email unless the Controller names a Data Protection Officer.",
      ],
    },
  ],
};

export const legalEn = { privacy, terms, dpa } as const;
export type LegalSlug = keyof typeof legalEn;
