// SCORING PARAMETER TEMPLATES
export const PARAM_TEMPLATES = [
    { key: 'opening', group: 'comm', label: 'Opening & Closing', score: 5, mustDo: ['Clear, Branding', 'Greeting, Offer to Help'], shouldNot: ['Rush', 'Dull, Incorrect', 'Delay in greeting >5 Sec'], mapping: { R: 0, A: 2, G: 5 } },
    { key: 'listening', group: 'comm', label: 'Listening & Probing', score: 10, mustDo: ['Empathy, Paraphrasing', 'Verbal Cues', 'Probing'], shouldNot: ['Repeat', 'Interrupt', 'Irrelevant Probing'], mapping: { R: 0, A: 5, G: 10 } },
    { key: 'politeness', group: 'comm', label: 'Politeness & Courtesy', score: 10, mustDo: ['Hold Procedure/Dead Air', 'Acknowledge', 'Proper Tone', 'Allow client to speak'], fatalMust: [0], shouldNot: ['Irritation, Indifference', 'Inappropriate Words', 'Rude/Sarcastic'], fatalShould: [2], mapping: { R: 0, A: 5, G: 10 } },
    { key: 'rapport', group: 'comm', label: 'Rapport Building', score: 10, mustDo: ['Proper Pace', 'Assertive', 'Clear Explanation', 'Personalize / Ownership', 'Conviction'], shouldNot: ['Fast Pace', 'Aggressive', 'Personal information leak', 'Fumbling'], fatalShould: [2], mapping: { R: 0, A: 5, G: 10 } },
    { key: 'conversational', group: 'comm', label: 'Conversational Skills', score: 5, mustDo: ['Jargon/Technical Term', 'Grammatically correct', 'Adhere to client language', 'Intonation'], shouldNot: ['Mechanical Script Reading (Monotonous)'], mapping: { R: 0, A: 2, G: 5 } },
    { key: 'correctness', group: 'proc', label: 'Correctness & Accuracy (Query Resolution)', score: 35, mustDo: ['Correct & Accurate Info / Did not misguide the client', 'Did the CRE make an attempt to retain the client?', 'Was agent able to create interest in client/prospect?', 'Objection Handling / Addressed all client queries'], fatalMust: [0], shouldNot: [], mapping: { R: 0, A: 20, G: 35 } },
    { key: 'disposition', group: 'disp', label: 'Disposition', score: 25, mustDo: ['All the Mandatory information is captured completely & accurately in CRM'], fatalMust: [0], shouldNot: [], mapping: { R: 0, A: 0, G: 25 } },
]

export const PARAM_GROUPS = [
    { id: 'comm', label: 'Communication & Soft Skills', color: '#3b82f6', bg: '#eff6ff' },
    { id: 'proc', label: 'Process', color: '#7c3aed', bg: '#f5f3ff' },
    { id: 'disp', label: 'Disposition', color: '#0891b2', bg: '#ecfeff' },
]

