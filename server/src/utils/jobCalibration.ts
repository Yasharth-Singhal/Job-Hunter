import { ExperienceTier, Job, ResumeProfile } from '../types.js';

const METRO_CLUSTERS: Record<string, string[]> = {
  'delhi-ncr': ['delhi', 'new delhi', 'noida', 'greater noida', 'ghaziabad', 'gurgaon', 'gurugram', 'faridabad', 'ncr'],
  'bengaluru': ['bengaluru', 'bangalore', 'mysuru', 'mysore', 'karnataka'],
  'mumbai-pune': ['mumbai', 'navi mumbai', 'thane', 'pune', 'maharashtra'],
  'hyderabad': ['hyderabad', 'secunderabad', 'telangana'],
  'chennai': ['chennai', 'coimbatore', 'tamil nadu'],
  'kolkata': ['kolkata', 'salt lake', 'west bengal'],
  'jaipur': ['jaipur', 'rajasthan'],
  'ahmedabad': ['ahmedabad', 'gandhinagar', 'surat', 'gujarat'],
  'chandigarh': ['chandigarh', 'mohali', 'panchkula', 'punjab'],
  'indore': ['indore', 'bhopal', 'madhya pradesh'],
  'kochi': ['kochi', 'cochin', 'trivandrum', 'thiruvananthapuram', 'kerala']
};

const STOP_LOC_WORDS = new Set(['india', 'remote', 'open', 'to', 'global', 'hybrid', 'onsite', 'work', 'from', 'home', 'state', 'city']);

export function inferJobExperienceTier(titleStr: string, descStr?: string): ExperienceTier {
  const t = (titleStr || '').toLowerCase();
  const full = `${t} ${(descStr || '').toLowerCase()}`;

  if (/\b(intern|internship|trainee|fresher|graduate|early career|entry level|entry-level|apprentice|0-1\s*yr|0-1\s*year)\b/i.test(t)) {
    return 'fresher';
  }
  if (/\b(senior|sr\.|staff|principal|lead|architect|director|vp|head of|manager|3\+|4\+|5\+|6\+|7\+|8\+|sde[\s-]?2|sde[\s-]?3|sde[\s-]?ii|sde[\s-]?iii)\b/i.test(t)) {
    return 'mid-senior';
  }
  if (/\b(junior|jr\.|associate|sde[\s-]?1|sde[\s-]?i|1-2\s*yr|1-3\s*yr|analyst)\b/i.test(t)) {
    return 'junior';
  }
  if (/\b(5\+\s*years|6\+\s*years|7\+\s*years|8\+\s*years)\b/i.test(full)) {
    return 'mid-senior';
  }
  return 'junior';
}

export function extractMaxLpa(salaryStr?: string): number {
  if (!salaryStr) return 0;
  // Ignore monthly stipends when checking LPA
  if (/\/\s*mo|per\s*month/i.test(salaryStr)) return 6;
  const matches = salaryStr.match(/(\d+(?:\.\d+)?)/g);
  if (!matches || matches.length === 0) return 0;
  const nums = matches.map(Number).filter(n => !isNaN(n) && n < 200);
  return nums.length > 0 ? Math.max(...nums) : 0;
}

export function calibrateSalaryByExperience(
  title: string,
  expTier: ExperienceTier,
  originalSalary?: string
): string {
  const t = (title || '').toLowerCase();
  const maxLpa = extractMaxLpa(originalSalary);

  if (/\b(intern|internship)\b/i.test(t)) {
    return '₹25,000 - ₹55,000 / mo';
  }

  if (expTier === 'fresher') {
    if (originalSalary && maxLpa > 0 && maxLpa <= 14) {
      return originalSalary;
    }
    return '₹5 - 10 LPA';
  }

  if (expTier === 'junior') {
    if (originalSalary && maxLpa > 0 && maxLpa <= 18) {
      return originalSalary;
    }
    return '₹8 - 16 LPA';
  }

  if (expTier === 'mid-senior') {
    if (/\b(staff|principal|director|vp|head of|architect)\b/i.test(t)) {
      return originalSalary && maxLpa >= 24 ? originalSalary : '₹28 - 48 LPA';
    }
    return originalSalary && maxLpa >= 15 && maxLpa <= 30 ? originalSalary : '₹16 - 28 LPA';
  }

  return originalSalary && maxLpa > 0 ? originalSalary : '₹8 - 16 LPA';
}