export const SERVICE_TYPE_OPTIONS = [
    "Brand Management - Quarterly (Premium)", "Brand Management - Half Yearly (Business)", "Brand Management - Yearly (Corporate)",
    "Description / Product Description / Word", "Article / Blog / Guest Post Content", "SEO Content",
    "Social Media Content", "Copywriting", "Technical Writing", "Website Content",
    "Proof Reading", "Re-writing", "Advertising & Sales Content", "Marketing & Branding Content",
    "Press Release", "Academic Writing", "Company Presentation & Design / Slide",
    "SEO - StartUP", "SEO - Business", "SEO - Corporate",
    "SMO - StartUP", "SMO - Business", "SMO - Corporate",
    "Static Website - ST_01", "Static Website - ST_02", "Static Website - ST_03", "Static Website - ST_04",
    "Dynamic Website - DY_01", "Dynamic Website - DY_02", "Dynamic Website - DY_03",
    "Ecommerce Website - Ecom_01", "Ecommerce Website - Ecom_02",
    "Website Layout / Page", "Mobile Application Design / Page", "Website Landing Page / Page",
    "Logo Creation / Logo", "Banner Design / Banner", "Business Card / Fresh Design", "Letterhead / Design",
    "Flyers / Side", "Catalogs /Side", "Company Presentation / Page", "Social Media Designs / Design",
    "Certificates / Design", "ID Cards / Fresh Design", "Brouchures / Side",
    "Basic Plan / Year", "Dynamic Plan / Year", "Ecommerce Plan / Year", "MMS Unlimited / Year",
    "2D White Board Animations / Second", "2D Character Videos / Second", "2D Infographic / Typographic Videos / Second",
    "2D Explainer Videos / Second", "2D Promo / Branding / Marketing Videos / Second", "2D Corporate Videos / Second",
    "2D Video Editing / Second", "2D Motion Graphics / Second",
    "3D Character Videos / Second", "3D Infographic / Typographic Videos / Second", "3D Explainer Videos / Second",
    "3D Promo / Branding / Marketing Videos / Second", "3D Corporate Videos / Second", "3D Video Editing / Second",
    "3D Motion Graphics / Second", "3D VI & VX Layout Designing / Second", "3D Modeling &Texturing / Second",
    "3D Lighting & Rendering / Second", "NA (Not Applicable)"
]

export const PROJECT_TYPE_OPTIONS = [
    "Brand Management", "Content Management", "Digital Marketing",
    "Website Development", "Designing", "Web Hosting", "Animation","NA (Not Applicable)","ALL"
]

export const LOCATION_OPTIONS = ["CMC - CBE", "Shimoga"]
export const PROCESS_OPTIONS = ["International", "Domestic"]

export const ALL_SCORABLE = PARAM_TEMPLATES.reduce((s, p) => s + p.score, 0)

export const computeParameterScore = (p, sel) => {
    if (!sel) return 0
    if (sel.manualScore !== undefined && sel.manualScore !== null) return sel.manualScore

    // 1. Enforce parameter-level fatal errors
    const isParamFatal = (p.fatalMust && p.fatalMust.some(idx => !sel.must?.[idx])) ||
        (p.fatalShould && p.fatalShould.some(idx => sel.shouldNot?.[idx]))
    if (isParamFatal) return 0

    const mustCount = (p.mustDo || []).length, shouldCount = (p.shouldNot || []).length
    const mustFail = mustCount - (sel.must ? sel.must.filter(Boolean).length : 0)
    const shouldVio = sel.shouldNot ? sel.shouldNot.filter(Boolean).length : 0

    // 2. Perfect Score
    if (mustFail === 0 && shouldVio === 0) return p.score

    // 3. Major Failure (Missed 50% or more)
    const isMajorFailure = mustFail >= Math.max(1, Math.ceil(mustCount * 0.5)) ||
        shouldVio >= Math.max(1, Math.ceil(shouldCount * 0.5))
    if (isMajorFailure) return 0

    // 4. Minor Failure -> Return Partial (Amber) Score
    return p.mapping?.A ?? Math.round(p.score / 2)
}

export const defaultRow = (srNo, auditor) => {
    const todayStr = new Date().toISOString().split('T')[0];
    return {
        id: Date.now() + Math.random(),
        srNo,
        creRealName: '', creLoginId: '', crePseudoName: '',
        supervisor: '', manager: '', location: '', batch: '', process: '',
        dateOfJoining: '', dateOfLive: '', tenureDays: '', tenureMonths: '', tenureSlab: '',
        monitoringPerson: auditor, clientPhone: '', callDate: '', monitoringDate: todayStr, durationMinute: '', durationSecond: '', week: '',
        clientName: '', companyName: '', projectType: '', serviceType: '',
        observation: '',
        rude: 'NO',
        fatalErrorCommitted: 0,
        totalScorable: ALL_SCORABLE,
        parameterSelections: PARAM_TEMPLATES.reduce((acc, p) => {
            acc[p.key] = { choice: 'NA', must: (p.mustDo || []).map(() => false), shouldNot: (p.shouldNot || []).map(() => false) }
            return acc
        }, {}),
    }
}