export function isJobMatchingCandidateExperience(job: Job, profile: ResumeProfile): boolean {
  const expStr = (profile.experienceLevel || '').toLowerCase();
  const jobTier = inferJobExperienceTier(job.title, job.descriptionSnippet);
  const maxLpa = extractMaxLpa(job.salary);
  const jobTitle = (job.title || '').toLowerCase();

  const isHardSeniorTitle = /\b(senior|sr\.|staff|principal|lead|architect|director|vp|head of|manager|5\+|6\+|8\+)\b/i.test(jobTitle)
    && !/\b(trainee|intern|management trainee|assistant)\b/i.test(jobTitle);

  if (expStr.includes('entry') || expStr.includes('fresher') || expStr.includes('0-1')) {
    if (isHardSeniorTitle || jobTier === 'mid-senior') return false;
    if (maxLpa >= 20) return false;
    return true;
  }

  if (expStr.includes('junior') || expStr.includes('1-2')) {
    if (isHardSeniorTitle || jobTier === 'mid-senior') return false;
    if (maxLpa >= 20) return false;
    return true;
  }

  if (expStr.includes('mid-level') || expStr.includes('3-5')) {
    if (/\b(intern|internship)\b/i.test(jobTitle)) return false;
    if (/\b(director|vp|head of|principal)\b/i.test(jobTitle)) return false;
    return true;
  }

  if (expStr.includes('senior')) {
    if (/\b(intern|internship|fresher|trainee)\b/i.test(jobTitle)) return false;
    return true;
  }

  return true;
}

export function getNearbyLocationKeywords(userLocation?: string): {
  cityTokens: string[];
  clusterKeywords: string[];
} {
  if (!userLocation) {
    return { cityTokens: [], clusterKeywords: [] };
  }

  const rawTokens = userLocation
    .toLowerCase()
    .split(/[,/|()\-\s]+/)
    .map(t => t.trim())
    .filter(t => t.length > 2 && !STOP_LOC_WORDS.has(t));

  const clusterSet = new Set<string>(rawTokens);

  for (const [, cities] of Object.entries(METRO_CLUSTERS)) {
    const matchedCluster = rawTokens.some(tok =>
      cities.some(c => c.includes(tok) || tok.includes(c))
    );
    if (matchedCluster) {
      cities.forEach(c => clusterSet.add(c));
    }
  }

  return {
    cityTokens: rawTokens,
    clusterKeywords: Array.from(clusterSet)
  };
}

export function evaluateJobProximity(job: Job, userLocation?: string): {
  isExactCity: boolean;
  isNearbyMetro: boolean;
  isIndia: boolean;
  isForeignOnsite: boolean;
  proximityLabel?: string;
} {
  const jobLoc = `${job.location || ''} ${job.city || ''}`.toLowerCase();
  const { cityTokens, clusterKeywords } = getNearbyLocationKeywords(userLocation);

  const isExactCity = cityTokens.some(tok => jobLoc.includes(tok));
  const isNearbyMetro = clusterKeywords.some(kw => jobLoc.includes(kw));
  const isIndia = jobLoc.includes('india');
  const isRemote = Boolean(job.isRemote) || jobLoc.includes('remote') || jobLoc.includes('anywhere');

  const isForeignOnsite = !isRemote && !isIndia && !isNearbyMetro &&
    /\b(us|usa|united states|uk|london|germany|munich|berlin|toronto|canada|austin|san francisco|sf|nyc|new york|chicago|seattle|atlanta|dublin|amsterdam|singapore|europe|emea|amer)\b/i.test(jobLoc);

  let proximityLabel: string | undefined;
  if (isExactCity) {
    proximityLabel = 'In Your City';
  } else if (isNearbyMetro) {
    proximityLabel = 'Nearby Hub';
  } else if (isIndia && !isRemote) {
    proximityLabel = 'India';
  }

  return {
    isExactCity,
    isNearbyMetro,
    isIndia,
    isForeignOnsite,
    proximityLabel
  };
}
